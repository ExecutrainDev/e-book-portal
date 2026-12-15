"use client";

import { useEffect, useState } from "react";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { ROLES } from "@mis/shared-types";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { createApiClient } from "@mis/api-client";

const apiRequest = createApiClient(
  process.env.NEXT_PUBLIC_API_BASE_URL ??
    (process.env.NODE_ENV === "production" ? "https://api-gateway.executrain.co.id" : "http://api.localhost:4000"),
);

export default function MyProfilePage() {
  const { keycloak, activeRole } = useStudentPortalAuth();
  const isPic = activeRole === ROLES.PIC;
  const [profile, setProfile] = useState<{ name: string; email: string; accountName: string | null; companyRole: string | null; active: boolean } | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const rawUserName =
    keycloak.tokenParsed?.name ||
    keycloak.tokenParsed?.preferred_username ||
    keycloak.tokenParsed?.email;
  const rawUserEmail = keycloak.tokenParsed?.email;

  const userName = profile?.name || rawUserName || "Student";
  const userEmail = profile?.email || rawUserEmail || "";
  const userAccount = profile?.accountName || "—";
  const userRole = profile?.companyRole || "—";

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      if (!keycloak.token || activeRole !== ROLES.STUDENT) return;
      try {
        await keycloak.updateToken(30);
        const result = await apiRequest<typeof profile extends infer _T ? { name: string; email: string; accountName: string | null; companyRole: string | null; active: boolean } : never>("/api/v1/internal/student-profile/me", keycloak.token, activeRole);
        if (active) setProfile(result);
      } catch (error) {
        if (active) setProfileError(error instanceof Error ? error.message : "Unable to load student profile");
      }
    }
    void loadProfile();
    return () => { active = false; };
  }, [keycloak, activeRole]);

  const userInitials = userName
    .split(" ")
    .map((n: string) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Password fields
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);

  const handleOpenModal = () => {
    setErrorMessage(null);
    if (!currentPassword.trim()) {
      setErrorMessage("Please enter your current password.");
      return;
    }
    if (!newPassword.trim()) {
      setErrorMessage("Please enter a new password.");
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== repeatPassword) {
      setErrorMessage("New password and repeat password do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMessage("New password must be different from current password.");
      return;
    }
    setIsConfirmModalOpen(true);
  };

  const handleConfirmSavePassword = async () => {
    if (!keycloak.token || activeRole !== ROLES.STUDENT) {
      setErrorMessage("Please sign in with your Student account before changing your password.");
      return;
    }
    try {
      await keycloak.updateToken(30);
      const result = await apiRequest<{ changed: boolean; emailSent: boolean }>("/api/v1/internal/student-profile/me/password", keycloak.token, activeRole, {
        method: "POST", body: JSON.stringify({ currentPassword, newPassword }),
      });
      setIsConfirmModalOpen(false);
      setSuccessMessage(result.emailSent ? "Password updated. A confirmation email was sent." : "Password updated successfully.");
      setCurrentPassword(""); setNewPassword(""); setRepeatPassword(""); setErrorMessage(null);
    } catch (error) {
      setIsConfirmModalOpen(false);
      setErrorMessage(error instanceof Error ? error.message : "Unable to change password.");
    }
  };

  return (
    <StudentPortalShell title="My Profile">
      <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
        {/* 1. Header Box */}
        <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-between items-start gap-1.5 shadow-xs">
          <h1 className="text-gray-600 text-3xl font-medium font-sans">
            My Profile
          </h1>
          <p className="text-zinc-950/60 text-sm font-normal font-sans">
            View your profile details on this page, and you can also change your password
            here.
          </p>
        </div>

        {/* Success Alert Banner */}
        {successMessage && (
          <div className="w-full p-4 bg-green-500/10 border border-green-500 rounded-2xl flex items-center gap-3 transition-all">
            <LordIcon
              src="check-circle"
              size={20}
              colors="primary:#22c55e,secondary:#22c55e"
            />
            <span className="text-green-700 text-sm font-medium font-sans">
              {successMessage}
            </span>
          </div>
        )}
        {profileError && <div role="alert" className="w-full rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{profileError}</div>}

        {/* 2. Main Content: 2 Columns Side by Side */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Left Column: Profile Card */}
          <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
            <div className="w-full flex flex-col justify-start items-start gap-6">
              {/* Card Title */}
              <div className="w-full flex items-center gap-3 pb-1 border-b border-rose-50">
                <LordIcon
                  src="avatar-circle"
                  size={20}
                  colors="primary:#de1641,secondary:#de1641"
                />
                <h2 className="flex-1 text-rose-600 text-base font-medium font-sans">
                  {isPic ? "PIC Profile" : "Profile Details"}
                </h2>
              </div>

              {/* Profile Details Container */}
              <div className="w-full p-3 bg-neutral-50 rounded-xl border border-rose-50 flex flex-col justify-center items-start gap-4">
                {/* User Identity Header */}
                <div className="w-full flex items-center gap-3">
                  <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-orange-600 rounded-[100px] flex justify-center items-center text-white text-base font-medium font-sans shrink-0 shadow-xs">
                    {userInitials}
                  </div>
                  <div className="flex-1 flex flex-col justify-center items-start gap-0.5 min-w-0">
                    <div className="w-full text-gray-600 text-2xl font-medium font-sans truncate">
                      {userName}
                    </div>
                    <div className="w-full text-zinc-950/60 text-base font-normal font-sans truncate">
                      {userEmail}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <Badge variant="success" showDot>
                      Active
                    </Badge>
                  </div>
                </div>

                <div className="w-full border-t border-rose-50" />

                {/* Account row */}
                <div className="w-full flex items-start gap-6">
                  <div className="w-28 flex items-center gap-2 shrink-0">
                    <LordIcon
                      src="building"
                      size={18}
                      colors="primary:#4b5563,secondary:#9ca3af"
                    />
                    <span className="text-zinc-950/60 text-base font-normal font-sans">
                      Account
                    </span>
                  </div>
                  <div className="flex-1 text-gray-600 text-base font-medium font-sans">
                    {userAccount}
                  </div>
                </div>

                {/* Role row */}
                <div className="w-full flex items-start gap-6">
                  <div className="w-28 flex items-center gap-2 shrink-0">
                    <LordIcon
                      src="briefcase"
                      size={18}
                      colors="primary:#4b5563,secondary:#9ca3af"
                    />
                    <span className="text-zinc-950/60 text-base font-normal font-sans">
                      Role
                    </span>
                  </div>
                  <div className="flex-1 text-gray-600 text-base font-medium font-sans">
                    {userRole}
                  </div>
                </div>
              </div>
            </div>

            {/* Manage Profile Notice InfoBox */}
            <InfoBox
              title="Manage Profile"
              variant="solid"
              icon="info"
              className="w-full"
            >
              Only an Sales can make profile changes in the database. Students can only change their passwords for the account portal.
            </InfoBox>
          </div>

          {/* Right Column: Change Password Card */}
          <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
            {/* Card Title */}
            <div className="w-full flex items-center gap-3 pb-1 border-b border-rose-50">
              <LordIcon
                src="shield-check"
                size={20}
                colors="primary:#de1641,secondary:#de1641"
              />
              <h2 className="flex-1 text-rose-600 text-base font-medium font-sans">
                Change Password
              </h2>
            </div>

            {/* Error Message if any */}
            {errorMessage && (
              <div className="w-full p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-600 flex items-center gap-2 font-sans">
                <LordIcon
                  src="cross-circle"
                  size={16}
                  colors="primary:#dc2626,secondary:#dc2626"
                />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Form Inputs */}
            <div className="w-full flex flex-col gap-3">
              <Input
                label="Current Password *"
                type="password"
                placeholder="Your current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                containerClassName="w-full"
                required
              />

              <Input
                label="New Password *"
                type="password"
                placeholder="Your new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                containerClassName="w-full"
                required
              />

              <Input
                label="Repeat New Password *"
                type="password"
                placeholder="New Password"
                value={repeatPassword}
                onChange={(e) => setRepeatPassword(e.target.value)}
                containerClassName="w-full"
                required
              />
            </div>

            {/* Changing Password InfoBox */}
            <InfoBox
              title="Changing Password"
              variant="solid"
              icon="info"
              className="w-full"
            >
              The system will send a notification to your email to confirm the password change for your portal account.
            </InfoBox>

            {/* Save Button */}
            <div className="w-full flex justify-end pt-2">
              <Button
                variant="primary"
                leftIcon="save"
                onClick={handleOpenModal}
              >
                Save New Password
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Save New Password Confirmation Modal */}
      <Modal
        open={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        className="w-[480px] max-w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col gap-6 shadow-2xl font-sans"
      >
        <div className="w-full flex flex-col gap-4">
          <div className="w-full flex justify-between items-start">
            <h2 className="text-gray-600 text-2xl font-medium font-sans">
              Save New Password?
            </h2>
            <IconButton
              icon="close"
              label="Close"
              size="sm"
              onClick={() => setIsConfirmModalOpen(false)}
            />
          </div>

          <div className="border-b border-rose-50 w-full" />

          <p className="text-zinc-950/60 text-sm font-normal font-sans">
            Are you sure you want to save the new password for your portal account?
          </p>
        </div>

        <div className="w-full flex items-center gap-3">
          <Button
            variant="gray"
            fullWidth
            className="rounded-[100px] border border-zinc-200"
            onClick={() => setIsConfirmModalOpen(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            fullWidth
            onClick={handleConfirmSavePassword}
          >
            Yes
          </Button>
        </div>
      </Modal>
    </StudentPortalShell>
  );
}
