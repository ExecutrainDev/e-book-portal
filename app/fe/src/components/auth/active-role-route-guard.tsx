"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import {
  canActiveRoleAccessRoute,
  isRegisteredFrontendRoute,
} from "@/lib/routing/route-access";
import { useAuth } from "@/providers/keycloak-provider";
import { ROLES } from "@mis/shared-types";

export function ActiveRoleRouteGuard({ children }: { children: ReactNode }) {
  const { activeRole, availableRoles, rolesReady, hasAccessLogAdminRole, hasSystemMonitorRole } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isKnownRoute = isRegisteredFrontendRoute(pathname);
  const isAdminBookReader = pathname === "/admin/book-reader" || pathname.startsWith("/admin/book-reader/");
  const isTrainerBookReader = pathname === "/trainer/book-reader" || pathname.startsWith("/trainer/book-reader/");
  const isBookReaderRoute = isAdminBookReader || isTrainerBookReader;
  const readerRoleCanAccess = isAdminBookReader
    ? availableRoles.includes(ROLES.ADMIN)
    : availableRoles.includes(ROLES.ADMIN) || availableRoles.includes(ROLES.TRAINER);
  const roleCanAccessRoute = isBookReaderRoute
    ? readerRoleCanAccess
    : canActiveRoleAccessRoute(pathname, activeRole, undefined, hasAccessLogAdminRole, hasSystemMonitorRole);
  const waitingForReaderRole = isBookReaderRoute && !rolesReady;

  useEffect(() => {
    if (isKnownRoute && !roleCanAccessRoute && !waitingForReaderRole) {
      router.replace(activeRole === ROLES.TRAINER ? "/trainer/my-class-list" : activeRole ? "/dashboard" : "/no-access");
    }
  }, [activeRole, isKnownRoute, roleCanAccessRoute, router, waitingForReaderRole]);

  if (isKnownRoute && !roleCanAccessRoute && !waitingForReaderRole) return null;
  return children;
}
