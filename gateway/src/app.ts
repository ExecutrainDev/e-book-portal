import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { createProxyMiddleware } from "http-proxy-middleware";
import { randomUUID } from "node:crypto";
import { apiErrorFormatter, createCentralAlertReporter, createHttp5xxMonitor, createLogger } from "@mis/logger";
import { API_BOUNDARIES, API_PREFIX } from "@mis/config";

import { corsMiddleware } from "./middlewares/cors.middleware";
import { requestId } from "./middlewares/request-id.middleware";
import { apiRateLimit, authenticationRateLimit } from "./middlewares/rate-limit.middleware";
import { authenticate } from "./middlewares/authenticate.middleware";
import { authenticateSystemMonitor, authenticateUserProvisioner } from "./middlewares/authenticate-user-provisioner.middleware";
import { verifyIdentity } from "./middlewares/verify-identity.middleware";
import { authorizeBoundary, authorizeInternalBoundary } from "./middlewares/authorize-boundary.middleware";

import { EXTERNAL_ROLES, INTERNAL_ROLES } from "./auth/roles";

import { realmProxy, resourcesProxy, adminProxy } from "./proxy/keycloak.proxy";

import { externalProxy } from "./proxy/external.proxy";
import { internalProxy } from "./proxy/internal.proxy";
import { accountAdminProxy, accessLogsAdminProxy, systemMonitoringAdminProxy } from "./proxy/admin.proxy";
import { authenticateGatewaySecret, authenticateGatewayService } from "./middlewares/authenticate-service.middleware";
import { internalServiceProxy, monitoringAlertProxy, studentPicServiceProxy } from "./proxy/service.proxy";

import { routes } from "./routes";
import { env } from "./config/env";

import { notFound } from "./middlewares/not-found.middleware";
import { errorHandler } from "./middlewares/error-handler.middleware";

export const app = express();
// Production Compose trusts the configured Dokploy ingress hop; local development defaults to zero.
app.set("trust proxy", env.trustProxyHops);

/*
 * Logging / correlation.
 * Aman digunakan untuk seluruh request.
 */
app.use(requestId);
const logger = createLogger("api-gateway");
app.use(pinoHttp({
  logger,
  genReqId: (req, res) => { const id = req.headers["x-request-id"]?.toString() ?? randomUUID(); res.setHeader("x-request-id", id); return id; },
  redact: {
    paths: ["req.headers.authorization", "req.headers.x-gateway-secret", "req.headers.x-service-secret"],
    censor: "[REDACTED]",
  },
}));

/*
 * =====================================================
 * KEYCLOAK REVERSE PROXY
 * =====================================================
 *
 * Diletakkan sebelum Helmet, CORS business API,
 * body parser, authentication middleware, dll.
 *
 * Gateway hanya melakukan passthrough ke Keycloak.
 */

// If auth.localhost is accessed at root path "/", redirect to Keycloak admin console
app.get("/", (req, res, next) => {
  const host = (req.headers.host ?? "").toLowerCase();
  if (host.startsWith("auth.") || host === env.keycloakPublicHost.toLowerCase()) {
    return res.redirect("/admin");
  }
  next();
});

app.use("/realms", (req, res, next) => {
  const isLoginSubmission = /\/login-actions\/authenticate(?:\/|$)/i.test(req.path)
    || (/\/protocol\/openid-connect\/token$/i.test(req.path) && req.method === "POST");
  return isLoginSubmission ? authenticationRateLimit(req, res, next) : next();
}, realmProxy);
app.use("/resources", resourcesProxy);
app.use("/admin", adminProxy);

/*
 * =====================================================
 * BUSINESS API MIDDLEWARE
 * =====================================================
 */

const isHttps = process.env.PUBLIC_SCHEME === "https" || process.env.ENABLE_HSTS === "true";

app.use(helmet({
  hsts: isHttps ? true : { maxAge: 0 },
}));
app.use(corsMiddleware);
app.use(apiErrorFormatter);

/*
 * Health dan general Gateway routes.
 */
app.use(routes);

/*
 * =====================================================
 * BUSINESS API
 * =====================================================
 */

app.use(API_PREFIX, apiRateLimit);
app.use(createHttp5xxMonitor({ service: "api-gateway", logger, report: createCentralAlertReporter("api-gateway", env.internalApiUrl, env.gatewaySharedSecret) }));

// Browser heartbeat works for business users and admin-only identities without selecting a role.
app.get(`${API_PREFIX}/auth/session`, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const identity = await verifyIdentity(req, res);
  if (identity) res.status(204).end();
});

// Machine-to-machine routes from trusted backend services; they do not use a browser access token.
app.use("/api/v1/internal-service", authenticateGatewayService, internalServiceProxy);
app.use("/api/v1/student-service/pics", authenticateGatewayService, studentPicServiceProxy);
app.use("/api/v1/monitoring/alerts", authenticateGatewaySecret, monitoringAlertProxy);

// Separate administrative identity route; it intentionally does not select or union a business activeRole.
app.use(`${API_PREFIX}/admin/accounts`, authenticateUserProvisioner, accountAdminProxy);
app.use(`${API_PREFIX}/admin/access-logs`, authenticateUserProvisioner, accessLogsAdminProxy);
app.use(`${API_PREFIX}/admin/system-monitoring`, authenticateSystemMonitor, systemMonitoringAdminProxy);

// Public certificate verification lookup (used by QR codes on issued certificates)
app.use(`${API_PREFIX}/certificates/verify`, createProxyMiddleware({
  target: env.internalApiUrl,
  changeOrigin: true,
  xfwd: true,
  pathRewrite: (_path, req) =>
    (req as typeof req & { originalUrl?: string }).originalUrl ?? req.url ?? _path,
}));

app.use(API_BOUNDARIES.EXTERNAL, authenticate, authorizeBoundary(EXTERNAL_ROLES), externalProxy);

app.use(API_BOUNDARIES.INTERNAL, authenticate, authorizeInternalBoundary, internalProxy);

/*
 * =====================================================
 * FALLBACK
 * =====================================================
 */

app.use(notFound);
app.use(errorHandler);
