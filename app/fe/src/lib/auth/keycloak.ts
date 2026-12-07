"use client";

import Keycloak from "keycloak-js";
import { preserveMailboxCallback } from "./quotation-mailbox-callback";

const keycloak = new Keycloak({
  url: process.env.NEXT_PUBLIC_KEYCLOAK_URL ?? "http://auth.localhost:4000",

  realm: process.env.NEXT_PUBLIC_KEYCLOAK_REALM ?? "mis-student-portal",

  clientId: process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID ?? "mis-student-portal-frontend",
});

/*
 * React development mode dapat menjalankan effect
 * lebih dari sekali.
 *
 * Karena Keycloak tidak boleh di-init dua kali
 * pada instance yang sama, kita simpan Promise-nya.
 */
let initPromise: Promise<boolean> | null = null;
const AUTH_RETURN_PATH_KEY = "mis-auth-return-path";

export function consumeAuthReturnPath(): string | null {
  const returnPath = window.sessionStorage.getItem(AUTH_RETURN_PATH_KEY);
  window.sessionStorage.removeItem(AUTH_RETURN_PATH_KEY);
  if (!returnPath || !returnPath.startsWith("/") || returnPath.startsWith("//")) return null;

  try {
    const target = new URL(returnPath, window.location.origin);
    return target.origin === window.location.origin
      ? `${target.pathname}${target.search}${target.hash}`
      : null;
  } catch {
    return null;
  }
}

export function initializeKeycloak() {
  if (!initPromise) {
    preserveMailboxCallback(window.location, window.history, window.sessionStorage);
    const currentUrl = new URL(window.location.href);
    const isKeycloakCallback = currentUrl.searchParams.has("code") || currentUrl.searchParams.has("error");
    if (!isKeycloakCallback) {
      const returnPath = currentUrl.pathname === "/" || currentUrl.pathname === "/login"
        ? "/dashboard"
        : `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`;
      window.sessionStorage.setItem(AUTH_RETURN_PATH_KEY, returnPath);
    }

    initPromise = keycloak.init({
      onLoad: "login-required",
      checkLoginIframe: false,
      pkceMethod: "S256",
      // /dashboard is registered as a valid redirect URI in the Keycloak client.
      // The requested page is restored from sessionStorage after authentication.
      redirectUri: `${window.location.origin}/dashboard`,
    });
  }

  return initPromise;
}

export default keycloak;
