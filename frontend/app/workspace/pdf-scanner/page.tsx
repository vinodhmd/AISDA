"use client";

import { PDFScanner } from "@/components/pdf/PDFScanner";
import { PortalShell } from "@/components/shell/PortalShell";

export default function WorkspacePDFScannerPage() {
  return (
    <PortalShell portal="workspace" section="pdf-scanner">
      {() => <PDFScanner />}
    </PortalShell>
  );
}
