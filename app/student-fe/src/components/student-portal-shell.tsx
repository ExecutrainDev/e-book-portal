"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2, FileCheck2, BookOpen, GraduationCap, Monitor, UserRound,
  PenTool, Compass, UsersRound, Shapes, FileText, BarChart3, Home,
  type LucideIcon,
} from "lucide-react";
import { PortalShell, type PortalNavigation, type PortalNavigationSection } from "@mis/ui/portal-shell";
import { ROLES } from "@mis/shared-types";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { PITCH_E_COURSEWARE_ONLY } from "@/lib/pitch-mode";

function renderNavIcon(Icon: LucideIcon) {
  return <Icon size={20} strokeWidth={1.8} aria-hidden="true" />;
}

const studentSections: PortalNavigationSection[] = [
  {
    title: "Student Portal",
    items: [
      {
        key: "attendance",
        label: "Attendance",
        icon: renderNavIcon(CalendarCheck2),
        href: "/attendance",
      },
      {
        key: "evaluation-form",
        label: "Evaluation Form",
        icon: renderNavIcon(FileCheck2),
        href: "/evaluation-form",
      },
      {
        key: "course-history",
        label: "Course History",
        icon: renderNavIcon(BookOpen),
        href: "/course-history",
      },
      {
        key: "e-courseware",
        label: "e-Courseware",
        icon: renderNavIcon(GraduationCap),
        href: "/e-courseware",
      },
      {
        key: "remote-lab",
        label: "Remote Lab",
        icon: renderNavIcon(Monitor),
        href: "/remote-lab",
      },
      {
        key: "my-profile",
        label: "My Profile",
        icon: renderNavIcon(UserRound),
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
        icon: renderNavIcon(PenTool),
        href: "/pre-post-test",
      },
      {
        key: "learning-path",
        label: "Learning Path",
        icon: renderNavIcon(Compass),
        href: "/learning-path",
      },
    ],
  },
];

// PITCH MODE: e-Courseware only for students (see @/lib/pitch-mode.ts).
const pitchSections: PortalNavigationSection[] = [
  {
    title: "STUDENT PORTAL",
    items: [
      {
        key: "e-courseware",
        label: "e-Courseware",
        icon: renderNavIcon(GraduationCap),
        href: "/e-courseware",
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
        icon: renderNavIcon(UsersRound),
        href: "/training-account",
      },
      {
        key: "skill-matrix",
        label: "Skill Matrix",
        icon: renderNavIcon(Shapes),
        href: "/skill-matrix",
      },
      {
        key: "training-report",
        label: "Training Report",
        icon: renderNavIcon(FileText),
        href: "/training-report",
      },
      {
        key: "my-profile",
        label: "My Profile",
        icon: renderNavIcon(UserRound),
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
        icon: renderNavIcon(FileCheck2),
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
  // PITCH MODE: students only see e-Courseware, no dashboard menu.
  const studentNavigation = PITCH_E_COURSEWARE_ONLY ? pitchSections : studentSections;
  const hideDashboardMenu = PITCH_E_COURSEWARE_ONLY && !isPic;
  const userName = rawUserName || (isPic ? "Yudi Prasetya" : "Rizky Ananda");

  const navigation: PortalNavigation = {
    dashboard: hideDashboardMenu
      ? undefined
      : {
          key: "dashboard",
          label: isPic ? "PIC Dashboard" : "Student Dashboard",
          icon: renderNavIcon(isPic ? BarChart3 : Home),
          href: isPic ? "/pic-dashboard" : "/dashboard",
        },
    sections: isPic ? picSections : studentNavigation,
  };

  return (
    <PortalShell
      title={title}
      navigation={navigation}
      userName={userName}
      activeRole={activeRole}
      availableRoles={availableRoles}
      sidebarWidth="w-[280px]"
      pageTransition
      onRoleChange={(role) => {
        const selected = availableRoles.find((candidate) => candidate === role);
        if (selected) {
          setActiveRole(selected);
          // PITCH MODE: students land on e-Courseware.
          const studentHome = PITCH_E_COURSEWARE_ONLY ? "/e-courseware" : "/dashboard";
          router.replace(role === ROLES.PIC ? "/pic-dashboard" : studentHome);
        }
      }}
      roleLabel={(role) => (role === ROLES.PIC ? "PIC" : role[0].toUpperCase() + role.slice(1))}
      onLogout={() => void keycloak.logout({ redirectUri: `${window.location.origin}${PITCH_E_COURSEWARE_ONLY && !isPic ? "/e-courseware" : "/dashboard"}` })}
    >
      {children}
    </PortalShell>
  );
}
