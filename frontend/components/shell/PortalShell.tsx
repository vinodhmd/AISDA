"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { getMe, logout } from "@/lib/auth/session";
import type { Me, Portal } from "@/types/auth";

const PORTAL_TITLES: Record<Portal, string> = {
  admin: "Admin Portal",
  workspace: "Standard User Workspace",
  view: "Viewer Portal",
};

const PORTAL_NAV: Record<Portal, string[]> = {
  admin: [
    "Dashboard",
    "Organizations/Workspaces",
    "Users",
    "Roles & Permissions",
    "Projects",
    "Integrations",
    "Repository Mapping",
    "AI Service",
    "AI Configuration",
    "PDF Scanner",
    "Environments",
    "Runner Configuration",
    "Audit Logs",
    "System Settings",
  ],
  workspace: [
    "My Dashboard",
    "Projects",
    "Requirements",
    "Change Requests",
    "Development Tasks",
    "Code Workspace",
    "AI Service",
    "PDF Scanner",
    "Test Strategy",
    "Test Scenarios/Cases",
    "Automation Scripts",
    "Test Runs",
    "Defects",
    "Reports",
  ],
  view: [
    "Dashboard",
    "Project Overview",
    "Requirements & CRs",
    "Development Progress",
    "Test Coverage",
    "Execution Results",
    "Defects & Traceability",
    "AI Service",
    "PDF Scanner",
    "Reports",
  ],
};

export type PortalSection = "dashboard" | "profile" | "ai" | "ai-configuration" | "pdf-scanner";

const NAV_SECTIONS: Partial<Record<string, PortalSection>> = {
  Dashboard: "dashboard",
  "My Dashboard": "dashboard",
  "AI Service": "ai",
  "AI Configuration": "ai-configuration",
  "PDF Scanner": "pdf-scanner",
};

const VISIBLE_NAV_ITEMS = new Set(["Dashboard", "My Dashboard", "AI Service", "AI Configuration", "PDF Scanner", "System Settings"]);

function sectionHref(portal: Portal, section: PortalSection) {
  return section === "dashboard" ? `/${portal}` : `/${portal}/${section}`;
}

export function PortalShell({
  portal,
  section = "dashboard",
  children,
}: {
  portal: Portal;
  section?: PortalSection;
  children: (me: Me, reloadMe: () => void) => ReactNode;
}) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMe()
      .then((user) => {
        if (user.portal !== portal) {
          router.replace(`/${user.portal}`);
          return;
        }
        setMe(user);
      })
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          router.replace("/login");
          return;
        }
        setError("Unable to reach the AISDA API. Check that the backend is running.");
      });
  }, [portal, router]);

  function reloadMe() {
    getMe()
      .then(setMe)
      .catch(() => undefined);
  }

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  if (error) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-red-800">
          {error}
        </p>
      </main>
    );
  }

  if (!me) {
    return (
      <main className="flex flex-1 items-center justify-center p-8" aria-busy="true">
        <p className="text-slate-500">Loading session…</p>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 md:px-6">
        <div className="flex items-center gap-3">
          <span className="text-lg font-semibold">AISDA</span>
          <span className="text-sm text-slate-500">{PORTAL_TITLES[portal]}</span>
          {portal === "view" && (
            <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">Read-only</span>
          )}
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span>
            {me.first_name || me.username} <span className="text-slate-500">({me.access_level})</span>
          </span>
          <Link
            href={`/${portal}/profile`}
            aria-current={section === "profile" ? "page" : undefined}
            className={
              section === "profile"
                ? "rounded-md bg-blue-50 px-3 py-1 font-medium text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                : "rounded-md border border-slate-300 px-3 py-1 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            }
          >
            Profile
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md border border-slate-300 px-3 py-1 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Sign out
          </button>
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <nav
          aria-label={`${PORTAL_TITLES[portal]} navigation`}
          className="border-b border-slate-200 bg-white p-2 md:w-60 md:shrink-0 md:border-r md:border-b-0 md:p-4"
        >
          <ul className="flex flex-wrap gap-1 text-sm md:block md:space-y-1">
            {PORTAL_NAV[portal].filter((item) => VISIBLE_NAV_ITEMS.has(item)).map((item) => {
              const itemSection = NAV_SECTIONS[item];
              return (
                <li key={item}>
                  {itemSection ? (
                    <Link
                      href={sectionHref(portal, itemSection)}
                      aria-current={section === itemSection ? "page" : undefined}
                      className={
                        section === itemSection
                          ? "block rounded-md bg-blue-50 px-3 py-2 font-medium text-blue-700"
                          : "block rounded-md px-3 py-2 text-slate-700 hover:bg-slate-100"
                      }
                    >
                      {item}
                    </Link>
                  ) : (
                    <span
                      aria-disabled
                      className="flex items-center justify-between rounded-md px-3 py-2 text-slate-400"
                    >
                      {item}
                      <span className="text-[10px] uppercase tracking-wide">Planned</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
        <main className="min-w-0 flex-1 p-4 md:p-8">{children(me, reloadMe)}</main>
      </div>
    </div>
  );
}
