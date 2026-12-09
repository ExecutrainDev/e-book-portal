"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Menu, X, UserRound, LogOut } from "lucide-react";
import { Button } from "./button";
import { Dropdown } from "./dropdown";
import { IconButton } from "./icon-button";
import { LogoutConfirmationModal } from "./logout-confirmation-modal";

export type PortalNavigationItem = {
  key: string;
  label: string;
  icon: ReactNode | ((context: { active: boolean; collapsed: boolean }) => ReactNode);
  href?: string;
  disabled?: boolean;
};

export type PortalNavigationSection = {
  title?: string;
  items: readonly PortalNavigationItem[];
};

export type PortalNavigation = {
  dashboard?: PortalNavigationItem;
  dashboardSectionTitle?: string;
  dashboardSectionItems?: readonly PortalNavigationItem[];
  sections: readonly PortalNavigationSection[];
};

type PortalShellProps = {
  children: ReactNode;
  title?: string;
  brandSrc?: string;
  navigation: PortalNavigation;
  userName: string;
  activeRole: string | null;
  availableRoles: readonly string[];
  onRoleChange: (role: string) => void;
  onLogout: () => void;
  roleLabel?: (role: string) => string;
  headerActions?: ReactNode;
  sidebarFooter?: ReactNode | ((context: { collapsed: boolean }) => ReactNode);
  sidebarWidth?: string;
  pageTransition?: boolean;
};

