"use client";

import { useCallback } from "react";
import { ApiRequestError } from "@mis/api-client";
import { useAuth } from "@/providers/keycloak-provider";
import { apiRequest } from "@/lib/api/client";

export function useApi() {
  const { keycloak, activeRole } = useAuth();

  return useCallback(
    async function request<T>(path: string, init?: RequestInit) {
      try {
        await keycloak.updateToken(30);
      } catch {
        await keycloak.login();
        throw new Error("Session expired");
      }

      if (!keycloak.token) {
        throw new Error("No Keycloak access token available");
      }

      if (!activeRole) {
        throw new Error("No active business role is available");
      }

      try {
        return await apiRequest<T>(path, keycloak.token, activeRole, init);
      } catch (error) {
        if (!(error instanceof ApiRequestError) || error.code !== "ACTIVE_ROLE_REVOKED") throw error;
        try {
          await keycloak.updateToken(-1);
        } catch {
          await keycloak.login();
        }
        throw new Error("Your role assignments changed. Access has been refreshed; try the action again.");
      }
    },
    [keycloak, activeRole]
  );
}
