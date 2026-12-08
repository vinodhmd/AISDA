"use client";

import { PortalDashboard } from "@/components/shell/PortalDashboard";
import { PortalShell } from "@/components/shell/PortalShell";

export default function ViewerDashboardPage() {
  return (
    <PortalShell portal="view">
      {(me) => (
        <PortalDashboard
          me={me}
          heading="Viewer Dashboard"
          description="Read-only insight into authorized projects, test results and traceability."
        />
      )}
    </PortalShell>
  );
}
