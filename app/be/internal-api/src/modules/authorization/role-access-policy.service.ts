import {
  ACCESS_ACTIONS,
  ROLES,
  isAccessAction,
  isBusinessRole,
  isResourceGroup,
  type AccessAction,
  type BusinessRole,
  type ResourceGroup,
} from "@mis/shared-types";

const ALL_ACTIONS = [ACCESS_ACTIONS.VIEW, ACCESS_ACTIONS.CREATE, ACCESS_ACTIONS.EDIT, ACCESS_ACTIONS.DELETE] as const;
const VIEW_ONLY = [ACCESS_ACTIONS.VIEW] as const;
const VIEW_EDIT = [ACCESS_ACTIONS.VIEW, ACCESS_ACTIONS.EDIT] as const;

/**
 * Role-to-action policy is code-owned. Keycloak owns user-to-role assignment;
 * this map owns which actions each business role can perform.
 */
const ROLE_ACCESS_POLICY: Partial<Record<ResourceGroup, Partial<Record<BusinessRole, readonly AccessAction[]>>>> = {
  ACCOUNT: { [ROLES.SALES]: ALL_ACTIONS, [ROLES.ADMIN]: VIEW_EDIT },
  PIC: { [ROLES.SALES]: ALL_ACTIONS },
  STUDENT: { [ROLES.ADMIN]: ALL_ACTIONS },
  TRAINER: { [ROLES.ADMIN]: ALL_ACTIONS },
  INDUSTRY: { [ROLES.SALES]: ALL_ACTIONS, [ROLES.ADMIN]: VIEW_ONLY, [ROLES.FINANCE]: VIEW_ONLY, [ROLES.MANAGEMENT]: VIEW_ONLY },
  COURSE: { [ROLES.ADMIN]: ALL_ACTIONS },
  COURSE_CATEGORY: { [ROLES.ADMIN]: ALL_ACTIONS },
  QUOTATION: { [ROLES.SALES]: ALL_ACTIONS },
  REQUEST_FORM: { [ROLES.SALES]: ALL_ACTIONS, [ROLES.ADMIN]: VIEW_EDIT },
  ROOM: { [ROLES.ADMIN]: ALL_ACTIONS },
  CERTIFICATE: { [ROLES.ADMIN]: ALL_ACTIONS },
  INVOICE: { [ROLES.FINANCE]: ALL_ACTIONS, [ROLES.SALES]: VIEW_ONLY },
};

/**
 * Resolves only role-level capability from static policy. Data ownership,
 * scope, and business rules remain enforced by the domain query/service.
 */
export function canRoleAccess(
  role: unknown,
  resourceGroup: unknown,
  action: unknown,
): boolean {
  if (!isBusinessRole(role) || !isResourceGroup(resourceGroup) || !isAccessAction(action)) {
    return false;
  }

  const actions = ROLE_ACCESS_POLICY[resourceGroup as ResourceGroup]?.[role as BusinessRole];
  return actions?.includes(action as AccessAction) ?? false;
}
