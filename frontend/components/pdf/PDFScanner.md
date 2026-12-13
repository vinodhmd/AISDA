# PDF Scanner

`PDFScanner` is a browser-based React tool for capturing pages, converting images and Word documents to PDF, previewing PDFs, extracting text with OCR, and adding basic annotations. Its implementation is in [`PDFScanner.tsx`](./PDFScanner.tsx).

## Where to find it

The same component is available in these portal routes:

- Admin: `/admin/pdf-scanner`
- Viewer: `/view/pdf-scanner`
- Workspace: `/workspace/pdf-scanner`

## Workflow diagram

```mermaid
flowchart TD
    A[Open PDF Scanner] --> B{Choose a workflow}
    B --> C[Capture with camera]
    C --> C1[Capture one or more pages]
    C1 --> C2{Next action}
    C2 --> C3[Download captured pages as A4 PDF]
    C2 --> O[Run English OCR]
    B --> D[Upload an existing PDF]
    D --> P[Preview and navigate pages]
    B --> E[Select images and or DOCX files]
    E --> F[Rename, reorder, remove, and crop images]
    F --> G[Choose page size and compression]
    G --> H[Convert files to PDF]
    H --> P
    P --> I[Add highlights or text annotations]
    I --> J[Download annotated PDF]
    P --> O
    O --> K[Review or edit extracted text]
```

## Functionality

### Camera scanning

- Requests the environment-facing camera without audio.
- Captures one or more pages as JPEG images.
- Downloads captured pages together as an A4 PDF.
- Stops camera tracks when the camera is closed or the component is unmounted.

Camera access requires browser permission and generally requires HTTPS or localhost.

### PDF upload and preview

- Accepts PDF uploads and renders the first page.
- Provides Previous/Next controls for page navigation.
- Uses the PDF.js worker at `/pdf.worker.min.mjs`.

### Bulk image and Word conversion

- Accepts image MIME types and `.docx` files; legacy `.doc` files are not supported.
- Lets users rename, reorder, and remove staged files. The staged order determines the order of output pages.
- Lets users crop images by dragging over the image preview. Word documents cannot be cropped.
- Converts the staged files to a PDF using A4, A5, or US Letter page size.
- Offers three image compression settings:

| Setting | JPEG quality | Maximum image dimension |
| --- | ---: | ---: |
| Balanced | 0.86 | 2400 px |
| Compact | 0.70 | 1600 px |
| Smallest | 0.52 | 1100 px |

- Can also download a ZIP of the original staged files using numbered names such as `01_filename.png`. This does not alter the originals.

Images are fitted and centered on the selected PDF page size. `.docx` content is converted to HTML and then rendered as images in the PDF, so its text is not searchable/selectable and complex formatting may differ from the original.

### OCR text extraction

- Extracts English text from captured pages or all pages of a loaded PDF.
- Displays extracted text by page in an editable text area.
- May need network access to load Tesseract.js worker and language resources.

### PDF annotations

- Places a highlight or prompted text annotation where the user clicks on the current page.
- Shows annotations as overlays in the preview.
- Supports clearing all annotations for the current document.
- Downloads a copy named `<document-name>-annotated.pdf`.

Annotations are basic visual marks, not a full PDF editor or a redaction feature. They must not be used to conceal sensitive PDF content.

## User manual

### Before you start

- Open one of the portal routes listed above in a supported modern browser.
- Allow camera access if scanning with a camera. If the browser blocks it, use HTTPS or localhost and check the browser's site permissions.
- Have the files ready on your device. Bulk conversion supports images and `.docx`; PDF upload supports `.pdf`.

### Scan paper pages with the camera

1. Select **Open camera scanner**.
2. Grant camera permission if prompted and position the page in view.
3. Select **Capture page**. Repeat for each page; captured page thumbnails appear below the camera.
4. Select **Download as PDF** to save the captured pages as `aisda-scanned-document.pdf`.
5. Select **Close camera** to stop the camera.

You can select **Extract text with OCR** while captured pages are available to recognize their text.

### Convert images or Word documents into a PDF

1. Select **Bulk convert images / Word docs** and choose one or more images and/or `.docx` files. Newly selected files are added to the preparation list.
2. Edit each filename in the list. Press Enter or select **Accept & next** to focus the next filename. The filename order is used when creating the PDF and ZIP.
3. Use **Up** and **Down** to reorder files, or **Remove** to exclude a file.
4. To crop an image:
   1. Select its numbered row.
   2. Drag over the image area to keep and release the pointer.
   3. Check the applied-crop preview. Select **Reset crop** to restore the full image.
5. Choose a PDF page size and image compression setting.
6. Select **Convert N files to PDF**. When conversion finishes, the PDF is loaded in the preview.

To download renamed source copies without converting them, select **Download renamed source files**. The browser downloads `ordered-source-files.zip`; the original selected files remain unchanged.

### Upload and read an existing PDF

1. Select **Upload PDF** and choose a PDF file.
2. Use **Previous** and **Next** to navigate. The preview shows the current page and total page count.
3. Select **Extract text with OCR** to recognize English text across the document. The results appear below the preview and can be edited.

### Add and download annotations

1. Upload or convert a PDF so it is open in the preview.
2. Select **Highlight** or **Text**.
3. Click the desired position on the visible page. If you selected **Text**, enter the annotation in the prompt.
4. Repeat on other pages as needed. Select **Clear** to remove all annotations.
5. Select **Download annotated PDF** to save the annotated copy.

### Troubleshooting

| Problem | What to try |
| --- | --- |
| Camera will not open | Allow camera permission in browser settings; use HTTPS or localhost; close other apps that may be using the camera. |
| File is rejected | Upload a PDF in **Upload PDF**. Bulk conversion accepts image files and `.docx`, not `.doc`. |
| OCR does not complete | Check network access so the OCR worker and English language resources can load, then try again. |
| Crop preview is not applied | Select an image (not a Word document), drag an area with non-zero width and height, and release. |
| Converted Word layout differs | The DOCX-to-PDF path rasterizes rendered HTML; complex layouts may not match the source exactly. |

## Developer reference

### Import

`PDFScanner` is a client component and takes no props:

```tsx
import { PDFScanner } from "@/components/pdf/PDFScanner";

export default function PdfScannerPage() {
  return <PDFScanner />;
}
```

### Processing and dependencies

Feature processing happens in the browser; the component does not call an application API. OCR may load its worker and language data over the network.

| Package | Use |
| --- | --- |
| `jspdf` | Create camera-scan and bulk-conversion PDFs |
| `pdfjs-dist` | Render PDF previews and pages for OCR |
| `mammoth` | Convert `.docx` files to HTML |
| `html2canvas` | Render converted Word content as PDF page images |
| `tesseract.js` | Recognize English text |
| `pdf-lib` | Add annotations to downloaded PDFs |
| `jszip` | Create the renamed source-file ZIP |

Libraries are dynamically imported when their features are used. Temporary object URLs and camera media tracks are cleaned up when appropriate. Errors and progress states are displayed alongside the relevant controls.
