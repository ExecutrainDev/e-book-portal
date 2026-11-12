# Sales Quotation workflow

- Sales can create quotations only for active corporate Accounts assigned to their Sales identity and active PICs assigned to those Accounts. Personal Accounts are excluded.
- Sales enters the quotation code manually (required, unique, maximum 30 characters). Codes may also be edited. Existing and soft-deleted codes remain reserved. Internal database IDs remain UUIDs; no sequence is used to assign quotation codes.
- Saving creates and sends a PDF immediately. Failed records remain available for retry. Every successful initial send or resend sets `WAITING`, since the newest emailed version is awaiting the PIC's response. Sales can change a quotation in `WAITING` to `APPROVED`, `CANCELLED`, or `REVISION`. Changing it to `REVISION` only changes the status and does not send email.
- Sales edits a quotation after it is in `REVISION`; saving changed details creates and emails a new PDF version. A successful send returns the status to `WAITING`. Deletes are soft deletes; sent-document rows and audit events remain.
- Each emailed PDF is uploaded as an authenticated Cloudinary asset, under the immutable quotation UUID and version rather than an editable code. Older assets remain accessible using their stored public IDs. Cloudinary credentials are read only from server environment variables. The document history stores the asset and recipient metadata.
- Schedule is rendered as `TBA`. Course duration is derived from the course duration in minutes, rounded up to eight-hour training days.
- VAT is 11% for Public/Online and 12% for Private/Inhouse.

Bank details are shared by all types through `BANK_TRANSFER_DETAILS` in `src/modules/quotations/quotation-document.ts`. Configure `MAIL_*` and all three `CLOUDINARY_*` variables in the internal API environment as well.

The internal API development and production images include Chromium for PDF generation. After changing the Dockerfile, rebuild the local service with `docker compose up -d --no-deps --build internal-api`. SMTP for quotation delivery is configured in the internal API environment separately from Keycloak's realm email settings. Retry an existing `SEND_FAILED` quotation with **Resend Quotation** instead of creating a duplicate.

## Send from each sales mailbox (Microsoft 365)

This feature is opt-in. The default `QUOTATION_MAIL_MODE=smtp` keeps the existing shared SMTP sender. Set `QUOTATION_MAIL_MODE=microsoft` to require each sales user to connect their own Microsoft 365 mailbox; there is no shared SMTP fallback in that mode.

1. In Microsoft Entra, use a single-tenant app registration with Microsoft Graph **delegated** `Mail.Send` and `User.Read` permissions. Grant consent as required by your tenant. The OAuth flow also requests `openid` and `offline_access`.
2. Under **Authentication**, add these **Web** redirect URIs, as applicable:
   - Local: `http://localhost:3100/sales/quotation`
   - Production: `https://mis.executrain.co.id/sales/quotation`
3. Generate an app client secret and a separate random 32-byte encryption key. For example, generate the key locally with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Store both securely; do not commit them or post them in chat.
4. Configure the internal API environment (`app/be/internal-api/.env` for local; the internal backend stack's environment or secret manager for `app/be/internal-api/docker-compose.internal-be.yaml` in production):

   ```dotenv
   QUOTATION_MAIL_MODE=microsoft
   MICROSOFT_TENANT_ID=<directory-tenant-id>
   MICROSOFT_CLIENT_ID=<application-client-id>
   MICROSOFT_CLIENT_SECRET=<client-secret-value>
   MICROSOFT_REDIRECT_URI=http://localhost:3100/sales/quotation
   MICROSOFT_TOKEN_ENCRYPTION_KEY=<base64-encoded-32-byte-key>
   ```

   For production, use the HTTPS redirect URI listed above. Set these values in the environment used to interpolate the internal backend Compose stack, not only in the frontend or gateway stack. The internal API container must be recreated or redeployed after changing them.
5. Apply internal database migrations and recreate the internal API so it receives the configuration. For local:

   ```powershell
   npm run migrate:internal
   docker compose up -d --no-deps --force-recreate internal-api
   ```

   For production, build and deploy the updated frontend and internal API images. Run the internal backend stack's `migrate-internal` service with its `migration` profile, using the same Compose project name and environment as the deployed stack so it connects to the existing database:

   ```sh
   docker compose --env-file <production-env-file> -p <internal-stack-project-name> -f app/be/internal-api/docker-compose.internal-be.yaml --profile migration run --rm migrate-internal
   ```

   Run this from the repository root on the server after the updated internal API image is available. Replace the placeholders with the actual secure environment file and existing project name; for Dokploy use the equivalent stack environment and project. Confirm the database and volume before running. Apply migrations before enabling Microsoft mode, then redeploy the internal API with the updated environment.
6. On the Quotation page with active role `sales`, choose **Connect Microsoft 365** and sign in to the mailbox whose primary Microsoft Graph `mail` address matches the sales user's Keycloak email. Choose **Disconnect mailbox** to delete the stored connection; revoke consent in Microsoft separately if required.

Refresh tokens are encrypted with AES-256-GCM in the internal database, bound to the Keycloak user ID. Preserve and back up the encryption key securely across deployments; changing or losing it makes existing connections unreadable, requiring users to reconnect. Use separate Entra registrations, secrets, and encryption keys for local and production. The application stores no Microsoft password. If consent or refresh credentials are revoked, disconnect and connect the mailbox again.

Quotation creation, editing for resend, and resend require a connected mailbox in Microsoft mode. Graph accepting a message does not guarantee final delivery; inspect the sales mailbox Sent Items and delivery reports. The direct attachment API supports PDFs smaller than 3 MiB. Keep `CLOUDINARY_*` configured for document storage; Keycloak SMTP and monitoring SMTP remain separate.
