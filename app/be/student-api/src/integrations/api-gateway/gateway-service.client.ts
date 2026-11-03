import type { ActiveRoleAuthContext } from "@mis/shared-types";

import { env } from "../../config/env";

const REQUEST_TIMEOUT_MS = 5_000;
const SERVICE_ROUTE_PREFIX = "/api/v1/internal-service";

export class GatewayServiceUnavailableError extends Error {
  constructor(message = "API Gateway service is unavailable") {
    super(message);
    this.name = "GatewayServiceUnavailableError";
  }
}

export class GatewayServiceResponseError extends Error {
  constructor(readonly status: number) {
    super(`API Gateway service returned HTTP ${status}`);
    this.name = "GatewayServiceResponseError";
  }
}

export interface GatewayServiceRequestOptions {
  method?: string;
  body?: unknown;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function resolveTarget(path: string): URL {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new TypeError("Gateway service path must be an absolute service path");
  }
  const target = new URL(path, env.apiGatewayUrl);
  const isServiceRoute = target.pathname === SERVICE_ROUTE_PREFIX ||
    target.pathname.startsWith(`${SERVICE_ROUTE_PREFIX}/`);
  if (target.origin !== new URL(env.apiGatewayUrl).origin || !isServiceRoute) {
    throw new TypeError("Gateway service client only permits internal service routes");
  }
  return target;
}

/** Calls the Gateway service boundary using validated actor context; browser headers are never copied. */
export async function requestGatewayService<T>(
  path: string,
  actor: ActiveRoleAuthContext,
  options: GatewayServiceRequestOptions = {},
): Promise<T> {
  const target = resolveTarget(path);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const fetchImpl = options.fetchImpl ?? fetch;

  const headers = new Headers({
    "x-service-secret": env.serviceSharedSecret,
    "x-actor-user-id": actor.userId,
    "x-actor-user-email": actor.email ?? "",
    "x-actor-roles": actor.roles.join(","),
    "x-actor-active-role": actor.activeRole,
  });
  let body: string | undefined;
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(options.body);
  }

  try {
    const response = await fetchImpl(target, {
      method: options.method ?? "GET",
      headers,
      body,
      signal: controller.signal,
    });
    if (!response.ok) throw new GatewayServiceResponseError(response.status);
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  } catch (error) {
    if (error instanceof GatewayServiceResponseError) throw error;
    if (controller.signal.aborted) throw new GatewayServiceUnavailableError("API Gateway service request timed out");
    throw new GatewayServiceUnavailableError();
  } finally {
    clearTimeout(timeout);
  }
}
