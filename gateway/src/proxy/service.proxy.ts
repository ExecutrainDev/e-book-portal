import { createProxyMiddleware } from "http-proxy-middleware";
import { env } from "../config/env";

export const internalServiceProxy = createProxyMiddleware({
  target: env.internalApiUrl,
  changeOrigin: true,
  xfwd: true,
  pathRewrite: (path) => `/api/v1/internal-service${path}`,
});

export const studentPicServiceProxy = createProxyMiddleware({
  target: env.studentApiUrl,
  changeOrigin: true,
  xfwd: true,
  pathRewrite: (path) => `/api/v1/internal-service/pics${path}`,
});

export const monitoringAlertProxy = createProxyMiddleware({
  target: env.internalApiUrl,
  changeOrigin: true,
  xfwd: true,
  pathRewrite: (path) => `/api/v1/monitoring/alerts${path}`,
});
