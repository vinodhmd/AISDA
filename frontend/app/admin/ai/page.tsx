"use client";

import { AIAssistant } from "@/components/ai/AIAssistant";
import { PortalShell } from "@/components/shell/PortalShell";

export default function AdminAIAssistantPage() {
  return (
    <PortalShell portal="admin" section="ai">
      {() => <AIAssistant />}
    </PortalShell>
  );
}
