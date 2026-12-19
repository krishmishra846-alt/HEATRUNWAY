"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardList,
  Compass,
  Flame,
  Home,
  LogOut,
  Menu,
  ShieldAlert,
  SlidersHorizontal,
  Thermometer,
  Users,
  X,
} from "lucide-react";
import { clearSession, DEMO_IDENTITIES, getSavedSession, isDemoModeEnabled, saveDemoSession } from "@/lib/auth";
import { DemoIdentity, UserRole } from "@/lib/types";

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
}

const NAV_BY_ROLE: Record<UserRole, { workspaceLabel: string; items: NavItem[] }> = {
  resident: {
    workspaceLabel: "RESIDENT WORKSPACE",
    items: [
      { label: "Overview", href: "/resident", icon: <Home className="h-4 w-4" /> },
      { label: "Report outage", href: "/resident/report", icon: <ShieldAlert className="h-4 w-4" /> },
      { label: "My requests", href: "/resident/requests", icon: <ClipboardList className="h-4 w-4" /> },
      { label: "Warming centres", href: "/resident/centres", icon: <Building2 className="h-4 w-4" /> },
      { label: "How it works", href: "/how-it-works", icon: <Compass className="h-4 w-4" /> },
    ],
  },
  coordinator: {
    workspaceLabel: "COORDINATOR WORKSPACE",
    items: [
      { label: "Operations centre", href: "/coordinator", icon: <Activity className="h-4 w-4" /> },
      { label: "Incidents", href: "/coordinator/incidents", icon: <ShieldAlert className="h-4 w-4" /> },
      { label: "Households", href: "/coordinator/households", icon: <Home className="h-4 w-4" /> },
      { label: "Volunteers", href: "/coordinator/volunteers", icon: <Users className="h-4 w-4" /> },
      { label: "Warming centres", href: "/coordinator/centres", icon: <Building2 className="h-4 w-4" /> },
      { label: "Simulator", href: "/coordinator/simulator", icon: <SlidersHorizontal className="h-4 w-4" /> },
      { label: "Reports", href: "/coordinator/reports", icon: <BarChart3 className="h-4 w-4" /> },
    ],
  },
  volunteer: {
    workspaceLabel: "VOLUNTEER WORKSPACE",
    items: [
      { label: "My tasks", href: "/volunteer", icon: <ClipboardList className="h-4 w-4" /> },
      { label: "Warming centres", href: "/resident/centres", icon: <Building2 className="h-4 w-4" /> },
      { label: "How it works", href: "/how-it-works", icon: <Compass className="h-4 w-4" /> },
    ],
  },
  resource_manager: {
    workspaceLabel: "RESOURCE WORKSPACE",
    items: [
      { label: "Warming centres", href: "/coordinator/centres", icon: <Building2 className="h-4 w-4" /> },
      { label: "Operations centre", href: "/coordinator", icon: <Activity className="h-4 w-4" /> },
      { label: "Simulator", href: "/coordinator/simulator", icon: <SlidersHorizontal className="h-4 w-4" /> },
    ],
  },
};

export function AppShell({
  role,
  children,
}: {
  role: UserRole;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [session, setSession] = useState<DemoIdentity | null>(null);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    queueMicrotask(() => {
      setSession(getSavedSession());
      setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    });
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const navConfig = NAV_BY_ROLE[role];

  const handleQuickSwitch = (token: string) => {
    const found = DEMO_IDENTITIES.find((d) => d.token === token);
    if (!found) return;
    saveDemoSession(found);
    setSession(found);
    const dest =
      found.role === "resident"
        ? "/resident"
        : found.role === "volunteer"
        ? "/volunteer"
        : found.role === "resource_manager"
        ? "/coordinator/centres"
        : "/coordinator";
    router.push(dest);
  };

  const handleSignOut = () => {
    clearSession();
    router.push("/sign-in");
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B1730] text-white">
      <div>
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B1730] font-bold">
              <Flame className="h-4 w-4" />
            </span>
            <span className="text-lg">
              Heat<span className="text-[#F59E0B]">Runway</span>
            </span>
          </Link>
          <button
            type="button"
            className="lg:hidden rounded-lg p-1 text-slate-300 hover:bg-white/10"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-5 pb-2">
          <p className="px-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            {navConfig.workspaceLabel}
          </p>
        </div>

        <nav className="space-y-1 px-3" aria-label="Workspace navigation">
          {navConfig.items.map((item) => {
            const active = pathname === item.href || (item.href !== `/${role}` && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#1A2F54] text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 space-y-3">
        {isDemoModeEnabled() && (
          <div>
            <label htmlFor="demo-role-switch" className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
              Demo Role Switch
            </label>
            <select
              id="demo-role-switch"
              value={session?.token || `demo-${role === "resource_manager" ? "manager" : role}`}
              onChange={(e) => handleQuickSwitch(e.target.value)}
              className="w-full rounded-lg bg-[#132746] border border-white/15 px-2.5 py-1.5 text-xs text-slate-100"
            >
              {DEMO_IDENTITIES.map((ident) => (
                <option key={ident.token} value={ident.token}>
                  {ident.displayName}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            DEMO ENVIRONMENT
          </p>
          <div className="inline-flex items-center rounded-md bg-[#132746] border border-blue-400/30 px-2.5 py-1 text-[11px] font-semibold text-blue-200">
            SYNTHETIC DATA
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out / Switch account</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FB] text-[#18263D]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-[#18263D]">Winter readiness workspace</span>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                <Thermometer className="h-3 w-3" /> Offline mode
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="hidden sm:inline">Demo Town · Synthetic</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF2FF] text-[#2F6FED] font-semibold">
              {session?.initials || "HR"}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
