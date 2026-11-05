import type { Request, RequestHandler, Response } from "express";
import type { AccessAction, ActiveRoleAuthContext, ResourceGroup, Role } from "@mis/shared-types";
import { canRoleAccess } from "../modules/authorization/role-access-policy.service";

export type BusinessAuthorizationRequirement = {
  roles?: readonly Role[];
  resourceGroup?: ResourceGroup;
  action?: AccessAction;
};

type BusinessHandler = (
  auth: ActiveRoleAuthContext,
  req: Request,
  res: Response,
) => Promise<unknown> | unknown;

/**
 * Business-handler boundary: the validated auth context is an explicit
 * parameter and the role/action policy is checked again before business work.
 */
export function authorizedBusinessHandler(
  requirement: BusinessAuthorizationRequirement,
  handler: BusinessHandler,
): RequestHandler {
  const hasRoleRule = Boolean(requirement.roles?.length);
  const hasCapabilityRule = Boolean(requirement.resourceGroup && requirement.action);
  if (!hasRoleRule && !hasCapabilityRule) {
    throw new Error("A business handler must declare an allowed role or role/action policy");
  }
  if (Boolean(requirement.resourceGroup) !== Boolean(requirement.action)) {
    throw new Error("A capability requirement must include both resourceGroup and action");
  }

  return (req, res, next) => {
    const auth = req.auth;
    if (!auth || !auth.roles.includes(auth.activeRole)) {
      return res.status(403).json({ message: "A validated active role is required" });
    }

    const roleAllowed = !hasRoleRule || requirement.roles!.includes(auth.activeRole);
    const capabilityAllowed = !hasCapabilityRule || canRoleAccess(auth.activeRole, requirement.resourceGroup, requirement.action);
    if (!roleAllowed || !capabilityAllowed) {
      return res.status(403).json({ message: "Forbidden" });
    }

    try {
      void Promise.resolve(handler(auth, req, res)).catch(next);
    } catch (error) {
      return next(error);
    }
  };
}

type AdminAuthContext = NonNullable<Request["adminAuth"]>;
type AdminBusinessHandler = (auth: AdminAuthContext, req: Request, res: Response) => Promise<unknown> | unknown;

/** Admin-provisioning use cases receive the separately validated Keycloak admin actor. */
export function authorizedAdminBusinessHandler(handler: AdminBusinessHandler): RequestHandler {
  return (req, res, next) => {
    const auth = req.adminAuth;
    if (!auth || auth.role !== "mis-user-provisioner") {
      return res.status(403).json({ message: "A validated account-provisioner role is required" });
    }
    try {
      void Promise.resolve(handler(auth, req, res)).catch(next);
    } catch (error) {
      return next(error);
    }
  };
}
