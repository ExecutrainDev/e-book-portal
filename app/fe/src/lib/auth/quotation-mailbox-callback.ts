export const MAILBOX_OAUTH_KEY = "quotation-mailbox-oauth";
export const MAILBOX_CALLBACK_KEY = "quotation-mailbox-callback";
export const MAILBOX_CALLBACK_PATH = "/sales/quotation";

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
