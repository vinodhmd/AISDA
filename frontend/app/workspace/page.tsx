"use client";

import { PortalDashboard } from "@/components/shell/PortalDashboard";
import { PortalShell } from "@/components/shell/PortalShell";

export default function WorkspaceDashboardPage() {
  return (
    <PortalShell portal="workspace">
      {(me) => (
        <PortalDashboard
          me={me}
          heading="My Dashboard"
          description="Your assigned work across requirements, development, automation and defects."
        />
      )}
    </PortalShell>
  );
}
