"use client";

import Keycloak, { type KeycloakInstance } from "keycloak-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createApiClient } from "@mis/api-client";
import { getAvailableRoles, getSelectableActiveRole, resolveActiveRole, watchAccountSession } from "@mis/auth";
import { ROLES } from "@mis/shared-types";
import { usePathname, useRouter } from "next/navigation";
import { PITCH_E_COURSEWARE_ONLY } from "@/lib/pitch-mode";

const STUDENT_PORTAL_ROLES = [ROLES.STUDENT, ROLES.PIC] as const;
type StudentPortalRole = (typeof STUDENT_PORTAL_ROLES)[number];
const ACTIVE_ROLE_STORAGE_KEY = "student-portal-active-role";
const apiRequest = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");

const keycloak = new Keycloak({
  url: process.env.NEXT_PUBLIC_KEYCLOAK_URL ?? "http://auth.localhost:4000",
  realm: process.env.NEXT_PUBLIC_KEYCLOAK_REALM ?? "mis-student-portal",
  clientId: process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID ?? "student-portal-frontend",
});

let initPromise: Promise<boolean> | null = null;
function initializeKeycloak() {
  if (!initPromise) {
    let redirectUri: string | undefined;
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("code");
      url.searchParams.delete("state");
      url.searchParams.delete("session_state");
      url.searchParams.delete("iss");
      // PITCH MODE: students land on e-Courseware after login (see @/lib/pitch-mode.ts).
      const studentHome = PITCH_E_COURSEWARE_ONLY ? "/e-courseware" : "/dashboard";
      const isRoot = url.pathname === "/" || url.pathname === "" || url.pathname === "/dashboard";
      redirectUri = isRoot ? `${url.origin}${studentHome}` : url.toString();
    }
    initPromise = keycloak.init({
      onLoad: "login-required",
      checkLoginIframe: false,
      pkceMethod: "S256",
      redirectUri,
    });
  }
  return initPromise;
}

type StudentPortalAuthContextValue = {
  keycloak: KeycloakInstance;
  availableRoles: StudentPortalRole[];
  activeRole: StudentPortalRole | null;
  setActiveRole: (role: StudentPortalRole) => void;
};

const StudentPortalAuthContext = createContext<StudentPortalAuthContextValue | null>(null);

export function StudentPortalAuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [availableRoles, setAvailableRoles] = useState<StudentPortalRole[]>([]);
  const [activeRole, setActiveRoleState] = useState<StudentPortalRole | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const syncedStudentSubject = useRef<string | null>(null);

  const updateRoles = useCallback(() => {
    const roles = getAvailableRoles(STUDENT_PORTAL_ROLES, keycloak.realmAccess?.roles ?? []);
    const selected = resolveActiveRole(roles, window.localStorage.getItem(ACTIVE_ROLE_STORAGE_KEY));
    setAvailableRoles(roles);
    setActiveRoleState(selected);
    if (selected) window.localStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, selected);
    setReady(true);
  }, []);

  useEffect(() => {
    let active = true;
    initializeKeycloak().then((isAuthenticated) => {
      if (!active) return;
      setAuthenticated(isAuthenticated);
      if (isAuthenticated) updateRoles();
      else { setError(true); setReady(true); }
    }).catch((authError: unknown) => {
      console.error("Student Portal Keycloak initialization failed", authError);
      if (active) { setError(true); setReady(true); }
    });
    keycloak.onAuthSuccess = updateRoles;
    keycloak.onAuthRefreshSuccess = updateRoles;
    keycloak.onTokenExpired = () => {
      void keycloak.updateToken(30).catch(() => { void keycloak.login(); });
    };
    return () => {
      active = false;
      keycloak.onAuthSuccess = undefined;
      keycloak.onAuthRefreshSuccess = undefined;
      keycloak.onTokenExpired = undefined;
    };
  }, [updateRoles]);

  useEffect(() => {
    if (!authenticated || !ready) return;
    // PITCH MODE: logout returns to e-Courseware entry point.
    const redirectUri = `${window.location.origin}${PITCH_E_COURSEWARE_ONLY ? "/e-courseware" : "/dashboard"}`;
    return watchAccountSession({
      apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000",
      getAccessToken: async () => {
        await keycloak.updateToken(10);
        return keycloak.token;
      },
      onSessionEnded: () => {
        setAuthenticated(false);
        setReady(false);
        void keycloak.logout({ redirectUri }).catch(() => {
          keycloak.clearToken();
          window.location.replace(redirectUri);
        });
      },
    });
  }, [authenticated, ready]);

  useEffect(() => {
    if (!authenticated || !ready) return;
    if (availableRoles.length === 0 && pathname !== "/no-access") router.replace("/no-access");
    else if (availableRoles.length > 0 && pathname === "/no-access") router.replace("/dashboard");
  }, [authenticated, availableRoles, pathname, ready, router]);

  useEffect(() => {
    if (!authenticated || !ready || !activeRole || !keycloak.token) return;
    const subject = `${keycloak.tokenParsed?.sub}:${activeRole}`;
    if (!keycloak.tokenParsed?.sub || syncedStudentSubject.current === subject) return;
    let cancelled = false;
    const recordLogin = async () => {
      try {
        await keycloak.updateToken(30);
        if (!cancelled && keycloak.token) {
          await apiRequest("/api/v1/external/me", keycloak.token, activeRole);
          syncedStudentSubject.current = subject;
        }
      } catch (firstError) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        if (cancelled || !keycloak.token) return;
        try {
          await apiRequest("/api/v1/external/me", keycloak.token, activeRole);
          syncedStudentSubject.current = subject;
        } catch (retryError) {
          console.warn("Could not record portal login", retryError ?? firstError);
        }
      }
    };
    void recordLogin();
    return () => { cancelled = true; };
  }, [authenticated, activeRole, ready]);

  const setActiveRole = useCallback((requestedRole: StudentPortalRole) => {
    const selected = getSelectableActiveRole(availableRoles, requestedRole);
    if (!selected) throw new Error("Select a Student Portal role assigned to this account.");
    setActiveRoleState(selected);
    window.localStorage.setItem(ACTIVE_ROLE_STORAGE_KEY, selected);
  }, [availableRoles]);

  const value = useMemo(() => ({ keycloak, availableRoles, activeRole, setActiveRole }), [availableRoles, activeRole, setActiveRole]);

  if (error) return <main className="flex min-h-screen items-center justify-center p-6"><p role="alert">We could not sign you in. Refresh the page and try again.</p></main>;
  if (!authenticated || !ready) return <main className="flex min-h-screen items-center justify-center text-sm text-slate-600">Loading Student Portal…</main>;

  return <StudentPortalAuthContext.Provider value={value}>{children}</StudentPortalAuthContext.Provider>;
}

export function useStudentPortalAuth() {
  const value = useContext(StudentPortalAuthContext);
  if (!value) throw new Error("useStudentPortalAuth must be used inside StudentPortalAuthProvider");
  return value;
}

