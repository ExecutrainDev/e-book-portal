"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import type KeycloakType from "keycloak-js";
import { isKeycloakAdminRole, KEYCLOAK_ADMIN_ROLES, ROLES } from "@mis/shared-types";
import {
  getSelectableActiveRole,
  resolveActiveRole,
  watchAccountSession,
} from "@mis/auth";

import { ACTIVE_ROLE_STORAGE_KEY, getAvailableBusinessRoles } from "@/lib/auth/active-role";
import type { MisPortalRole } from "@/config/portal-roles";
import keycloak, { consumeAuthReturnPath, initializeKeycloak } from "@/lib/auth/keycloak";
import { MAILBOX_CALLBACK_KEY, MAILBOX_CALLBACK_PATH } from "@/lib/auth/quotation-mailbox-callback";
import { apiRequest } from "@/lib/api/client";

type AuthContextValue = {
  keycloak: KeycloakType;
  availableRoles: MisPortalRole[];
  activeRole: MisPortalRole | null;
  rolesReady: boolean;
  setActiveRole: (role: MisPortalRole) => void;
  hasAccessLogAdminRole: boolean;
  hasSystemMonitorRole: boolean;
  /** Temporary compatibility alias for existing pages during the UI migration. */
  roles: MisPortalRole[];
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function KeycloakAuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [rolesReady, setRolesReady] = useState(false);
  const [availableRoles, setAvailableRoles] = useState<MisPortalRole[]>([]);
  const [activeRole, setActiveRoleState] = useState<MisPortalRole | null>(null);
  const [hasAccessLogAdminRole, setHasAccessLogAdminRole] = useState(false);
  const [hasSystemMonitorRole, setHasSystemMonitorRole] = useState(false);
  const activeRoleRef = useRef<MisPortalRole | null>(null);
  const hasTrainerRole = availableRoles.includes(ROLES.TRAINER);
  const pathname = usePathname();
  const router = useRouter();
  const isPublicAuthRoute =
    pathname === "/login" ||
    pathname === "/forgot-password" ||
    pathname === "/preview-certificate-verification";

  const refreshAvailableRoles = useCallback(() => {
    const nextRoles = getAvailableBusinessRoles(keycloak.realmAccess?.roles ?? []);
    const realmRoles = keycloak.realmAccess?.roles ?? [];
    const hasAdminRole = realmRoles.some(isKeycloakAdminRole);
    const currentRole = activeRoleRef.current;
    const storedRole = window.localStorage.getItem(ACTIVE_ROLE_STORAGE_KEY);
    const nextActiveRole =
      nextRoles.length === 1
        ? nextRoles[0]
        : currentRole && nextRoles.includes(currentRole)
          ? currentRole
          : resolveActiveRole(nextRoles, storedRole);

    setAvailableRoles(nextRoles);
    setHasAccessLogAdminRole(realmRoles.includes(KEYCLOAK_ADMIN_ROLES.USER_PROVISIONER));
    setHasSystemMonitorRole(realmRoles.includes(KEYCLOAK_ADMIN_ROLES.SYSTEM_MONITOR));
    activeRoleRef.current = nextActiveRole;
    setActiveRoleState(nextActiveRole);

    if (nextActiveRole) {
      window.localStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, nextActiveRole);
    } else {
      window.localStorage.removeItem(ACTIVE_ROLE_STORAGE_KEY);
    }

    if (nextActiveRole === ROLES.TRAINER && (pathname === "/dashboard" || pathname === "/")) {
      router.replace("/trainer/my-class-list");
    } else if (currentRole && nextActiveRole && currentRole !== nextActiveRole) {
      router.replace(nextActiveRole === ROLES.TRAINER ? "/trainer/my-class-list" : "/dashboard");
    }

    setRolesReady(true);
  }, [pathname, router]);

  useEffect(() => {
    if (isPublicAuthRoute) {
      return;
    }

    let active = true;
    const initTimeout = window.setTimeout(() => {
      if (!active) return;

      const message = "Keycloak initialization did not finish within 20 seconds.";
      console.error(`[auth] ${message}`);
      setAuthError(message);
    }, 20_000);

    keycloak.onAuthSuccess = refreshAvailableRoles;
    keycloak.onAuthRefreshSuccess = refreshAvailableRoles;

    initializeKeycloak()
      .then((isAuthenticated) => {
        window.clearTimeout(initTimeout);
        if (!active) {
          return;
        }

        if (!isAuthenticated) {
          const message = "Keycloak initialization completed without an authenticated session.";
          console.error(`[auth] ${message}`);
          setAuthError(message);
          setAuthenticated(false);
          return;
        }

        const returnPath = consumeAuthReturnPath();
        if (returnPath && returnPath !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
          router.replace(returnPath);
        }

        setAuthError(null);
        refreshAvailableRoles();
        setAuthenticated(isAuthenticated);
      })
      .catch((error: unknown) => {
        window.clearTimeout(initTimeout);
        if (!active) {
          return;
        }

        console.error("[auth] Keycloak initialization failed", error);
        const message =
          error instanceof Error
            ? `${error.name}: ${error.message}`
            : String(error);
        setAuthError(message);
        setAuthenticated(false);
      });

    keycloak.onTokenExpired = () => {
      void keycloak
        .updateToken(30)
        .catch(() => {
          void keycloak.login();
        });
    };

    return () => {
      active = false;
      window.clearTimeout(initTimeout);
      keycloak.onAuthSuccess = undefined;
      keycloak.onAuthRefreshSuccess = undefined;
      keycloak.onTokenExpired = undefined;
    };
}, [isPublicAuthRoute, refreshAvailableRoles]);

