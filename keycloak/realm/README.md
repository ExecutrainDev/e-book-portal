# Realm bootstrap

The starter imports `mis-student-portal.json` on the first Keycloak startup.

The bootstrap realm selects the `mis-student-portal` login theme and allows sign-in by email or username. If the realm already exists in Keycloak, update these settings under **Realm settings → Themes → Login theme** and **Login → Login with email**; startup realm import does not overwrite an existing realm.

## ST-01 login and password recovery

The login theme accepts either username or email. Password recovery uses a Keycloak provider that permits only the newest reset token and requires the authentication session from the browser that requested the email. The action token is single-use and expires after 900 seconds (15 minutes). Reused, superseded, expired, and cross-browser links show the themed English invalid-link page. The custom provider is packaged into the Keycloak image from `providers/st01`; rebuild Keycloak after changing it. SMTP settings must be configured on the `mis-student-portal` realm; `MAIL_*` environment variables alone do not configure Keycloak. Keep SMTP credentials only in the ignored local `keycloak/.env` (or a deployment secret manager), never in the realm JSON.

The custom `UPDATE_PASSWORD` page retains Keycloak's native `logout-sessions` form control and checks it by default. Keycloak's required-action handler invalidates the user's other sessions when the password update succeeds and that control is submitted.

For a local realm, run the helper after Keycloak is available to apply settings to an existing realm. SMTP is applied only when `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, and `MAIL_FROM_ADDRESS` are all set in `keycloak/.env`; otherwise the helper leaves the realm's current SMTP settings unchanged. `MAIL_ENCRYPTION` accepts `tls`, `ssl`, or `none` (defaults to `tls`):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\keycloak\scripts\configure-st01.ps1 -Apply
```

To update only the existing local realm's brute-force settings without changing SMTP or OIDC clients, run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\keycloak\scripts\configure-login-lockout.ps1 -Apply
```

Without `-Apply`, this script prints the intended change and does not contact Keycloak or modify settings. It uses the local bootstrap admin values from the root `.env` and always targets `http://localhost:<KEYCLOAK_PORT>`; it is not a production deployment script.

An account is temporarily locked for 5 minutes after 10 consecutive failed login attempts. This is a realm-wide setting and applies to every account in the shared MIS realm, including Student/PIC and internal roles. A successful login resets the failure count. The realm uses English as its supported and default login language. The script reads local credentials without printing them and updates the existing local realm through the Admin API. `mis-student-portal.json` carries non-secret bootstrap settings for a newly imported realm; applying runtime settings to an already-existing realm requires the helper.

### Production rollout

Realm import does not overwrite an existing production realm. Apply the setting in the production Keycloak Admin Console under **Realm settings → Security defenses → Brute Force Detection**:

- Brute Force Detection: **On**
- Max Login Failures: **10**
- Wait Increment: **300 seconds**
- Max Wait: **300 seconds**
- Permanent Lockout: **Off**

Save the realm settings. The rule applies across both frontends because they use this same realm. Verify with a dedicated test account, not a real user's account: submit 10 incorrect passwords, confirm another login is blocked, wait 5 minutes, then confirm the account can try again. A successful login resets the failure count. Do not run `configure-st01.ps1` against production as-is: it targets `localhost` and also updates local OIDC clients and SMTP settings.

The browser OIDC clients `mis-student-portal-frontend` and `student-portal-frontend` are public and use PKCE with S256. They share this realm and its users/roles, but each has its own redirect URI and web-origin allowlist. Neither may have a client secret because browser code cannot keep one confidential. After importing an existing realm, run the helper above with `-Apply`; it creates/configures both browser clients and the confidential `mis-role-reader` service client, including its least-privilege `realm-management.view-users` role. Realm import only applies on first creation. The helper adds localhost origins for local development. Add the Student Portal production redirect URI and origin after its domain is decided. Backend service clients remain confidential and their secrets stay in local environment files or a deployment secret manager.

The Gateway checks the user's current `enabled` flag and active Keycloak session ID on every protected business and admin request. It rejects an unexpired JWT after the account is disabled or the session is removed. Both portals call `/api/v1/auth/session` about every 3.5 seconds while open and redirect to login when Keycloak reports that the account or session is no longer active. The Gateway's `mis-role-reader` service account must be able to read users and their sessions through `realm-management.view-users`; if Keycloak is unavailable, protected requests fail closed with HTTP 503. Master Admin's **Suspend Sessions** action calls Keycloak's per-user logout endpoint through the internal account provisioner, which requires `realm-management.manage-users`.

## MIS account provisioning

The realm bootstrap defines `mis-user-provisioner` for trusted account operators and `mis-system-monitor` for technical monitoring readers as administrative realm roles (not business roles). It also defines `mis-account-provisioner` as a confidential service-account client. These roles are not `activeRole`s.

For an existing realm, startup import does not update it. In the Keycloak Admin Console, create/import these definitions if absent, assign `mis-user-provisioner` only to trusted MIS operators, and assign the service account for `mis-account-provisioner` the `realm-management.manage-users` and `realm-management.view-realm` roles for this realm only. `view-realm` is needed to read realm roles and their members (including the Trainer directory). Keep Full Scope Allowed disabled and explicitly include both roles in the client's role scope mappings; ensure the default `roles` client scope supplies the role claims. Do not grant `realm-admin` or master-realm administrator roles. Copy the current client secret to `KEYCLOAK_PROVISIONER_CLIENT_SECRET` in the local `app/be/internal-api/.env`; never put it in the frontend, Gateway, or a committed env file.

