"use client";

import { AIConfiguration } from "@/components/ai/AIConfiguration";
import { PortalShell } from "@/components/shell/PortalShell";

export default function AdminAIConfigurationPage() {
  return (
    <PortalShell portal="admin" section="ai-configuration">
      {() => <AIConfiguration aiServiceHref="/admin/ai" />}
    </PortalShell>
  );
}
