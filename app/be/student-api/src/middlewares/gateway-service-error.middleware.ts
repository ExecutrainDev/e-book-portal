import type { NextFunction, Request, Response } from "express";
import { apiErrorBody, getRequestId } from "@mis/logger";

import { GatewayServiceResponseError, GatewayServiceUnavailableError } from "../integrations/api-gateway/gateway-service.client";

export function gatewayServiceError(error: unknown, req: Request, res: Response, next: NextFunction) {
  if (error instanceof GatewayServiceUnavailableError) {
    return res.status(503).json(apiErrorBody("DEPENDENCY_UNAVAILABLE", error.message, getRequestId(req, res)));
  }
  if (error instanceof GatewayServiceResponseError) {
    return res.status(error.status).json(apiErrorBody("DEPENDENCY_REQUEST_FAILED", "A required service could not complete the request.", getRequestId(req, res)));
  }
  return next(error);
}
