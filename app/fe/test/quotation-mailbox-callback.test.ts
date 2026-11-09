import assert from "node:assert/strict";
import test from "node:test";
import { MAILBOX_CALLBACK_KEY, preserveMailboxCallback } from "../src/lib/auth/quotation-mailbox-callback";

function fixture(href: string) {
  const data = new Map<string, string>();
  const replacements: string[] = [];
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
  const history = { replaceState: (_data: unknown, _unused: string, url?: string | URL | null) => { replacements.push(String(url)); } };
  return { data, replacements, storage, history, location: { href } };
}

test("preserves Microsoft response across Keycloak login and removes credentials from URL", () => {
  const f = fixture("http://localhost:3100/sales/quotation?code=test-code&state=test-state&session_state=x&other=keep");
  assert.equal(preserveMailboxCallback(f.location, f.history, f.storage), true);
  assert.equal(f.data.get(MAILBOX_CALLBACK_KEY), "code=test-code&state=test-state");
  assert.deepEqual(f.replacements, ["/sales/quotation?other=keep"]);
  const afterKeycloak = { href: "http://localhost:3100/sales/quotation#state=keycloak&code=keycloak-code" };
  assert.equal(preserveMailboxCallback(afterKeycloak, f.history, f.storage), true);
  assert.equal(f.data.get(MAILBOX_CALLBACK_KEY), "code=test-code&state=test-state");
});

test("preserves an OAuth error without persisting its description", () => {
  const f = fixture("http://localhost:3100/sales/quotation?error=access_denied&error_description=private&state=test-state");
  assert.equal(preserveMailboxCallback(f.location, f.history, f.storage), true);
  assert.equal(f.data.get(MAILBOX_CALLBACK_KEY), "state=test-state&error=access_denied");
  assert.deepEqual(f.replacements, ["/sales/quotation"]);
});

test("leaves ordinary pages and Keycloak fragments untouched", () => {
  for (const href of [
    "http://localhost:3100/dashboard?code=x&state=y",
    "http://localhost:3100/sales/quotation#code=x&state=y",
    "http://localhost:3100/sales/quotation?code=x",
  ]) {
    const f = fixture(href);
    assert.equal(preserveMailboxCallback(f.location, f.history, f.storage), false);
    assert.equal(f.data.size, 0);
    assert.deepEqual(f.replacements, []);
  }
});
