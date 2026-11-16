"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PortalShell, type PortalNavigation, type PortalNavigationSection } from "@mis/ui/portal-shell";
import { LordIcon, type LordIconName } from "@mis/ui/lord-icon";
import { ROLES } from "@mis/shared-types";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";

function renderNavLordIcon(name: LordIconName) {
  return ({ active }: { active: boolean }) => (
    <LordIcon
      src={name}
      size={20}
      trigger="hover"
      target="a,button"
      colors={active ? "primary:#ffffff,secondary:#ffffff" : "primary:#4b5563,secondary:#9ca3af"}
      className={
        active
          ? ""
          : "transition-colors duration-150 group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"
      }
    />
  );
}

const studentSections: PortalNavigationSection[] = [
  {
    title: "Student Portal",
    items: [
      {
        key: "attendance",
        label: "Attendance",
        icon: renderNavLordIcon("calendar-check"),
        href: "/attendance",
      },
      {
        key: "evaluation-form",
        label: "Evaluation Form",
        icon: renderNavLordIcon("file-check"),
        href: "/evaluation-form",
      },
      {
        key: "course-history",
        label: "Course History",
        icon: renderNavLordIcon("book"),
        href: "/course-history",
      },
      {
        key: "e-courseware",
        label: "e-Courseware",
        icon: renderNavLordIcon("student-cap"),
        href: "/e-courseware",
      },
      {
        key: "remote-lab",
        label: "Remote Lab",
        icon: renderNavLordIcon("desktop-alt"),
        href: "/remote-lab",
      },
      {
        key: "my-profile",
        label: "My Profile",
        icon: renderNavLordIcon("avatar-circle"),
        href: "/my-profile",
      },
    ],
  },
  {
    title: "Other",
    items: [
      {
        key: "pre-post-test",
        label: "Pre / Post Test",
        icon: renderNavLordIcon("pen-nib"),
        href: "/pre-post-test",
      },
      {
        key: "learning-path",
        label: "Learning Path",
        icon: renderNavLordIcon("compass"),
        href: "/learning-path",
      },
    ],
  },
];

const picSections: PortalNavigationSection[] = [
  {
    title: "PIC PORTAL",
    items: [
      {
        key: "training-account",
        label: "Training Account",
        icon: renderNavLordIcon("avatars-group"),
        href: "/training-account",
      },
      {
        key: "skill-matrix",
        label: "Skill Matrix",
        icon: renderNavLordIcon("figures"),
        href: "/skill-matrix",
      },
      {
        key: "training-report",
        label: "Training Report",
        icon: renderNavLordIcon("file-text"),
        href: "/training-report",
      },
      {
        key: "my-profile",
        label: "My Profile",
        icon: renderNavLordIcon("avatar-circle"),
        href: "/my-profile",
      },
    ],
  },
  {
    title: "OTHER",
    items: [
      {
        key: "class-request",
        label: "Class Request",
        icon: renderNavLordIcon("file-check"),
        href: "/class-request",
      },
    ],
  },
];

export function StudentPortalShell({ children, title = "Dashboard" }: { children: ReactNode; title?: string }) {
  const { keycloak, availableRoles, activeRole, setActiveRole } = useStudentPortalAuth();
  const router = useRouter();
  const rawUserName = keycloak.tokenParsed?.name || keycloak.tokenParsed?.preferred_username || keycloak.tokenParsed?.email;
  const isPic = activeRole === ROLES.PIC;
  const userName = rawUserName || (isPic ? "Yudi Prasetya" : "Rizky Ananda");

  const navigation: PortalNavigation = {
    dashboard: {
      key: "dashboard",
      label: isPic ? "PIC Dashboard" : "Student Dashboard",
      icon: renderNavLordIcon(isPic ? "bar-chart" : "home"),
      href: "/dashboard",
    },
    sections: isPic ? picSections : studentSections,
  };

  return (
    <PortalShell
      title={title}
      navigation={navigation}
      userName={userName}
      activeRole={activeRole}
      availableRoles={availableRoles}
      sidebarWidth="w-[280px]"
      onRoleChange={(role) => {
        const selected = availableRoles.find((candidate) => candidate === role);
        if (selected) {
          setActiveRole(selected);
          router.replace("/dashboard");
        }
      }}
      roleLabel={(role) => (role === ROLES.PIC ? "PIC" : role[0].toUpperCase() + role.slice(1))}
      onLogout={() => void keycloak.logout({ redirectUri: `${window.location.origin}/dashboard` })}
    >
      {children}
    </PortalShell>
  );
}
