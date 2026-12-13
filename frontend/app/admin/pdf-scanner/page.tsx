"use client";

import { PDFScanner } from "@/components/pdf/PDFScanner";
import { PortalShell } from "@/components/shell/PortalShell";

export default function AdminPDFScannerPage() {
  return (
    <PortalShell portal="admin" section="pdf-scanner">
      {() => <PDFScanner />}
    </PortalShell>
  );
}