useEffect(() => {
  if (!authenticated || isPublicAuthRoute) return;
  const redirectUri = `${window.location.origin}/login`;
  return watchAccountSession({
    apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000",
    getAccessToken: async () => {
      await keycloak.updateToken(10);
      return keycloak.token;
    },
    onSessionEnded: () => {
      setAuthenticated(false);
      setRolesReady(false);
      void keycloak.logout({ redirectUri }).catch(() => {
        keycloak.clearToken();
        window.location.replace(redirectUri);
      });
    },
  });
}, [authenticated, isPublicAuthRoute]);

const setActiveRole = useCallback((role: MisPortalRole) => {
  const selectedRole = getSelectableActiveRole(availableRoles, role);
  if (!selectedRole) {
    throw new Error("Active role must be a business role assigned to this user");
  }

  activeRoleRef.current = selectedRole;
  setActiveRoleState(selectedRole);
  window.localStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, selectedRole);
}, [availableRoles]);

useEffect(() => {
  if (!authenticated || !rolesReady) return;

  if (availableRoles.length === 0 && !hasAccessLogAdminRole && !hasSystemMonitorRole && pathname !== "/no-access") {
    router.replace("/no-access");
  } else if (availableRoles.length > 0 && pathname === "/no-access") {
    router.replace(activeRole === ROLES.TRAINER ? "/trainer/my-class-list" : "/dashboard");
  }
}, [authenticated, availableRoles, hasAccessLogAdminRole, hasSystemMonitorRole, pathname, rolesReady, router]);

useEffect(() => {
  if (authenticated && rolesReady && activeRole === ROLES.SALES && pathname === "/dashboard" &&
      window.sessionStorage.getItem(MAILBOX_CALLBACK_KEY)) {
    router.replace(MAILBOX_CALLBACK_PATH);
  }
}, [authenticated, rolesReady, activeRole, pathname, router]);

useEffect(() => {
  if (authenticated && rolesReady && activeRole === ROLES.TRAINER && (pathname === "/dashboard" || pathname === "/")) {
    router.replace("/trainer/my-class-list");
  }
}, [authenticated, rolesReady, activeRole, pathname, router]);

useEffect(() => {
  if (!authenticated || !rolesReady || !hasTrainerRole || !keycloak.token) return;
  const subject = keycloak.tokenParsed?.sub;
  if (!subject) return;
  let cancelled = false;
  const syncTrainerLogin = async () => {
    try {
      await keycloak.updateToken(30);
      const refreshedRoles = getAvailableBusinessRoles(keycloak.realmAccess?.roles ?? []);
      if (!keycloak.token || cancelled || !refreshedRoles.includes(ROLES.TRAINER)) return;
      await apiRequest("/api/v1/internal/trainers/portal-login", keycloak.token, ROLES.TRAINER, { method: "POST" });
    } catch (error) {
      console.error("Could not record successful Trainer portal login", error);
    }
  };
  void syncTrainerLogin();
  return () => { cancelled = true; };
}, [authenticated, hasTrainerRole, rolesReady]);

if (isPublicAuthRoute) {
  return (
    <AuthContext.Provider
      value={{
        keycloak,
        availableRoles,
        activeRole,
        rolesReady,
        setActiveRole,
        hasAccessLogAdminRole,
        hasSystemMonitorRole,
        roles: availableRoles,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

if (authError) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6">
      <section role="alert" className="w-full max-w-xl rounded-lg bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-gray-900">Login belum selesai</h1>
        <p className="mt-3 text-sm text-gray-600">
          Aplikasi tidak dapat menyelesaikan inisialisasi autentikasi. Silakan coba lagi.
        </p>
        {process.env.NODE_ENV === "development" && (
          <pre className="mt-4 overflow-auto whitespace-pre-wrap rounded bg-gray-100 p-3 text-xs text-gray-800">
            {authError}
          </pre>
        )}
        <button
          type="button"
          className="mt-6 rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
          onClick={() => window.location.reload()}
        >
          Coba lagi
        </button>
      </section>
    </main>
  );
}

if (!authenticated) {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <div className="flex items-center gap-3">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-gray-800" />

        <p className="text-sm text-gray-600">Loading...</p>
      </div>
    </main>
  );
}

  if (!rolesReady || (availableRoles.length === 0 && !hasAccessLogAdminRole && !hasSystemMonitorRole && pathname !== "/no-access")) {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <p className="text-sm text-gray-600">Loading access context...</p>
    </main>
  );
}

return (
  <AuthContext.Provider
    value={{
      keycloak,
      availableRoles,
      activeRole,
      rolesReady,
      setActiveRole,
      hasAccessLogAdminRole,
      hasSystemMonitorRole,
      roles: availableRoles,
    }}
  >
    {children}
  </AuthContext.Provider>
);
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside KeycloakAuthProvider");
  }

  return context;
}
