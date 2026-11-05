import type { Request, RequestHandler, Response } from "express";
import type { ActiveRoleAuthContext, Role } from "@mis/shared-types";

type BusinessHandler = (
  auth: ActiveRoleAuthContext,
  req: Request,
  res: Response,
) => Promise<unknown> | unknown;

/** Internal service business-handler boundary with explicit, validated actor context. */
export function authorizedBusinessHandler(roles: readonly Role[], handler: BusinessHandler): RequestHandler {
  if (roles.length === 0) throw new Error("A business handler must declare at least one allowed role");

  return (req, res, next) => {
    const auth = req.auth;
    if (!auth || !auth.roles.includes(auth.activeRole) || !roles.includes(auth.activeRole)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    try {
      void Promise.resolve(handler(auth, req, res)).catch(next);
    } catch (error) {
      return next(error);
    }
  };
}
