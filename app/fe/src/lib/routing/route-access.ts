import type { BusinessRole } from "@mis/shared-types";

import { FEATURE_ACCESS_MATRIX, type FeatureAccessEntry } from "@/config/navigation";

export function routeMatches(pathname: string, configuredRoute: string) {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const normalizedRoute = configuredRoute.replace(/\/+$/, "") || "/";

  return normalizedPath === normalizedRoute || normalizedPath.startsWith(`${normalizedRoute}/`);
}

export function isRegisteredFrontendRoute(
  pathname: string,
  featureMatrix: readonly FeatureAccessEntry[] = FEATURE_ACCESS_MATRIX,
) {
  return routeMatches(pathname, "/admin/access-logs") ||
    routeMatches(pathname, "/admin/system-monitoring") ||
    routeMatches(pathname, "/admin/book-reader") ||
    routeMatches(pathname, "/trainer/book-reader") ||
    featureMatrix.some((feature) => feature.route && routeMatches(pathname, feature.route));
}

export function canActiveRoleAccessRoute(
  pathname: string,
  activeRole: BusinessRole | null,
  featureMatrix: readonly FeatureAccessEntry[] = FEATURE_ACCESS_MATRIX,
  hasAccessLogAdminRole = false,
  hasSystemMonitorRole = false,
) {
  if (pathname === "/no-access") return activeRole === null;
  if (routeMatches(pathname, "/admin/access-logs")) return hasAccessLogAdminRole;
  if (routeMatches(pathname, "/admin/system-monitoring")) return hasSystemMonitorRole;
  if (routeMatches(pathname, "/admin/book-reader")) return activeRole === "admin";
  if (routeMatches(pathname, "/trainer/book-reader")) return activeRole === "admin" || activeRole === "trainer";
  if (!activeRole) return false;

  return featureMatrix.some(
    (feature) =>
      feature.route &&
      feature.roles.includes(activeRole) &&
      routeMatches(pathname, feature.route),
  );
}
