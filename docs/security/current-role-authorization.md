# Current role authorization

The Gateway validates the user's access token and reads the user's current realm roles from Keycloak for every protected request. It forwards only that current role list to downstream APIs. A role removed in Keycloak is rejected on the next request, even while an older access token still contains it. If Keycloak cannot be reached, the Gateway fails closed with `503 ROLE_CHECK_UNAVAILABLE`.

Internal API action rules live in `app/be/internal-api/src/modules/authorization/role-access-policy.service.ts`. The database table `role_access_matrix` is no longer used and the next Internal API migration drops it. Keycloak remains the source of user-to-role assignments; the code defines which actions each active role can perform. Data ownership and domain rules remain enforced by the relevant routes and services.

Each user-facing business handler is wrapped with `authorizedBusinessHandler(...)` and receives the validated actor as its first `auth` parameter. The wrapper checks the declared role and/or resource action before running the handler. Existing route middleware remains as an earlier check. Account-provisioning and access-log handlers use `authorizedAdminBusinessHandler(...)` because they run under the separate `mis-user-provisioner` admin context. Student API PIC-management service handlers require the forwarded Sales actor.

## Keycloak role reader client

Create a confidential OpenID Connect client in the `mis-student-portal` realm:

1. Client ID: `mis-role-reader` (or set `KEYCLOAK_ROLE_READER_CLIENT_ID` to the chosen ID).
2. Enable **Client authentication** and **Service account roles**. Standard/browser flows are not needed.
3. In the service account's **Service account roles**, assign only `realm-management` → `view-users`.
4. Copy the client secret into `KEYCLOAK_ROLE_READER_CLIENT_SECRET` in the Gateway deployment environment. Keep it private; do not put it in a frontend or commit it.

The Gateway needs network access to the Keycloak Admin API through `KEYCLOAK_INTERNAL_URL` (in Compose, `http://keycloak:8080`). The role reader uses client credentials and calls the user realm-role-mappings endpoint. It caches only its short-lived service token, never a user's role membership.

## Deployment

Set `KEYCLOAK_ROLE_READER_CLIENT_SECRET` in Dokploy for the Gateway stack, then deploy the Gateway and Internal API images. Run the Internal API migration service so `role_access_matrix` is dropped. The app fails closed until the role-reader client and secret are configured correctly. No permission seeder is needed after this migration.
