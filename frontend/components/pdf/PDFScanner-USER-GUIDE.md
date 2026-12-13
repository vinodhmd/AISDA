# PDF Scanner user guide

The PDF Scanner is available in the Admin, Viewer, and Workspace portals at:

- `/admin/pdf-scanner`
- `/view/pdf-scanner`
- `/workspace/pdf-scanner`

The scanner works in the browser. Camera access requires browser permission and is generally available only on HTTPS or localhost. See [PDFScanner.md](./PDFScanner.md) for developer and implementation details.

## Scan pages with a camera

1. Select **Open camera scanner** and allow camera access.
2. Position the document in view and select **Capture page**. Repeat for each page.
3. Select **Download as PDF** to save the captured pages as an A4 PDF.
4. Select **Close camera** when finished.

## Convert images or Word documents

1. Select **Bulk convert images / Word docs** and choose image files and/or `.docx` files.
2. Use the numbered file list to rename, reorder, or remove files.
3. To crop an image, select it in the list and drag over the area to keep. Select **Reset crop** to restore the full image. Word documents cannot be cropped.
4. Choose the PDF page size and image compression.
5. Select **Convert N files to PDF**. The resulting PDF opens in the preview.

The PDF uses the current file order. Word documents are rendered as images in the output, so their text may not be searchable or selectable. Page layout can differ from the original document.

To download renamed copies of the input files instead of converting them, select **Download renamed source files**. This creates a ZIP with numbered filenames; your original files remain unchanged.

## View a PDF

Select **Upload PDF** and choose a PDF. Use **Previous** and **Next** to move through its pages.

## Extract text

With captured pages or a PDF loaded, select **Extract text with OCR**. Recognized English text appears below the preview and can be edited. OCR may take time, particularly for multipage documents, and may require a network connection to load its resources.

## Add annotations

1. With a PDF open, select **Highlight** or **Text**.
2. Click the location on the page where the annotation should appear. For text, enter the annotation in the prompt.
3. Repeat as needed. Select **Clear** to remove all current annotations.
4. Select **Download annotated PDF** to save an annotated copy.

Highlights and text annotations are basic visual overlays, not permanent redactions. Do not use them to conceal sensitive PDF content.
