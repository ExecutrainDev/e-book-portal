import { Router } from "express";
import nodemailer from "nodemailer";
import { ROLES } from "@mis/shared-types";
import { env } from "../../config/env";
import { Account, StudentMasterProfile } from "../../database/models";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";

export const studentProfileRouter = Router();
const realmUrl = `${env.keycloakUrl.replace(/\/$/, "")}/realms/${encodeURIComponent(env.keycloakRealm)}`;
const adminUrl = `${env.keycloakUrl.replace(/\/$/, "")}/admin/realms/${encodeURIComponent(env.keycloakRealm)}`;

async function serviceToken() {
  if (!env.keycloakProvisionerClientSecret) throw new Error("Keycloak account service is not configured");
  const body = new URLSearchParams({ grant_type: "client_credentials", client_id: env.keycloakProvisionerClientId, client_secret: env.keycloakProvisionerClientSecret });
  const response = await fetch(`${realmUrl}/protocol/openid-connect/token`, { method: "POST", body, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error("Unable to authenticate with Keycloak account service");
  const data = await response.json() as { access_token?: string };
  if (!data.access_token) throw new Error("Keycloak account service returned no token");
  return data.access_token;
}

async function passwordAvailability(subject: string) {
  const token = await serviceToken();
  const headers = { authorization: `Bearer ${token}` };
  const [credentialResponse, identityResponse, userResponse] = await Promise.all([
    fetch(`${adminUrl}/users/${encodeURIComponent(subject)}/credentials`, { headers, signal: AbortSignal.timeout(10_000) }),
    fetch(`${adminUrl}/users/${encodeURIComponent(subject)}/federated-identity`, { headers, signal: AbortSignal.timeout(10_000) }),
    fetch(`${adminUrl}/users/${encodeURIComponent(subject)}`, { headers, signal: AbortSignal.timeout(10_000) }),
  ]);
  if (!credentialResponse.ok || !identityResponse.ok || !userResponse.ok) throw new Error("Unable to inspect Keycloak credentials");
  const credentials = await credentialResponse.json() as Array<{ type?: string }>;
  const identities = await identityResponse.json() as Array<{ identityProvider?: string }>;
  const user = await userResponse.json() as { username?: string; enabled?: boolean };
  return { token, username: user.username, enabled: user.enabled === true,
    allowed: credentials.some((item) => item.type === "password") && identities.length === 0 };
}

async function studentProfile(subject: string) {
  const profile = await StudentMasterProfile.findOne({
    attributes: ["name", "email", "company_role", "portal_enabled", "last_login_at", "account_id"],
    where: { keycloak_subject: subject }, raw: true,
  });
  if (!profile) return null;
  const account = await Account.findByPk(profile.account_id, { attributes: ["name"], raw: true });
  return { profile, accountName: account?.name ?? null };
}

studentProfileRouter.get("/me", authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, _req, res) => {
  const student = await studentProfile(auth.userId);
  if (!student) return res.status(404).json({ message: "Student profile not found" });
  const { allowed, enabled } = await passwordAvailability(auth.userId);
  return res.json({ name: student.profile.name, email: student.profile.email, accountName: student.accountName,
    companyRole: student.profile.company_role, active: student.profile.portal_enabled && enabled,
    lastLoginAt: student.profile.last_login_at, canChangePassword: allowed });
}));

studentProfileRouter.post("/me/password", authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== "string" || typeof newPassword !== "string" || !currentPassword || !newPassword || newPassword.length > 256) {
    return res.status(400).json({ message: "Current and new passwords are required" });
  }
  if (currentPassword === newPassword) return res.status(400).json({ message: "New password must differ from the current password" });
  const student = await studentProfile(auth.userId);
  if (!student?.profile.portal_enabled) return res.status(403).json({ message: "Student account is not active" });
  const { token, allowed, username, enabled } = await passwordAvailability(auth.userId);
  if (!enabled) return res.status(403).json({ message: "Student account is not active" });
  if (!allowed) return res.status(403).json({ message: "Password changes are available only for local Keycloak accounts" });
  if (!username) throw new Error("Keycloak account has no username");
  if (!env.keycloakPasswordVerifyClientId || !env.keycloakPasswordVerifyClientSecret) {
    return res.status(503).json({ message: "Password change service is not configured" });
  }
  const verifyBody = new URLSearchParams({ grant_type: "password", client_id: env.keycloakPasswordVerifyClientId,
    client_secret: env.keycloakPasswordVerifyClientSecret, username, password: currentPassword });
  const verified = await fetch(`${realmUrl}/protocol/openid-connect/token`, {
    method: "POST", body: verifyBody, signal: AbortSignal.timeout(10_000),
  });
  if (!verified.ok) {
    const errorBody = await verified.json().catch(() => ({})) as { error?: string };
    if (errorBody.error === "invalid_grant") return res.status(400).json({ message: "Current password is incorrect or this account requires another sign-in step" });
    if (errorBody.error === "invalid_client" || errorBody.error === "unauthorized_client") return res.status(503).json({ message: "Password verification client is not configured in Keycloak" });
    throw new Error("Unable to verify current password with Keycloak");
  }
  const verifiedToken = (await verified.json() as { access_token?: string }).access_token;
  const tokenSubject = verifiedToken && JSON.parse(Buffer.from(verifiedToken.split(".")[1] ?? "", "base64url").toString())?.sub;
  if (tokenSubject !== auth.userId) return res.status(400).json({ message: "Current password could not be verified for this account" });
  if (!env.mailHost || !env.mailFromAddress) return res.status(503).json({ message: "Password notification email is not configured" });
  const transport = nodemailer.createTransport({ host: env.mailHost, port: env.mailPort, secure: env.mailPort === 465,
    ...(env.mailUsername && env.mailPassword ? { auth: { user: env.mailUsername, pass: env.mailPassword } } : {}),
    requireTLS: env.mailEncryption === "tls" });
  try {
    await transport.verify();
  } catch {
    return res.status(503).json({ message: "Password notification email service is unavailable" });
  }
  const update = await fetch(`${adminUrl}/users/${encodeURIComponent(auth.userId)}/reset-password`, {
    method: "PUT", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ type: "password", temporary: false, value: newPassword }), signal: AbortSignal.timeout(10_000),
  });
  if (!update.ok) {
    if (update.status === 400) return res.status(400).json({ message: "New password does not meet the Keycloak password policy" });
    throw new Error("Unable to update password in Keycloak");
  }

  await appendRequestAuditTrail(req, {
    action: "UPDATE",
    objectType: "STUDENT_CREDENTIAL",
    objectId: auth.userId,
    before: { changed: false },
    after: { changed: true },
    processName: "student-password-change",
  });

  let emailSent = false;
  try {
    await transport.sendMail({ from: { name: env.mailFromName, address: env.mailFromAddress }, to: student.profile.email,
      subject: "Your ExecuTrain portal password was changed",
      text: "Your ExecuTrain Student Portal password was changed. If you did not make this change, contact your administrator immediately." });
    emailSent = true;
  } catch (error) {
    console.error("Student password notification email failed", error);
  }
  return res.json({ changed: true, emailSent });
}));
