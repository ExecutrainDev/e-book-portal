import { ROLES, type BusinessRole } from "@mis/shared-types";
import { MIS_PORTAL_ROLES, type MisPortalRole } from "@/config/portal-roles";

export type NavigationIcon =
  | "dashboard"
  | "file"
  | "clipboard"
  | "business"
  | "account"
  | "people"
  | "student"
  | "course"
  | "category"
  | "room"
  | "calendar"
  | "certificate"
  | "notification"
  | "credentials"
  | "audit"
  | "complete"
  | "monitor"
  | "profile"
  | "remote"
  | "path"
  | "report"
  | "matrix";

export type NavigationItem = {
  key: string;
  label: string;
  icon: NavigationIcon;
  /** Absent for a planned feature whose page is not implemented yet. */
  href?: string;
  disabled?: boolean;
};

export type NavigationPlacement =
  | { kind: "dashboard"; sectionTitle?: string }
  | { kind: "dashboard-item" }
  | { kind: "section"; title: string };

/**
 * Static RBAC feature registry: each feature declares the business roles that
 * can see/use it, its implemented route (if any), and its sidebar placement.
 * This is not a runtime permission system; menu and frontend route UX are
 * derived from the same role-to-feature source.
 */
export type FeatureAccessEntry = {
  key: string;
  label: string;
  labelByRole?: Partial<Record<BusinessRole, string>>;
  icon: NavigationIcon;
  roles: readonly BusinessRole[];
  route?: string;
  placementByRole?: Partial<Record<BusinessRole, NavigationPlacement>>;
};

export type RoleNavigation = {
  dashboard: NavigationItem;
  dashboardSectionTitle?: string;
  dashboardSectionItems?: readonly NavigationItem[];
  sections: readonly { title: string; items: readonly NavigationItem[] }[];
  routes: readonly string[];
};

const comingSoon = (
  key: string,
  label: string,
  icon: NavigationIcon,
  roles: readonly BusinessRole[],
  section: string,
  route?: string,
): FeatureAccessEntry => {
  const rolePrefix = roles[0]?.toLowerCase() ?? "feature";
  return {
    key,
    label,
    icon,
    roles,
    route: route ?? `/${rolePrefix}/${key}`,
    placementByRole: Object.fromEntries(roles.map((role) => [role, { kind: "section", title: section }])) as Partial<
      Record<BusinessRole, NavigationPlacement>
    >,
  };
};

const feature = (
  key: string,
  label: string,
  icon: NavigationIcon,
  roles: readonly BusinessRole[],
  placementByRole: Partial<Record<BusinessRole, NavigationPlacement>>,
  route?: string,
): FeatureAccessEntry => {
  const rolePrefix = roles[0]?.toLowerCase() ?? "feature";
  return { key, label, icon, roles, route: route ?? `/${rolePrefix}/${key}`, placementByRole };
};

/**
 * Role-to-feature access matrix.
 */