function NavigationLink({ item, active, collapsed, onNavigate }: {
  item: PortalNavigationItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const className = [
    "group flex items-center gap-3 rounded-[100px] px-3 py-2.5 text-base font-medium transition-all duration-150",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:ring-offset-2",
    collapsed ? "size-10 justify-center px-0" : "w-full justify-start",
    active
      ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white hover:to-[#F90237]"
      : "text-gray-600 hover:bg-rose-100 hover:text-rose-700",
  ].join(" ");
  const iconNode = typeof item.icon === "function" ? item.icon({ active, collapsed }) : item.icon;
  const content = <>
    <span className={`flex size-5 shrink-0 items-center justify-center leading-none transition-colors duration-150 ${active ? "group-hover:[--lord-icon-primary:#ffffff]" : "group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"}`}>{iconNode}</span>
    {!collapsed && <span className="truncate font-sans leading-none">{item.label}</span>}
  </>;

  if (!item.href || item.disabled) {
    return <button type="button" disabled title={collapsed ? `${item.label} - Coming soon` : undefined} aria-label={item.disabled ? `${item.label}, coming soon` : item.label} className={`${className} cursor-not-allowed`}>{content}</button>;
  }

  return <Link href={item.href} title={collapsed ? item.label : undefined} onClick={onNavigate} className={className}>{content}</Link>;
}

function PortalSidebar({ navigation, activePath, userName, activeRole, collapsed, onNavigate, sidebarFooter }: {
  navigation: PortalNavigation;
  activePath: string;
  userName: string;
  activeRole: string | null;
  collapsed: boolean;
  onNavigate?: () => void;
  sidebarFooter?: ReactNode | ((context: { collapsed: boolean }) => ReactNode);
}) {
  const renderSection = (title: string | undefined, items: readonly PortalNavigationItem[]) => (
    <section key={title ?? "dashboard"} className={collapsed ? "w-10" : "w-full"}>
      {title && <p className={collapsed ? "mb-3 text-center text-xs font-medium text-slate-900/40" : "mb-2 text-xs font-medium uppercase text-slate-900/40"}>{collapsed ? "---" : title}</p>}
      <div className={collapsed ? "flex flex-col items-center gap-2" : "flex flex-col gap-2"}>
        {items.map((item) => <NavigationLink key={item.key} item={item} active={Boolean(item.href && (item.href === "/dashboard" ? activePath === item.href : activePath.startsWith(item.href)))} collapsed={collapsed} onNavigate={onNavigate} />)}
      </div>
    </section>
  );

  const dashboardInSection = navigation.dashboardSectionTitle !== undefined;
  const topItems = [
    ...(!dashboardInSection && navigation.dashboard ? [navigation.dashboard] : []),
    ...(dashboardInSection && navigation.dashboard ? [navigation.dashboard, ...(navigation.dashboardSectionItems ?? [])] : []),
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden p-5">
      <div
        className={`flex-1 overflow-y-auto overscroll-contain pr-1 -mr-1 [scrollbar-width:thin] [scrollbar-color:#e5e7eb_transparent] ${
          collapsed ? "flex flex-col items-center gap-6" : "flex flex-col gap-6"
        }`}
      >
        {topItems.length > 0 && renderSection(dashboardInSection ? navigation.dashboardSectionTitle : undefined, topItems)}
        {navigation.sections.map((section, index) => renderSection(section.title ?? `section-${index}`, section.items))}
      </div>
      {sidebarFooter && (
        <div className="mt-auto pt-4 shrink-0 w-full border-t border-rose-50/50">
          {typeof sidebarFooter === "function" ? sidebarFooter({ collapsed }) : sidebarFooter}
        </div>
      )}
    </div>
  );
}

export function PortalShell({
  children,
  title = "Dashboard",
  brandSrc = "/brand/ExecuTrain_logo.png",
  navigation,
  userName,
  activeRole,
  availableRoles,
  onRoleChange,
  onLogout,
  roleLabel = (role) => role[0]?.toUpperCase() + role.slice(1),
  headerActions,
  sidebarFooter,
  sidebarWidth = "w-[260px]",
  pageTransition = false,
}: PortalShellProps) {
  const pathname = usePathname();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const closeMobileSidebar = () => setMobileSidebarOpen(false);

  return <div className="min-h-screen bg-[#f7f7f8] font-sans">
    <header className="sticky top-0 z-40 flex min-h-[68px] items-center justify-between border-b border-rose-50 bg-white px-4 py-3 md:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <div className="md:hidden"><IconButton label="Open menu" icon={<Menu size={20} strokeWidth={1.7} />} onClick={() => setMobileSidebarOpen(true)} /></div>
        <Image src={brandSrc} alt="ExecuTrain" width={553} height={140} priority className="h-10 w-40 shrink-0 object-contain" />
        <div className="hidden h-6 w-px bg-zinc-950/20 md:block" />
        <div className="hidden min-w-0 items-center gap-2 md:flex">
          <IconButton label={sidebarCollapsed ? "Open sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Open sidebar" : "Collapse sidebar"} variant="ghost-red" icon={sidebarCollapsed ? "chevron-right-circle" : "chevron-left-circle"} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)} />
          <span className="truncate text-sm font-normal text-zinc-950/60">&ldquo;{title}&rdquo;</span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {headerActions}
        {availableRoles.length > 0 && activeRole && (
          <Dropdown
            label={<span className="hidden whitespace-nowrap text-sm font-medium text-gray-600 sm:inline">Role (For Development)</span>}
            value={activeRole}
            onChange={(val) => onRoleChange(val)}
            options={availableRoles.map((role) => ({
              label: roleLabel(role),
              value: role,
            }))}
            containerClassName="flex items-center gap-2 space-y-0"
          />
        )}
        <div className="flex items-center gap-3">
          <div className="hidden min-w-0 text-right sm:block">
            <p className="truncate text-sm font-medium text-[#169BDE]">{userName}</p>
            <p className="truncate text-xs text-zinc-950/60">{activeRole ? roleLabel(activeRole) : "-"}</p>
          </div>
          <div
            aria-label="User profile"
            className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-cyan-300 to-sky-500 rounded-[100px] inline-flex justify-center items-center gap-3 shrink-0 select-none shadow-xs"
          >
            <UserRound size={20} strokeWidth={1.8} aria-hidden="true" />
          </div>
        </div>
        <Button variant="destructive" size="default" leftIcon={<LogOut size={18} strokeWidth={1.8} aria-hidden="true" />} onClick={() => setLogoutOpen(true)}>Logout</Button>
      </div>
    </header>

    <div className="flex min-h-[calc(100vh-var(--navbar-height))] gap-4 p-3">
      <aside
        className={[
          "sticky top-[calc(var(--navbar-height,68px)+0.75rem)] h-[calc(100vh-var(--navbar-height,68px)-1.5rem)] self-start hidden shrink-0 rounded-3xl border border-rose-50 bg-white transition-[width] duration-200 md:block",
          sidebarCollapsed ? "w-20" : sidebarWidth,
        ].join(" ")}
      >
        <PortalSidebar
          navigation={navigation}
          activePath={pathname}
          userName={userName}
          activeRole={activeRole}
          collapsed={sidebarCollapsed}
          sidebarFooter={sidebarFooter}
        />
      </aside>
      {mobileSidebarOpen && <button type="button" aria-label="Close sidebar" className="fixed inset-0 z-40 bg-black/30 md:hidden" onClick={closeMobileSidebar} />}
      <aside className={["fixed bottom-3 left-3 top-3 z-50 rounded-3xl border border-rose-50 bg-white shadow-xl transition-transform duration-300 md:hidden", sidebarWidth, mobileSidebarOpen ? "translate-x-0" : "-translate-x-[120%]"].join(" ")}>
        <div className="absolute right-3 top-3 z-10"><IconButton label="Close menu" icon={<X size={19} />} onClick={closeMobileSidebar} /></div>
        <PortalSidebar navigation={navigation} activePath={pathname} userName={userName} activeRole={activeRole} collapsed={false} onNavigate={closeMobileSidebar} sidebarFooter={sidebarFooter} />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col px-4 pt-0 pb-5 md:px-5 lg:px-6">
        <div key={pageTransition ? pathname : undefined} className={pageTransition ? "portal-route-enter min-h-0 flex-1" : "min-h-0 flex-1"}>
          {children}
        </div>
      </main>
    </div>
    <LogoutConfirmationModal open={logoutOpen} onClose={() => setLogoutOpen(false)} onConfirm={onLogout} />
  </div>;
}
