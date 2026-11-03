import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

function matchesSecret(provided: string | undefined, expected: string) {
  if (!provided) return false;
  const expectedBuffer = Buffer.from(expected, "utf8");
  const providedBuffer = Buffer.from(provided, "utf8");
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer);
}

export function authenticateGatewayService(req: Request, res: Response, next: NextFunction) {
  if (!matchesSecret(req.header("x-service-secret"), env.serviceSharedSecret)) {
    return res.status(401).json({ message: "Invalid service credentials" });
  }
  req.headers["x-service-secret"] = env.serviceSharedSecret;
  return next();
}

export function authenticateGatewaySecret(req: Request, res: Response, next: NextFunction) {
  if (!matchesSecret(req.header("x-gateway-secret"), env.gatewaySharedSecret)) {
    return res.status(401).json({ message: "Invalid Gateway credentials" });
  }
  req.headers["x-gateway-secret"] = env.gatewaySharedSecret;
  return next();
}
