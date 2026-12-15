"use client";

import { useCallback } from "react";
import { useAuth } from "@/providers/keycloak-provider";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000";

export function useSystemMonitorApi() {
  const { keycloak, hasSystemMonitorRole } = useAuth();

  return useCallback(async function systemMonitorRequest(path: string, init: RequestInit = {}) {
    if (!hasSystemMonitorRole) throw new Error("Akses System Monitoring diperlukan");
    try {
      await keycloak.updateToken(30);
    } catch {
      await keycloak.login();
      throw new Error("Sesi berakhir; silakan login kembali");
    }
    if (!keycloak.token) throw new Error("Token akses tidak tersedia");

    try {
      return await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        cache: "no-store",
        headers: { ...init.headers, Authorization: `Bearer ${keycloak.token}` },
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      throw new Error("Tidak dapat terhubung ke layanan monitoring. Coba lagi.");
    }
  }, [hasSystemMonitorRole, keycloak]);
}
