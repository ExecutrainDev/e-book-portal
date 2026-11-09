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

export function initializeKeycloak() {
  if (!initPromise) {
    preserveMailboxCallback(window.location, window.history, window.sessionStorage);
    initPromise = keycloak.init({
      onLoad: "login-required",
      checkLoginIframe: false,
      pkceMethod: "S256",

      // Login always returns to the role-aware home; deep links are opened after
      // the user has entered the application and selected an active role.
      redirectUri: `${window.location.origin}/dashboard`,
    });
  }

  return initPromise;
}

export default keycloak;
