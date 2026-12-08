"use client";

import { AIAssistant } from "@/components/ai/AIAssistant";
import { PortalShell } from "@/components/shell/PortalShell";

export default function ViewerAIAssistantPage() {
  return (
    <PortalShell portal="view" section="ai">
      {() => <AIAssistant />}
    </PortalShell>
  );
}
