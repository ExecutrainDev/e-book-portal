export const MAILBOX_OAUTH_KEY = "quotation-mailbox-oauth";
export const MAILBOX_CALLBACK_KEY = "quotation-mailbox-callback";
export const MAILBOX_CALLBACK_PATH = "/sales/quotation";
export const MAILBOX_RETURN_KEY = "sales-mailbox-return-to";
const SALES_MAILBOX_RETURN_PATHS = ["/sales/quotation", "/sales/request-form"] as const;

type ApiRequest = <T>(path: string, init?: RequestInit) => Promise<T>;

export async function beginSalesMailboxConnection(api: ApiRequest, returnPath: string): Promise<void> {
  if (!SALES_MAILBOX_RETURN_PATHS.includes(returnPath as (typeof SALES_MAILBOX_RETURN_PATHS)[number])) {
    throw new Error("Invalid return page for Microsoft connection");
  }

  const base64Url = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const state = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const result = await api<{ url: string }>("/api/v1/internal/quotations/mailbox/authorize", {
    method: "POST",
    body: JSON.stringify({ state, challenge }),
  });
  const url = new URL(result.url);
  if (url.protocol !== "https:" || url.hostname !== "login.microsoftonline.com") {
    throw new Error("Invalid Microsoft authorization URL");
  }

  window.sessionStorage.setItem(MAILBOX_OAUTH_KEY, JSON.stringify({ state, verifier, created: Date.now() }));
  window.sessionStorage.setItem(MAILBOX_RETURN_KEY, returnPath);
  window.location.assign(url.href);
}

export function preserveMailboxCallback(
  location: Pick<Location, "href">,
  history: Pick<History, "replaceState">,
  storage: Pick<Storage, "getItem" | "setItem">
): boolean {
  const url = new URL(location.href);
  if (url.pathname !== MAILBOX_CALLBACK_PATH) return false;
  const params = url.searchParams;
  if ((params.has("code") || params.has("error")) && params.has("state")) {
    const callback = new URLSearchParams();
    for (const name of ["code", "state", "error"]) {
      for (const value of params.getAll(name)) callback.append(name, value);
    }
    storage.setItem(MAILBOX_CALLBACK_KEY, callback.toString());
    for (const name of ["code", "state", "error", "error_description", "error_uri", "session_state"]) params.delete(name);
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
  return storage.getItem(MAILBOX_CALLBACK_KEY) !== null;
}
