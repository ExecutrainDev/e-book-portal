"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PortalShell, type PortalNavigation } from "@mis/ui/portal-shell";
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

const studentNavigation: PortalNavigation = {
  dashboard: {
    key: "dashboard",
    label: "Student Dashboard",
    icon: renderNavLordIcon("home"),
    href: "/dashboard",
  },
  sections: [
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
          icon: renderNavLordIcon("clipboard"),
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
    {
      title: "PIC Portal",
      items: [
        {
          key: "training-account",
          label: "Training Account",
          icon: renderNavLordIcon("avatars-group"),
          disabled: true,
        },
        {
          key: "training-report",
          label: "Training Report",
          icon: renderNavLordIcon("report"),
          href: "/training-report",
        },
        {
          key: "skill-matrix",
          label: "Skill Matrix",
          icon: renderNavLordIcon("bar-chart"),
          disabled: true,
        },
      ],
    },
  ],
};

export function StudentPortalShell({ children, title = "Dashboard" }: { children: ReactNode; title?: string }) {
  const { keycloak, availableRoles, activeRole, setActiveRole } = useStudentPortalAuth();
  const router = useRouter();
  const userName = keycloak.tokenParsed?.name || keycloak.tokenParsed?.preferred_username || keycloak.tokenParsed?.email || "-";

  const navigation: PortalNavigation = {
    ...studentNavigation,
    dashboard: studentNavigation.dashboard
      ? {
        ...studentNavigation.dashboard,
        label: activeRole === ROLES.PIC ? "PIC Dashboard" : "Student Dashboard",
      }
      : undefined,
    sections: studentNavigation.sections.filter((section) =>
      section.title === "PIC Portal"
        ? activeRole === ROLES.PIC
        : activeRole === ROLES.STUDENT
    ),
  };

  return <PortalShell
    title={title}
    navigation={navigation}
    userName={userName}
    activeRole={activeRole}
    availableRoles={availableRoles}
    onRoleChange={(role) => {
      const selected = availableRoles.find((candidate) => candidate === role);
      if (selected) {
        setActiveRole(selected);
        router.replace("/dashboard");
      }
    }}
    roleLabel={(role) => role[0].toUpperCase() + role.slice(1)}
    onLogout={() => void keycloak.logout({ redirectUri: `${window.location.origin}/dashboard` })}
  >{children}</PortalShell>;
}
