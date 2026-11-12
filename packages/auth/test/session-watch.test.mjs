import assert from "node:assert/strict";
import test from "node:test";
import { watchAccountSession } from "../dist/session-watch.js";

test("an idle portal signs out when Keycloak session verification returns 401", async () => {
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch };
  const browser = new EventTarget();
  const document = new EventTarget();
  document.visibilityState = "visible";
  let tick;
  let intervalMs;
  browser.setInterval = (callback, delay) => { tick = callback; intervalMs = delay; return 1; };
  browser.clearInterval = () => {};
  globalThis.window = browser;
  globalThis.document = document;
  let responseStatus = 503;
  globalThis.fetch = async () => new Response(null, { status: responseStatus });
  let logoutCount = 0;
  try {
    const stop = watchAccountSession({
      apiBaseUrl: "http://api.example.test",
      getAccessToken: async () => "valid-access-token",
      onSessionEnded: () => { logoutCount += 1; },
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(logoutCount, 0);
    assert.equal(intervalMs, 3_500);
    responseStatus = 401;
    tick();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(logoutCount, 1);
    tick();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(logoutCount, 1);
    stop();
  } finally {
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    globalThis.fetch = previous.fetch;
  }
});