After updating this env file, run `docker compose up -d --no-deps --force-recreate internal-api` so Docker loads the new value. A plain container restart retains its old environment. After a realm reset, recheck the generated secret, service-account roles, and role scope mappings. A failed client-credentials request indicates an authentication problem; a successful token followed by HTTP 403 on role/user reads indicates missing permissions or role claims. Keycloak's [role resource implementation](https://github.com/keycloak/keycloak/blob/26.7.3/services/src/main/java/org/keycloak/services/resources/admin/RoleContainerResource.java) checks both role-view and user-query permissions when listing role members.

MIS Student, PIC, and Trainer creation flows tag new Keycloak users with `mis_account_source=AUTOMATIC`. The administrative `/api/v1/admin/accounts` creation flow tags them `MANUAL`. For a local realm that already exists, run `powershell -NoProfile -ExecutionPolicy Bypass -File .\keycloak\scripts\configure-account-source.ps1 -Apply` from the repository root. This merges the `mis_account_source` definition from `user-profile/mis-student-portal.json` into the existing Keycloak User Profile without replacing its other attributes. The setting declares the allowed values and keeps the field admin-only. The file is kept outside `realm/` so Keycloak's realm importer does not treat it as a realm. When an operator creates an account directly in the Keycloak Admin Console, they select `MANUAL` for this attribute. The attribute is stored in Keycloak's database for future use and is not displayed in the MIS interface. It is not a role or authorization input. The Internal API verifies that Keycloak actually persisted the source attribute before it completes account provisioning.

The trusted MIS account endpoint is mounted at `/api/v1/admin/accounts` on the Gateway. `GET` supports `role` (one of the seven business roles), `status=all|enabled|disabled`, `page`, and `pageSize` (1–100); the response includes business roles, enabled status, and source (`UNKNOWN` when Keycloak has no recognized source value). `POST` creates a Keycloak user with the selected business role and source `MANUAL`. Both methods require a valid access token containing `mis-user-provisioner`; this administrative role is separate from the business `activeRole`.

## EN-07 System Monitoring access

`/admin/system-monitoring` and its API require the separate realm role `mis-system-monitor`. Assign it only to trusted developer or technical-support accounts. Do not assign it to the general `admin` business role. This role grants read-only access to critical alert summaries; detailed stack traces remain in server logs. The Admin Console menu is hidden without this role, and the Internal API independently rejects requests without it.

For an existing realm, import does not update existing roles. In the Keycloak Admin Console, create the realm role `mis-system-monitor` if absent and assign it only to the intended technical accounts. Ensure the frontend client's role scope includes this realm role and the access token contains it. Have the user sign out and sign in again after assignment so the token refreshes.

For a single historical account without a source, first apply the User Profile setting above. Then run a dry run in the Internal API container with `node scripts/backfill-keycloak-account-source.cjs --username <username>` and apply with `node scripts/backfill-keycloak-account-source.cjs --username <username> --apply`. The script uses the existing `KEYCLOAK_INTERNAL_URL`, `KEYCLOAK_REALM`, `KEYCLOAK_PROVISIONER_CLIENT_ID`, and `KEYCLOAK_PROVISIONER_CLIENT_SECRET` environment variables. It classifies users who currently have the PIC or Student realm role as `AUTOMATIC`; all other human users as `MANUAL`. It skips service accounts and users with a valid source, preserves other Keycloak attributes, and stops on an unrecognized source value or a Keycloak error. To backfill all accounts, first inspect the dry-run counts carefully because current roles cannot always distinguish manually created Trainer accounts from those provisioned through the Trainer workflow. Take a Keycloak database backup before applying a bulk backfill.

## ST-08 access event collection

The realm bootstrap enables selected user authentication/password events and Keycloak admin events without storing full admin-event representations. Those representations are deliberately disabled to avoid copying sensitive request payloads into the audit pipeline. Admin events are required for role assignment and account enable/disable actions.

For an existing realm, startup import does not update event settings or add the audit client. In the Keycloak Admin Console:

1. Enable user events and save the event types listed in `mis-student-portal.json`; retain both user and admin events for at least 400 days so the Internal API can recover after a temporary collection outage.
2. Enable admin-event logging, keep **Include Representation** off, and ensure event reads are enabled.
3. Create/enable the confidential service-account client `mis-audit-reader` if it is not already present. Assign only `realm-management.view-events` to its service account (not `realm-admin` and not `manage-users`).
4. Rotate the client secret in Keycloak, then set the new value as `KEYCLOAK_AUDIT_CLIENT_SECRET` in the Server B deployment environment. Production Compose enables event collection by default; keep the secret out of Git.

The Internal API polls Keycloak's Admin REST user-event and admin-event endpoints with an overlap window and idempotency keys. It stores a redacted normalized event in `security_access_log`; raw user-event details and admin representations are not copied. Keycloak event storage is a temporary source buffer; the Internal SQL Server audit tables are the MIS audit source. Do not clear Keycloak events until collection is healthy and verified.
