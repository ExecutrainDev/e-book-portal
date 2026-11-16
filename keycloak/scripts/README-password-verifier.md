# Student password change setup (ST-48)

The Student Portal verifies the current password through a dedicated confidential Keycloak client. The frontend client keeps Direct Access Grants disabled. The verifier client has no service account, no browser flow, and no admin roles.

Set a random secret of at least 32 characters as `KEYCLOAK_PASSWORD_VERIFY_CLIENT_SECRET` in the internal API environment. Set `KEYCLOAK_PASSWORD_VERIFY_CLIENT_ID=mis-password-verifier`. Configure the same secret in Keycloak by running `configure-password-verifier.cjs` from a container with Node.js and network access to Keycloak. The script requires `KEYCLOAK_ADMIN_URL`, `KEYCLOAK_ADMIN_USERNAME`, `KEYCLOAK_ADMIN_PASSWORD`, and `KEYCLOAK_PASSWORD_VERIFY_CLIENT_SECRET` environment variables. It can be run again safely.

The internal API also needs its existing `KEYCLOAK_PROVISIONER_CLIENT_SECRET` and SMTP variables (`MAIL_HOST`, `MAIL_PORT`, `MAIL_FROM_ADDRESS`, and SMTP credentials when required). Password changes are rejected before updating Keycloak when the email transport cannot connect. If email delivery fails after the password was changed, the API reports `changed: true, emailSent: false` so the user does not retry with an obsolete current password.

Do not expose the verifier secret in frontend variables or commit it to Git. Existing Keycloak realms are not updated by changing the realm import JSON; run the script for each deployment.