export const FEATURE_ACCESS_MATRIX: readonly FeatureAccessEntry[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    labelByRole: {
      [ROLES.TRAINER]: "Trainer Dashboard",
    },
    icon: "dashboard",
    roles: MIS_PORTAL_ROLES,
    route: "/dashboard",
    placementByRole: Object.fromEntries(
      MIS_PORTAL_ROLES.map((role) => [
        role,
        { kind: "dashboard", ...(role === ROLES.FINANCE ? { sectionTitle: "Monitoring" } : {}) },
      ]),
    ) as Partial<Record<BusinessRole, NavigationPlacement>>,
  },
  // Sales
  { key: "quotation", label: "Quotation", icon: "file", roles: [ROLES.SALES], route: "/sales/quotation", placementByRole: { [ROLES.SALES]: { kind: "section", title: "Main Feature" } } },
  { key: "request-form", label: "Request Form", icon: "clipboard", roles: [ROLES.SALES], route: "/sales/request-form", placementByRole: { [ROLES.SALES]: { kind: "section", title: "Main Feature" } } },
  { key: "registration-form", label: "Registration Form", icon: "clipboard", roles: [ROLES.SALES], route: "/sales/registration-form", placementByRole: { [ROLES.SALES]: { kind: "section", title: "Main Feature" } } },
  { key: "invoice-list", label: "Invoice List", icon: "file", roles: [ROLES.SALES], route: "/sales/invoice-list", placementByRole: { [ROLES.SALES]: { kind: "section", title: "Main Feature" } } },
  {
    key: "industry",
    label: "Industry",
    icon: "business",
    roles: [ROLES.SALES],
    route: "/sales/industry",
    placementByRole: { [ROLES.SALES]: { kind: "section", title: "Manage" } },
  },
  {
    key: "account",
    label: "Account",
    icon: "account",
    roles: [ROLES.SALES],
    route: "/sales/accounts",
    placementByRole: { [ROLES.SALES]: { kind: "section", title: "Manage" } },
  },
  {
    key: "person-in-charge",
    label: "Person In Charge",
    icon: "people",
    roles: [ROLES.SALES],
    route: "/sales/person-in-charge",
    placementByRole: { [ROLES.SALES]: { kind: "section", title: "Manage" } },
  },

  // Admin 
  { key: "student", label: "Student", icon: "student", roles: [ROLES.ADMIN], route: "/admin/students", placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Master Data" } } },
  { key: "personal-account-links", label: "Personal Student", icon: "people", roles: [ROLES.ADMIN], route: "/admin/personal-account-links", placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Master Data" } } },
  { key: "course", label: "Course", icon: "course", roles: [ROLES.ADMIN], route: "/admin/courses", placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Master Data" } } },
  { key: "course-category", label: "Course Category", icon: "category", roles: [ROLES.ADMIN], route: "/admin/course-categories", placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Master Data" } } },
  { key: "trainer", label: "Trainer", icon: "people", roles: [ROLES.ADMIN], route: "/admin/trainers", placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Master Data" } } },
  { key: "training-room", label: "Training Room", icon: "room", roles: [ROLES.ADMIN], route: "/admin/training-rooms", placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Master Data" } } },
  feature("booking-room", "Booking Room", "calendar", [ROLES.ADMIN], { [ROLES.ADMIN]: { kind: "section", title: "Master Data" } }, "/admin/booking-room"),
  { key: "list-training", label: "List Training", icon: "course", roles: [ROLES.ADMIN], route: "/admin/trainings", placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Training" } } },
  feature("training-calendar", "Training Calendar", "calendar", [ROLES.ADMIN], { [ROLES.ADMIN]: { kind: "section", title: "Training" } }, "/admin/training-calendar"),
  {
    key: "generate-certificate",
    label: "Certification",
    icon: "certificate",
    roles: [ROLES.ADMIN],
    route: "/admin/generate-certificate",
    placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Document & System" } },
  },
  {
    key: "manage-notifications",
    label: "Manage Notifications",
    icon: "notification",
    roles: [ROLES.ADMIN],
    route: "/admin/manage-notifications",
    placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Document & System" } },
  },
  {
    key: "account-credentials",
    label: "Account & Credentials",
    icon: "credentials",
    roles: [ROLES.ADMIN],
    route: "/admin/account-credentials",
    placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Document & System" } },
  },
  {
    key: "audit-trail",
    label: "Audit Trail",
    icon: "audit",
    roles: [ROLES.ADMIN],
    route: "/admin/audit-trail",
    placementByRole: { [ROLES.ADMIN]: { kind: "section", title: "Document & System" } },
  },
  {
    key: "request-forms",
    label: "Request Form Review",
    icon: "clipboard",
    roles: [ROLES.ADMIN],
    route: "/admin/request-forms",
  },

  // Finance
  feature("due-date", "Due Date", "calendar", [ROLES.FINANCE], {
    [ROLES.FINANCE]: { kind: "dashboard-item" },
  }, "/finance/due-date"),
  feature("invoice-list", "Invoice List", "file", [ROLES.FINANCE], {
    [ROLES.FINANCE]: { kind: "section", title: "Invoice" },
  }, "/finance/invoice-list"),
  comingSoon("private-invoice", "Private Invoice", "file", [ROLES.FINANCE], "Invoice"),
  comingSoon("public-invoice", "Public Invoice", "file", [ROLES.FINANCE], "Invoice"),

  // Trainer
  feature("my-class-list", "My Class List", "course", [ROLES.TRAINER], {
    [ROLES.TRAINER]: { kind: "section", title: "My Class" },
  }, "/trainer/my-class-list"),
  feature("finished-class", "Finished Class", "complete", [ROLES.TRAINER], {
    [ROLES.TRAINER]: { kind: "section", title: "My Class" },
  }, "/trainer/finished-class"),
  feature("monitor-class", "Monitor Class", "monitor", [ROLES.TRAINER], {
    [ROLES.TRAINER]: { kind: "section", title: "My Class" },
  }, "/trainer/monitor-class"),
  feature("trainer-calendar", "Trainer Calendar", "calendar", [ROLES.TRAINER], {
    [ROLES.TRAINER]: { kind: "section", title: "My Class" },
  }, "/trainer/calendar"),

];

function toNavigationItem(entry: FeatureAccessEntry, role: BusinessRole): NavigationItem {
  return {
    key: entry.key,
    label: entry.labelByRole?.[role] ?? entry.label,
    icon: entry.icon,
    ...(entry.route ? { href: entry.route } : {}),
  };
}

function buildRoleNavigation(role: MisPortalRole): RoleNavigation {
  const entries = FEATURE_ACCESS_MATRIX.filter((entry) => entry.roles.includes(role));
  const dashboardEntry = entries.find((entry) => entry.key === "dashboard");
  const dashboardPlacement = dashboardEntry?.placementByRole?.[role];
  const dashboard = dashboardEntry ? toNavigationItem(dashboardEntry, role) : {
    key: "dashboard",
    label: "Dashboard",
    icon: "dashboard" as const,
    disabled: true,
  };

  const sections: { title: string; items: NavigationItem[] }[] = [];
  const dashboardSectionItems: NavigationItem[] = [];
  for (const entry of entries) {
    if (entry.key === "dashboard" || !entry.placementByRole?.[role]) continue;
    const placement = entry.placementByRole[role]!;
    const item = toNavigationItem(entry, role);

    if (placement.kind === "dashboard-item") {
      dashboardSectionItems.push(item);
      continue;
    }
    if (placement.kind !== "section") continue;

    let section = sections.find((candidate) => candidate.title === placement.title);
    if (!section) {
      section = { title: placement.title, items: [] };
      sections.push(section);
    }
    section.items.push(item);
  }

  return {
    dashboard,
    ...(dashboardPlacement?.kind === "dashboard" && dashboardPlacement.sectionTitle
      ? { dashboardSectionTitle: dashboardPlacement.sectionTitle }
      : {}),
    ...(dashboardSectionItems.length > 0 ? { dashboardSectionItems } : {}),
    sections,
    routes: entries.flatMap((entry) => (entry.route ? [entry.route] : [])),
  };
}

/** Generated navigation and route registry, derived from FEATURE_ACCESS_MATRIX. */
export const navigationByRole: Record<MisPortalRole, RoleNavigation> = Object.fromEntries(
  MIS_PORTAL_ROLES.map((role) => [role, buildRoleNavigation(role)]),
) as Record<MisPortalRole, RoleNavigation>;
