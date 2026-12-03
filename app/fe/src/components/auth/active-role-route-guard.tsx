"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import {
  canActiveRoleAccessRoute,
  isRegisteredFrontendRoute,
} from "@/lib/routing/route-access";
import { useAuth } from "@/providers/keycloak-provider";

export function ActiveRoleRouteGuard({ children }: { children: ReactNode }) {
  const { activeRole, hasAccessLogAdminRole } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isKnownRoute = isRegisteredFrontendRoute(pathname);
  const roleCanAccessRoute = canActiveRoleAccessRoute(pathname, activeRole, undefined, hasAccessLogAdminRole);
  const isBookReaderRoute =
    pathname === "/admin/book-reader" ||
    pathname.startsWith("/admin/book-reader/") ||
    pathname === "/trainer/book-reader" ||
    pathname.startsWith("/trainer/book-reader/");
  const waitingForReaderRole = isBookReaderRoute && activeRole === null;

  useEffect(() => {
    if (isKnownRoute && !roleCanAccessRoute && !waitingForReaderRole) {
      router.replace(activeRole ? "/dashboard" : "/no-access");
    }
  }, [activeRole, isKnownRoute, roleCanAccessRoute, router, waitingForReaderRole]);

  if (isKnownRoute && !roleCanAccessRoute && !waitingForReaderRole) return null;
  return children;
}
