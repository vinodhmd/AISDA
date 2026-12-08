"use client";

import { ProfileSettings } from "@/components/profile/ProfileSettings";
import { PortalShell } from "@/components/shell/PortalShell";

export default function ViewerProfilePage() {
  return (
    <PortalShell portal="view" section="profile">
      {(_me, reloadMe) => <ProfileSettings onProfileChange={reloadMe} />}
    </PortalShell>
  );
}
