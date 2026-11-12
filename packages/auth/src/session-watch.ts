export type SessionWatchOptions = {
  apiBaseUrl: string;
  getAccessToken: () => Promise<string | undefined>;
  onSessionEnded: () => void;
};

/** Check server-side Keycloak state even when the user is idle and the JWT has not expired. */
export function watchAccountSession({ apiBaseUrl, getAccessToken, onSessionEnded }: SessionWatchOptions): () => void {
  let stopped = false;
  let checking = false;
  let ended = false;
  const endSession = () => {
    if (stopped || ended) return;
    ended = true;
    onSessionEnded();
  };
  const check = async () => {
    if (stopped || checking || ended) return;
    checking = true;
    try {
      let token: string | undefined;
      try {
        token = await getAccessToken();
      } catch {
        endSession();
        return;
      }
      if (!token) {
        endSession();
        return;
      }
      try {
        const response = await fetch(`${apiBaseUrl}/api/v1/auth/session`, {
          headers: { authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: AbortSignal.timeout(3_000),
        });
        if (response.status === 401) endSession();
      } catch {
        // An unreachable gateway is retried; protected API routes fail closed server-side.
      }
    } finally {
      checking = false;
    }
  };
  const checkWhenVisible = () => { if (document.visibilityState === "visible") void check(); };
  const timer = window.setInterval(() => { void check(); }, 3_500);
  window.addEventListener("focus", checkWhenVisible);
  document.addEventListener("visibilitychange", checkWhenVisible);
  void check();
  return () => {
    stopped = true;
    window.clearInterval(timer);
    window.removeEventListener("focus", checkWhenVisible);
    document.removeEventListener("visibilitychange", checkWhenVisible);
  };
}
