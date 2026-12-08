"use client";

import { ProfileSettings } from "@/components/profile/ProfileSettings";
import { PortalShell } from "@/components/shell/PortalShell";

export default function WorkspaceProfilePage() {
  return (
    <PortalShell portal="workspace" section="profile">
      {(_me, reloadMe) => <ProfileSettings onProfileChange={reloadMe} />}
    </PortalShell>
  );
}
