"use client";

import { ProfileSettings } from "@/components/profile/ProfileSettings";
import { PortalShell } from "@/components/shell/PortalShell";

export default function AdminProfilePage() {
  return (
    <PortalShell portal="admin" section="profile">
      {(_me, reloadMe) => <ProfileSettings onProfileChange={reloadMe} />}
    </PortalShell>
  );
}
