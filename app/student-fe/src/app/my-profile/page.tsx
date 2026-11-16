"use client";

import { useEffect, useState } from "react";
import { createApiClient } from "@mis/api-client";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { InfoBox } from "@mis/ui/info-box";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";

const apiRequest = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");
type Profile = { name: string; email: string; accountName: string | null; companyRole: string | null;
  active: boolean; lastLoginAt: string | null; canChangePassword: boolean };

export default function MyProfilePage() {
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  useEffect(() => {
    if (activeRole !== "student") return;
    let cancelled = false;
    async function load() {
      try {
        await keycloak.updateToken(30);
        if (!keycloak.token) throw new Error("Session expired");
        const data = await apiRequest<Profile>("/api/v1/internal/student-profile/me", keycloak.token!, "student");
        if (!cancelled) setProfile(data);
      } catch {
        if (!cancelled) setProfileError("Could not load your profile. Please refresh the page.");
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [activeRole, keycloak]);

  const userName = profile?.name ?? "—";
  const userEmail = profile?.email ?? "—";
  const initials = userName
    .split(" ")
    .map((n: string) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Password form states
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showRepeat, setShowRepeat] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation
    if (!currentPassword.trim()) {
      setErrorMessage("Please enter your current password.");
      return;
    }
    if (!newPassword.trim()) {
      setErrorMessage("Please enter a new password.");
      return;
    }
    if (newPassword !== repeatPassword) {
      setErrorMessage("New password and repeat password do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMessage("New password must be different from your current password.");
      return;
    }

    setSubmitting(true);

    try {
      await keycloak.updateToken(30);
      if (!keycloak.token) throw new Error("Session expired. Please sign in again.");
      const result = await apiRequest<{ changed: boolean; emailSent: boolean }>(
        "/api/v1/internal/student-profile/me/password", keycloak.token, "student",
        { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) },
      );
      setEmailSent(result.emailSent);

      setSuccessModalOpen(true);
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to update password. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StudentPortalShell title="My Profile">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        {profileError && <div role="alert" className="text-red-600">{profileError}</div>}
        {/* Header Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs">
          <div className="w-[671px] inline-flex flex-col justify-start items-start gap-1.5">
            <h1 className="self-stretch justify-start text-gray-600 text-3xl font-medium font-sans">
              My Profile
            </h1>
            <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              View your profile details on this page, and you can also change your password
              here.
            </p>
          </div>
        </div>

        {/* Two Column Layout matching Figma */}
        <div className="self-stretch flex flex-col lg:flex-row justify-start items-start gap-6">
          {/* Left Column: Profile Details Box + InfoBox UNDER it */}
          <div className="flex-1 w-full flex flex-col gap-6">
            {/* Profile Details Box (white card) */}
            <div className="p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs w-full">
              {/* Card Header */}
              <div className="self-stretch inline-flex justify-start items-center gap-3">
                <LordIcon
                  src="profile"
                  size={20}
                  colors="primary:#de1641,secondary:#de1641"
                />
                <span className="flex-1 justify-start text-rose-600 text-base font-medium font-sans">
                  Profile Details
                </span>
              </div>

              {/* Dashed Separator */}
              <div className="flex w-full items-center">
                <svg
                  className="h-[1px] w-full overflow-visible"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="100%"
                    y2="0"
                    stroke="rgba(9, 9, 11, 0.2)"
                    strokeWidth="1"
                    strokeDasharray="10 5"
                  />
                </svg>
              </div>

              {/* Profile Card Container */}
              <div className="self-stretch p-4 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-center items-start gap-4">
                {/* User Avatar + Name + Email + Status */}
                <div className="self-stretch inline-flex justify-start items-center gap-3">
                  <div className="size-12 rounded-full bg-radial-[at_50%_0%] from-red-400 to-orange-600 flex justify-center items-center text-white text-base font-semibold font-sans shrink-0 shadow-xs">
                    {initials || "—"}
                  </div>
                  <div className="flex-1 inline-flex flex-col justify-center items-start gap-0.5 min-w-0">
                    <div className="self-stretch justify-start text-gray-700 text-2xl font-medium truncate font-sans">
                      {userName}
                    </div>
                    <div className="self-stretch justify-start text-zinc-950/60 text-sm font-normal truncate font-sans">
                      {userEmail}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <Badge variant={profile?.active ? "success" : "neutral"} showDot>
                      {profile ? (profile.active ? "Active" : "Inactive") : "—"}
                    </Badge>
                  </div>
                </div>

                {/* Dashed Separator */}
                <div className="flex w-full items-center">
                  <svg
                    className="h-[1px] w-full overflow-visible"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="100%"
                      y2="0"
                      stroke="rgba(9, 9, 11, 0.2)"
                      strokeWidth="1"
                      strokeDasharray="10 5"
                    />
                  </svg>
                </div>

                {/* Details Fields */}
                <div className="self-stretch flex flex-col gap-3">
                  {/* Account Field */}
                  <div className="self-stretch inline-flex justify-start items-center gap-4">
                    <div className="w-28 flex justify-start items-center gap-2 text-zinc-950/60 shrink-0">
                      <LordIcon
                        src="building"
                        size={18}
                        colors="primary:#6b7280,secondary:#6b7280"
                      />
                      <span className="text-sm font-normal font-sans">Account</span>
                    </div>
                    <div className="flex-1 justify-start text-gray-700 text-sm font-medium font-sans">
                      {profile?.accountName ?? "—"}
                    </div>
                  </div>

                  {/* Role Field with puzzle-piece icon as requested */}
                  <div className="self-stretch inline-flex justify-start items-center gap-4">
                    <div className="w-28 flex justify-start items-center gap-2 text-zinc-950/60 shrink-0">
                      <LordIcon
                        src="puzzle-piece"
                        size={18}
                        colors="primary:#6b7280,secondary:#6b7280"
                      />
                      <span className="text-sm font-normal font-sans">Role</span>
                    </div>
                    <div className="flex-1 justify-start text-gray-700 text-sm font-medium font-sans">
                      {profile?.companyRole ?? "—"}
                    </div>
                  </div>

                  {/* Last Login Field */}
                  <div className="self-stretch inline-flex justify-start items-center gap-4">
                    <div className="w-28 flex justify-start items-center gap-2 text-zinc-950/60 shrink-0">
                      <LordIcon
                        src="clock"
                        size={18}
                        colors="primary:#6b7280,secondary:#6b7280"
                      />
                      <span className="text-sm font-normal font-sans">Last Login</span>
                    </div>
                    <div className="flex-1 justify-start text-sm font-sans">
                      <span className="text-gray-700 font-medium">{profile?.lastLoginAt
                        ? `${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", dateStyle: "long", timeStyle: "short" }).format(new Date(profile.lastLoginAt))} WIB`
                        : "—"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Manage Profile InfoBox placed UNDER the Profile Detail box as requested */}
            <InfoBox
              title="Manage Profile"
              variant="solid"
              icon="info"
              className="self-stretch"
            >
              Only an Admin can make profile changes in the database. Students can only
              change their passwords for the account portal.
            </InfoBox>
          </div>

          {/* Right Column: Change Password (flex-1) */}
          {profile?.canChangePassword && <form
            onSubmit={handleSubmitPassword}
            className="flex-1 w-full p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs"
          >
            {/* Card Header with 'pen' icon as requested */}
            <div className="self-stretch inline-flex justify-start items-center gap-3">
              <LordIcon
                src="pen"
                size={20}
                colors="primary:#de1641,secondary:#de1641"
              />
              <span className="flex-1 justify-start text-rose-600 text-base font-medium font-sans">
                Change Password
              </span>
            </div>

            {/* Dashed Separator */}
            <div className="flex w-full items-center">
              <svg
                className="h-[1px] w-full overflow-visible"
                xmlns="http://www.w3.org/2000/svg"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="100%"
                  y2="0"
                  stroke="rgba(9, 9, 11, 0.2)"
                  strokeWidth="1"
                  strokeDasharray="10 5"
                />
              </svg>
            </div>

            {/* Error Message if any */}
            {errorMessage && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-600 flex items-center gap-2 font-sans w-full">
                <LordIcon
                  src="cross-circle"
                  size={16}
                  colors="primary:#dc2626,secondary:#dc2626"
                />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Password Inputs */}
            <div className="self-stretch flex flex-col gap-4">
              <Input
                label="Current Password *"
                type={showCurrent ? "text" : "password"}
                placeholder="Your current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                rightIcon={showCurrent ? "eye" : "eye"}
                onRightIconClick={() => setShowCurrent(!showCurrent)}
                rightIconActionLabel="Toggle password visibility"
                containerClassName="w-full"
                required
              />

              <Input
                label="New Password *"
                type={showNew ? "text" : "password"}
                placeholder="Your new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                rightIcon={showNew ? "eye" : "eye"}
                onRightIconClick={() => setShowNew(!showNew)}
                rightIconActionLabel="Toggle password visibility"
                containerClassName="w-full"
                required
              />

              <Input
                label="Repeat New Password *"
                type={showRepeat ? "text" : "password"}
                placeholder="New Password"
                value={repeatPassword}
                onChange={(e) => setRepeatPassword(e.target.value)}
                rightIcon={showRepeat ? "eye" : "eye"}
                onRightIconClick={() => setShowRepeat(!showRepeat)}
                rightIconActionLabel="Toggle password visibility"
                containerClassName="w-full"
                required
              />
            </div>

            {/* Notice InfoBox using InfoBox component */}
            <InfoBox
              title="Changing Password"
              variant="solid"
              icon="info"
              className="self-stretch"
            >
              A notification will be sent to your email after your password changes.
            </InfoBox>

            {/* Save Button */}
            <div className="self-stretch flex justify-end pt-2">
              <Button
                type="submit"
                variant="primary"
                leftIcon="save"
                disabled={submitting}
                className="cursor-pointer font-sans"
              >
                {submitting ? "Saving..." : "Save New Password"}
              </Button>
            </div>
          </form>}
          {profile && !profile.canChangePassword && <InfoBox title="Password managed externally" variant="solid" icon="info">Password changes are available only for Keycloak password accounts.</InfoBox>}
        </div>
      </div>

      {/* Password Changed Confirmation Modal */}
      <Modal
        open={successModalOpen}
        onClose={() => setSuccessModalOpen(false)}
        className="max-w-md w-full p-6 bg-white rounded-3xl border border-rose-50 shadow-2xl flex flex-col items-center text-center gap-4 font-sans"
      >
        <div className="size-16 rounded-full bg-green-500/20 flex items-center justify-center text-green-600">
          <LordIcon
            src="flat-check-circle"
            size={40}
            colors="primary:#16a34a,secondary:#16a34a"
          />
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="text-xl font-bold text-gray-800 font-sans">
            Password Changed Successfully
          </h3>
          <p className="text-xs text-zinc-500 font-sans">
            Your portal account password has been updated. {emailSent
              ? `A confirmation has been sent to your registered email address (${userEmail}).`
              : "The confirmation email could not be sent. Please contact support if you did not make this change."}
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => setSuccessModalOpen(false)}
          className="w-full cursor-pointer font-sans mt-2"
        >
          OK, Got It
        </Button>
      </Modal>
    </StudentPortalShell>
  );
}
