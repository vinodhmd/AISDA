"use client";

import { PDFScanner } from "@/components/pdf/PDFScanner";
import { PortalShell } from "@/components/shell/PortalShell";

export default function ViewerPDFScannerPage() {
  return (
    <PortalShell portal="view" section="pdf-scanner">
      {() => <PDFScanner />}
    </PortalShell>
  );
}
