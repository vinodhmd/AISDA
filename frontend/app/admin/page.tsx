"use client";

import { PortalDashboard } from "@/components/shell/PortalDashboard";
import { PortalShell } from "@/components/shell/PortalShell";

export default function AdminDashboardPage() {
  return (
    <PortalShell portal="admin">
      {(me) => (
        <PortalDashboard
          me={me}
          heading="Admin Dashboard"
          description="Platform administration: users, roles, projects, integrations, AI policy and audit."
        />
      )}
    </PortalShell>
  );
}
