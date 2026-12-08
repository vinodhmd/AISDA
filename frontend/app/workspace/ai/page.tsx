"use client";

import { AIAssistant } from "@/components/ai/AIAssistant";
import { PortalShell } from "@/components/shell/PortalShell";

export default function WorkspaceAIAssistantPage() {
  return (
    <PortalShell portal="workspace" section="ai">
      {() => <AIAssistant />}
    </PortalShell>
  );
}
