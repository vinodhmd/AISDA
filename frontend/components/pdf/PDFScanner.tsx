"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";

type Annotation = {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  type: "highlight" | "text";
};

type ScannedPage = {
  data: string;
  width: number;
  height: number;
};

type CropRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type BulkFile = {
  id: string;
  file: File;
  displayName: string;
  previewUrl: string | null;
  cropPreviewUrl: string | null;
  crop: CropRect;
};

type PDFPageSize = "a4" | "a5" | "letter";
type ImageCompression = "balanced" | "compact" | "smallest";

const FULL_CROP: CropRect = { x: 0, y: 0, width: 1, height: 1 };
const IMAGE_COMPRESSION: Record<ImageCompression, { quality: number; maxDimension: number }> = {
  balanced: { quality: 0.86, maxDimension: 2400 },
  compact: { quality: 0.7, maxDimension: 1600 },
  smallest: { quality: 0.52, maxDimension: 1100 },
};

export function PDFScanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cropStartRef = useRef<{ x: number; y: number } | null>(null);
  const cropDraftRef = useRef<CropRect | null>(null);
  const bulkFilesRef = useRef<BulkFile[]>([]);
  const renameInputRefs = useRef(new Map<string, HTMLInputElement>());
  const convertButtonRef = useRef<HTMLButtonElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [bulkFiles, setBulkFiles] = useState<BulkFile[]>([]);
  const [activeBulkFileId, setActiveBulkFileId] = useState<string | null>(null);
  const [cropDraft, setCropDraft] = useState<CropRect | null>(null);
  const [pdfPageSize, setPdfPageSize] = useState<PDFPageSize>("a4");
  const [imageCompression, setImageCompression] = useState<ImageCompression>("balanced");
  const [convertingFiles, setConvertingFiles] = useState(false);
  const [downloadingRenamedFiles, setDownloadingRenamedFiles] = useState(false);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfName, setPdfName] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [ocrText, setOcrText] = useState("");
  const [ocrBusy, setOcrBusy] = useState(false);
  const [annotationTool, setAnnotationTool] = useState<"highlight" | "text" | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);

  const activeBulkFile = bulkFiles.find((item) => item.id === activeBulkFileId) ?? null;

  useEffect(() => {
    bulkFilesRef.current = bulkFiles;
  }, [bulkFiles]);

  useEffect(() => {
    return () => {
      bulkFilesRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        if (item.cropPreviewUrl) URL.revokeObjectURL(item.cropPreviewUrl);
      });
    };
  }, []);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!cameraOpen || !video || !stream) return;

    video.srcObject = stream;
    void video.play().catch(() => {
      setCameraError("Unable to start the camera preview. Check browser permissions and try again.");
    });

    return () => {
      video.srcObject = null;
    };
  }, [cameraOpen]);

  async function openCamera() {
    if (streamRef.current) return;
    setCameraError(null);
    setCameraReady(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setCameraError("Camera access is unavailable. Check browser permissions or use PDF/image upload.");
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraReady(false);
    setCameraOpen(false);
  }

  function capturePage() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = globalThis.document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    setPages((current) => [
      ...current,
      { data: canvas.toDataURL("image/jpeg", 0.92), width: canvas.width, height: canvas.height },
    ]);
  }

  async function downloadScannedPdf() {
    if (!pages.length) return;
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    pages.forEach((image, index) => {
      if (index > 0) pdf.addPage("a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const scale = Math.min((pageWidth - 32) / image.width, (pageHeight - 32) / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      pdf.addImage(image.data, "JPEG", (pageWidth - width) / 2, (pageHeight - height) / 2, width, height);
    });
    pdf.save("aisda-scanned-document.pdf");
  }

  async function handlePdfUpload(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf") {
      setCameraError("Choose a PDF file.");
      return;
    }
    setCameraError(null);
    setPdfName(file.name);
    setAnnotations([]);
    setOcrText("");
    const bytes = new Uint8Array(await file.arrayBuffer());
    setPdfBytes(bytes);
    await renderPdfPage(bytes, 1);
  }

  function stageBulkFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (!files.length) return;

    const unsupported = files.find(
      (file) => !file.type.startsWith("image/") && !file.name.toLowerCase().endsWith(".docx"),
    );
    if (unsupported) {
      setCameraError(`${unsupported.name} is not supported. Choose images or Word .docx files.`);
      return;
    }

    setCameraError(null);
    const staged = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      displayName: file.name,
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      cropPreviewUrl: null,
      crop: { ...FULL_CROP },
    }));
    setBulkFiles((current) => [...current, ...staged]);
    setActiveBulkFileId(staged[0].id);
    cropDraftRef.current = { ...FULL_CROP };
    setCropDraft({ ...FULL_CROP });
  }

  function updateBulkFileName(id: string, displayName: string) {
    setBulkFiles((current) => current.map((item) => (item.id === id ? { ...item, displayName } : item)));
  }

  function acceptNameAndFocusNext(id: string) {
    const index = bulkFiles.findIndex((item) => item.id === id);
    const next = bulkFiles[index + 1];
    if (next) {
      renameInputRefs.current.get(next.id)?.focus();
      renameInputRefs.current.get(next.id)?.select();
      return;
    }
    convertButtonRef.current?.focus();
  }

  function getOrderedFilename(item: BulkFile, index: number) {
    const extension = item.file.name.match(/\.[^.]+$/)?.[0] ?? "";
    const baseName = item.displayName
      .replace(/\.[^.]+$/, "")
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .trim();
    return `${String(index + 1).padStart(2, "0")}_${baseName || "file"}${extension}`;
  }

  async function downloadRenamedFiles() {
    if (!bulkFiles.length) return;
    setCameraError(null);
    setDownloadingRenamedFiles(true);
    try {
      const jszipModule = await import("jszip");
      const zip = new jszipModule.default();
      bulkFiles.forEach((item, index) => {
        zip.file(getOrderedFilename(item, index), item.file);
      });
      const archive = await zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      });
      const url = URL.createObjectURL(archive);
      const link = globalThis.document.createElement("a");
      link.href = url;
      link.download = "ordered-source-files.zip";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setCameraError(
        error instanceof Error
          ? `Could not create the renamed files archive: ${error.message}`
          : "Could not create the renamed files archive.",
      );
    } finally {
      setDownloadingRenamedFiles(false);
    }
  }

  async function applyCropToBulkFile(item: BulkFile, crop: CropRect) {
    try {
      const bitmap = await createImageBitmap(item.file);
      const sourceX = Math.round(crop.x * bitmap.width);
      const sourceY = Math.round(crop.y * bitmap.height);
      const sourceWidth = Math.max(1, Math.min(Math.round(crop.width * bitmap.width), bitmap.width - sourceX));
      const sourceHeight = Math.max(1, Math.min(Math.round(crop.height * bitmap.height), bitmap.height - sourceY));
      const canvas = globalThis.document.createElement("canvas");
      canvas.width = sourceWidth;
      canvas.height = sourceHeight;
      const context = canvas.getContext("2d");
      if (!context) {
        bitmap.close();
        throw new Error("Could not create the cropped image preview.");
      }
      context.drawImage(bitmap, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, sourceWidth, sourceHeight);
      bitmap.close();

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error("Could not render the cropped image preview."));
        }, "image/jpeg", 0.9);
      });
      const cropPreviewUrl = URL.createObjectURL(blob);
      setBulkFiles((current) =>
        current.map((candidate) => {
          if (candidate.id !== item.id) return candidate;
          if (candidate.cropPreviewUrl) URL.revokeObjectURL(candidate.cropPreviewUrl);
          return { ...candidate, crop, cropPreviewUrl };
        }),
      );
    } catch (error) {
      setCameraError(
        error instanceof Error ? error.message : "Could not apply the image crop preview.",
      );
    }
  }

  function resetBulkFileCrop(item: BulkFile) {
    if (item.cropPreviewUrl) URL.revokeObjectURL(item.cropPreviewUrl);
    setBulkFiles((current) =>
      current.map((candidate) =>
        candidate.id === item.id ? { ...candidate, crop: { ...FULL_CROP }, cropPreviewUrl: null } : candidate,
      ),
    );
    cropDraftRef.current = { ...FULL_CROP };
    setCropDraft({ ...FULL_CROP });
  }

  function selectBulkFile(item: BulkFile) {
    setActiveBulkFileId(item.id);
    cropDraftRef.current = item.crop;
    setCropDraft(item.crop);
  }

  function moveBulkFile(id: string, direction: -1 | 1) {
    setBulkFiles((current) => {
      const index = current.findIndex((item) => item.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  }

  function removeBulkFile(id: string) {
    const item = bulkFiles.find((candidate) => candidate.id === id);
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    if (item?.cropPreviewUrl) URL.revokeObjectURL(item.cropPreviewUrl);
    const remaining = bulkFiles.filter((candidate) => candidate.id !== id);
    setBulkFiles(remaining);
    if (activeBulkFileId === id) {
      const next = remaining[0] ?? null;
      setActiveBulkFileId(next?.id ?? null);
      cropDraftRef.current = next?.crop ?? null;
      setCropDraft(next?.crop ?? null);
    }
  }

  function clearBulkFiles() {
    bulkFiles.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item.cropPreviewUrl) URL.revokeObjectURL(item.cropPreviewUrl);
    });
    setBulkFiles([]);
    setActiveBulkFileId(null);
    setPdfPageSize("a4");
    setImageCompression("balanced");
    cropDraftRef.current = null;
    setCropDraft(null);
  }

  function resetScannerHome() {
    closeCamera();
    clearBulkFiles();
    setPages([]);
    setPdfBytes(null);
    setPdfName("");
    setPageCount(0);
    setCurrentPage(1);
    setOcrText("");
    setAnnotationTool(null);
    setAnnotations([]);
    setCameraError(null);
  }

  function cropCoordinates(event: ReactPointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    };
  }

  function handleCropPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!activeBulkFile?.previewUrl) return;
    event.preventDefault();
    const point = cropCoordinates(event);
    cropStartRef.current = point;
    const draft = { x: point.x, y: point.y, width: 0, height: 0 };
    cropDraftRef.current = draft;
    setCropDraft(draft);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleCropPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = cropStartRef.current;
    if (!start) return;
    const point = cropCoordinates(event);
    const draft = {
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    };
    cropDraftRef.current = draft;
    setCropDraft(draft);
  }

  async function handleCropPointerUp() {
    const draft = cropDraftRef.current;
    cropStartRef.current = null;
    if (!activeBulkFile || !draft || draft.width < 0.02 || draft.height < 0.02) return;
    await applyCropToBulkFile(activeBulkFile, draft);
  }

  async function convertBulkFiles() {
    if (!bulkFiles.length) return;
    setCameraError(null);
    setConvertingFiles(true);
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "pt", format: pdfPageSize });
      let outputPageCount = 0;

      function addImagePage(data: string, width: number, height: number) {
        if (outputPageCount > 0) pdf.addPage(pdfPageSize);
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const scale = Math.min((pageWidth - 40) / width, (pageHeight - 40) / height);
        const outputWidth = width * scale;
        const outputHeight = height * scale;
        pdf.addImage(
          data,
          "JPEG",
          (pageWidth - outputWidth) / 2,
          (pageHeight - outputHeight) / 2,
          outputWidth,
          outputHeight,
        );
        outputPageCount += 1;
      }

      for (const item of bulkFiles) {
        const { file } = item;
        if (file.type.startsWith("image/")) {
          const bitmap = await createImageBitmap(file);
          const sourceX = Math.round(item.crop.x * bitmap.width);
          const sourceY = Math.round(item.crop.y * bitmap.height);
          const sourceWidth = Math.max(1, Math.round(item.crop.width * bitmap.width));
          const sourceHeight = Math.max(1, Math.round(item.crop.height * bitmap.height));
          const compression = IMAGE_COMPRESSION[imageCompression];
          const reduction = Math.min(1, compression.maxDimension / Math.max(sourceWidth, sourceHeight));
          const canvas = globalThis.document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(sourceWidth * reduction));
          canvas.height = Math.max(1, Math.round(sourceHeight * reduction));
          const context = canvas.getContext("2d");
          if (!context) {
            bitmap.close();
            throw new Error(`Could not process image: ${item.displayName}`);
          }
          context.drawImage(
            bitmap,
            sourceX,
            sourceY,
            Math.min(sourceWidth, bitmap.width - sourceX),
            Math.min(sourceHeight, bitmap.height - sourceY),
            0,
            0,
            canvas.width,
            canvas.height,
          );
          bitmap.close();
          addImagePage(canvas.toDataURL("image/jpeg", compression.quality), canvas.width, canvas.height);
          continue;
        }

        const mammothModule = await import("mammoth");
        const mammoth = mammothModule.default;
        const converted = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
        const wrapper = globalThis.document.createElement("div");
        Object.assign(wrapper.style, {
          position: "fixed",
          left: "-10000px",
          top: "0",
          width: "760px",
          padding: "32px",
          boxSizing: "border-box",
          backgroundColor: "#ffffff",
          color: "#111827",
          fontFamily: "Arial, sans-serif",
          fontSize: "16px",
          lineHeight: "1.45",
        });
        wrapper.innerHTML = converted.value;
        wrapper.querySelectorAll<HTMLParagraphElement>("p").forEach((element) => {
          element.style.margin = "0 0 12px";
        });
        wrapper.querySelectorAll<HTMLTableElement>("table").forEach((element) => {
          element.style.borderCollapse = "collapse";
          element.style.maxWidth = "100%";
        });
        wrapper.querySelectorAll<HTMLTableCellElement>("td, th").forEach((element) => {
          element.style.border = "1px solid #9ca3af";
          element.style.padding = "4px";
        });
        wrapper.querySelectorAll<HTMLImageElement>("img").forEach((element) => {
          element.style.maxWidth = "100%";
          element.style.height = "auto";
        });
        globalThis.document.body.appendChild(wrapper);

        try {
          const nodes = Array.from(wrapper.children).map((node) => node.cloneNode(true));
          wrapper.replaceChildren();
          const pageWidth = pdf.internal.pageSize.getWidth();
          const pageHeight = pdf.internal.pageSize.getHeight();
          const pageHeightLimit = Math.floor(((pageHeight - 40) / (pageWidth - 40)) * wrapper.clientWidth);

          async function captureDocxPage() {
            if (!wrapper.children.length) return;
            const html2canvasModule = await import("html2canvas");
            const rendered = await html2canvasModule.default(wrapper, {
              backgroundColor: "#ffffff",
              scale: 1.5,
              logging: false,
              width: wrapper.clientWidth,
            });
            const compression = IMAGE_COMPRESSION[imageCompression];
            const reduction = Math.min(1, compression.maxDimension / Math.max(rendered.width, rendered.height));
            const optimized = globalThis.document.createElement("canvas");
            optimized.width = Math.max(1, Math.round(rendered.width * reduction));
            optimized.height = Math.max(1, Math.round(rendered.height * reduction));
            const context = optimized.getContext("2d");
            if (!context) throw new Error(`Could not optimize Word document: ${item.displayName}`);
            context.drawImage(rendered, 0, 0, optimized.width, optimized.height);
            addImagePage(
              optimized.toDataURL("image/jpeg", compression.quality),
              optimized.width,
              optimized.height,
            );
          }

          for (const node of nodes) {
            const clone = node.cloneNode(true);
            wrapper.appendChild(clone);
            if (wrapper.scrollHeight > pageHeightLimit && wrapper.children.length > 1) {
              wrapper.removeChild(clone);
              await captureDocxPage();
              wrapper.replaceChildren(clone);
            }
          }
          await captureDocxPage();
        } finally {
          wrapper.remove();
        }
      }

      if (!outputPageCount) throw new Error("No pages could be created from the selected files.");
      const bytes = new Uint8Array(pdf.output("arraybuffer"));
      setPages([]);
      setAnnotations([]);
      setOcrText("");
      setPdfName(bulkFiles.length === 1 ? `${bulkFiles[0].displayName.replace(/\.[^.]+$/, "")}.pdf` : "combined-documents.pdf");
      setPdfBytes(bytes);
      clearBulkFiles();
      await renderPdfPage(bytes, 1);
    } catch (error) {
      setCameraError(
        error instanceof Error
          ? `Could not convert the selected files: ${error.message}`
          : "Could not convert the selected files. Please try again.",
      );
    } finally {
      setConvertingFiles(false);
    }
  }

  async function renderPdfPage(bytes: Uint8Array, pageNumber: number) {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const task = pdfjs.getDocument({ data: bytes.slice() });
    const document = await task.promise;
    setPageCount(document.numPages);
    setCurrentPage(pageNumber);
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.35 });
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    await page.render({ canvasContext: context, canvas, viewport }).promise;
  }

  async function changePdfPage(pageNumber: number) {
    if (!pdfBytes || pageNumber < 1 || pageNumber > pageCount) return;
    await renderPdfPage(pdfBytes, pageNumber);
  }

  async function runOcr() {
    setOcrBusy(true);
    setOcrText("");
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      const parts: string[] = [];
      if (pages.length) {
        for (let index = 0; index < pages.length; index += 1) {
          const result = await worker.recognize(pages[index].data);
          parts.push(`Page ${index + 1}\n${result.data.text.trim()}`);
        }
      } else if (pdfBytes) {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const pdfDocument = await pdfjs.getDocument({ data: pdfBytes.slice() }).promise;
        for (let index = 1; index <= pdfDocument.numPages; index += 1) {
          const page = await pdfDocument.getPage(index);
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext("2d")!, canvas, viewport }).promise;
          const result = await worker.recognize(canvas);
          parts.push(`Page ${index}\n${result.data.text.trim()}`);
        }
      }
      await worker.terminate();
      setOcrText(parts.join("\n\n") || "No text was detected.");
    } catch {
      setOcrText("OCR could not complete. Check your network connection and try again.");
    } finally {
      setOcrBusy(false);
    }
  }

  function addAnnotation(event: MouseEvent<HTMLDivElement>) {
    if (!annotationTool) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    if (annotationTool === "highlight") {
      setAnnotations((current) => [
        ...current,
        { page: currentPage, x, y, width: 0.18, height: 0.035, type: "highlight" },
      ]);
      return;
    }
    const text = window.prompt("Annotation text");
    if (text?.trim()) {
      setAnnotations((current) => [
        ...current,
        { page: currentPage, x, y, width: 0.2, height: 0.04, text: text.trim(), type: "text" },
      ]);
    }
  }

  async function downloadAnnotatedPdf() {
    if (!pdfBytes) return;
    const { PDFDocument, rgb } = await import("pdf-lib");
    const pdf = await PDFDocument.load(pdfBytes);
    annotations.forEach((annotation) => {
      const page = pdf.getPage(annotation.page - 1);
      if (!page) return;
      const { width, height } = page.getSize();
      const x = annotation.x * width;
      const y = height - annotation.y * height;
      if (annotation.type === "highlight") {
        page.drawRectangle({
          x,
          y: y - annotation.height * height,
          width: annotation.width * width,
          height: annotation.height * height,
          color: rgb(1, 0.9, 0.2),
          opacity: 0.45,
        });
      } else if (annotation.text) {
        page.drawText(annotation.text, {
          x,
          y: y - 12,
          size: 11,
          color: rgb(0.1, 0.3, 0.7),
        });
      }
    });
    const output = await pdf.save();
    const buffer = new ArrayBuffer(output.byteLength);
    new Uint8Array(buffer).set(output);
    const blob = new Blob([buffer], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = pdfName.replace(/\.pdf$/i, "") + "-annotated.pdf";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    resetScannerHome();
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">PDF Scanner</h1>
        <p className="mt-1 text-slate-600">Capture, upload, preview, OCR and annotate PDF documents.</p>
      </div>

      {cameraError && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {cameraError}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
          <button
            type="button"
            onClick={openCamera}
            disabled={cameraOpen}
            className="w-full rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
          >
            {cameraOpen ? "Camera scanner open" : "Open camera scanner"}
          </button>
          <label className="block rounded-md border border-dashed border-slate-300 p-4 text-center text-sm">
            <span className="block font-medium text-slate-700">Upload PDF</span>
            <input
              type="file"
              accept="application/pdf"
              className="mt-2 block w-full text-xs"
              onChange={(event) => {
                void handlePdfUpload(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>
          <label className="block rounded-md border border-dashed border-slate-300 p-4 text-center text-sm">
            <span className="block font-medium text-slate-700">Bulk convert images / Word docs</span>
            <input
              type="file"
              multiple
              accept="image/*,.docx"
              disabled={convertingFiles}
              className="mt-2 block w-full text-xs disabled:opacity-50"
              onChange={(event) => {
                stageBulkFiles(event.target.files);
                event.currentTarget.value = "";
              }}
            />
            <span className="mt-2 block text-xs text-slate-500">Add images and .docx files, then arrange and prepare them before conversion.</span>
          </label>
          {bulkFiles.length > 0 && (
            <>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">PDF page size</span>
                <select
                  value={pdfPageSize}
                  onChange={(event) => setPdfPageSize(event.target.value as PDFPageSize)}
                  disabled={convertingFiles}
                  className="w-full rounded-md border border-slate-300 px-2 py-2"
                >
                  <option value="a4">A4</option>
                  <option value="a5">A5 (smaller)</option>
                  <option value="letter">US Letter</option>
                </select>
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Image compression</span>
                <select
                  value={imageCompression}
                  onChange={(event) => setImageCompression(event.target.value as ImageCompression)}
                  disabled={convertingFiles}
                  className="w-full rounded-md border border-slate-300 px-2 py-2"
                >
                  <option value="balanced">Balanced</option>
                  <option value="compact">Compact file</option>
                  <option value="smallest">Smallest file</option>
                </select>
              </label>
              <button
                type="button"
                onClick={convertBulkFiles}
                ref={convertButtonRef}
                disabled={convertingFiles}
                className="w-full rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {convertingFiles ? "Converting…" : `Convert ${bulkFiles.length} file${bulkFiles.length === 1 ? "" : "s"} to PDF`}
              </button>
              <button
                type="button"
                onClick={clearBulkFiles}
                disabled={convertingFiles || downloadingRenamedFiles}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
              >
                Clear selected files
              </button>
              <button
                type="button"
                onClick={downloadRenamedFiles}
                disabled={convertingFiles || downloadingRenamedFiles}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
              >
                {downloadingRenamedFiles ? "Creating ZIP…" : "Download renamed source files"}
              </button>
              <p className="text-xs text-slate-500">The ZIP contains copies named with their current order. Your originals are unchanged.</p>
            </>
          )}
          {convertingFiles && (
            <p role="status" className="text-sm text-slate-600">
              Preparing images and documents…
            </p>
          )}

          {pages.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">{pages.length} captured page(s)</p>
              <button
                type="button"
                onClick={downloadScannedPdf}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50"
              >
                Download as PDF
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={runOcr}
            disabled={ocrBusy || (!pages.length && !pdfBytes)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
          >
            {ocrBusy ? "Extracting text…" : "Extract text with OCR"}
          </button>
        </aside>

        <div className="min-w-0 space-y-4">
          {bulkFiles.length > 0 && (
            <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
              <div>
                <h2 className="font-semibold">Prepare files before conversion</h2>
                <p className="text-sm text-slate-500">Newly selected files are added in selection order, with the first new image previewed. Reorder or rename files, drag to crop, then convert.</p>
              </div>
              <ol className="space-y-2">
                {bulkFiles.map((item, index) => (
                  <li
                    key={item.id}
                    className={
                      item.id === activeBulkFileId
                        ? "flex flex-wrap items-center gap-2 rounded-md border border-blue-300 bg-blue-50 p-2"
                        : "flex flex-wrap items-center gap-2 rounded-md border border-slate-200 p-2"
                    }
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectBulkFile(item)}
                        aria-label={`Select ${item.displayName} for cropping`}
                        className="rounded bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700"
                      >
                        {String(index + 1).padStart(2, "0")}
                      </button>
                      <input
                        type="text"
                        aria-label={`Rename ${item.displayName}`}
                        ref={(element) => {
                          if (element) renameInputRefs.current.set(item.id, element);
                          else renameInputRefs.current.delete(item.id);
                        }}
                        value={item.displayName}
                        onChange={(event) => updateBulkFileName(item.id, event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            acceptNameAndFocusNext(item.id);
                          }
                        }}
                        disabled={convertingFiles || downloadingRenamedFiles}
                        className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => acceptNameAndFocusNext(item.id)}
                      disabled={convertingFiles || downloadingRenamedFiles}
                      className="rounded border border-blue-300 px-2 py-1 text-sm text-blue-700 disabled:opacity-40"
                    >
                      {index < bulkFiles.length - 1 ? "Accept & next" : "Accept"}
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${item.displayName} up`}
                      onClick={() => moveBulkFile(item.id, -1)}
                      disabled={index === 0 || convertingFiles || downloadingRenamedFiles}
                      className="rounded border border-slate-300 px-2 py-1 text-sm disabled:opacity-40"
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${item.displayName} down`}
                      onClick={() => moveBulkFile(item.id, 1)}
                      disabled={index === bulkFiles.length - 1 || convertingFiles || downloadingRenamedFiles}
                      className="rounded border border-slate-300 px-2 py-1 text-sm disabled:opacity-40"
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBulkFile(item.id)}
                      disabled={convertingFiles || downloadingRenamedFiles}
                      className="rounded border border-red-300 px-2 py-1 text-sm text-red-700 disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ol>

              {activeBulkFile?.previewUrl && cropDraft ? (
                <div className="space-y-2">
                  <p className="text-sm text-slate-600">Drag across the image to select the area to keep. The crop preview updates when you release. Reset to include the full image.</p>
                  <div
                    className="relative inline-block max-w-full touch-none cursor-crosshair select-none"
                    onPointerDown={handleCropPointerDown}
                    onPointerMove={handleCropPointerMove}
                    onPointerUp={handleCropPointerUp}
                    onPointerCancel={handleCropPointerUp}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeBulkFile.previewUrl}
                      alt={`Crop preview for ${activeBulkFile.file.name}`}
                      draggable={false}
                      className="block max-h-[460px] max-w-full rounded border border-slate-300"
                    />
                    {cropDraft.width > 0 && cropDraft.height > 0 && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute border-2 border-dashed border-yellow-500 bg-yellow-300/20"
                        style={{
                          left: `${cropDraft.x * 100}%`,
                          top: `${cropDraft.y * 100}%`,
                          width: `${cropDraft.width * 100}%`,
                          height: `${cropDraft.height * 100}%`,
                        }}
                      />
                    )}
                  </div>
                  {activeBulkFile.cropPreviewUrl && (
                    <div className="space-y-1">
                      <p role="status" className="text-sm font-medium text-green-700">Crop applied to this image</p>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeBulkFile.cropPreviewUrl}
                        alt={`Applied crop preview for ${activeBulkFile.displayName}`}
                        className="max-h-64 max-w-full rounded border border-green-300"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => resetBulkFileCrop(activeBulkFile)}
                    disabled={convertingFiles}
                    className="rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50"
                  >
                    Reset crop
                  </button>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Select an image above to crop it. Word documents can be reordered but not cropped.</p>
              )}
            </section>
          )}

          {cameraOpen && (
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => setCameraReady(true)}
                className="max-h-[420px] w-full rounded bg-black"
              />
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={capturePage}
                  disabled={!cameraReady}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
                >
                  Capture page
                </button>
                <button type="button" onClick={closeCamera} className="rounded-md border border-slate-300 px-4 py-2 text-sm">
                  Close camera
                </button>
              </div>
              {pages.length > 0 && (
                <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {pages.map((page, index) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={index} src={page.data} alt={`Captured page ${index + 1}`} className="h-24 w-full rounded border object-cover" />
                  ))}
                </div>
              )}
            </div>
          )}

          {pdfBytes ? (
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{pdfName}</span>
                <button
                  type="button"
                  onClick={() => setAnnotationTool("highlight")}
                  className={annotationTool === "highlight" ? "rounded bg-yellow-200 px-3 py-1 text-sm" : "rounded border px-3 py-1 text-sm"}
                >
                  Highlight
                </button>
                <button
                  type="button"
                  onClick={() => setAnnotationTool("text")}
                  className={annotationTool === "text" ? "rounded bg-blue-100 px-3 py-1 text-sm" : "rounded border px-3 py-1 text-sm"}
                >
                  Text
                </button>
                <button type="button" onClick={() => setAnnotations([])} className="rounded border px-3 py-1 text-sm">
                  Clear
                </button>
                <button type="button" onClick={downloadAnnotatedPdf} className="ml-auto rounded-md bg-blue-600 px-3 py-1 text-sm text-white">
                  Download annotated PDF
                </button>
              </div>
              <div className="mb-3 flex items-center gap-2 text-sm">
                <button type="button" onClick={() => changePdfPage(currentPage - 1)} disabled={currentPage <= 1} className="rounded border px-2 py-1 disabled:opacity-40">
                  Previous
                </button>
                <span>Page {currentPage} of {pageCount}</span>
                <button type="button" onClick={() => changePdfPage(currentPage + 1)} disabled={currentPage >= pageCount} className="rounded border px-2 py-1 disabled:opacity-40">
                  Next
                </button>
              </div>
              <div className="relative mx-auto max-w-full overflow-auto" onClick={addAnnotation}>
                <canvas ref={canvasRef} className="mx-auto block max-w-full border bg-white" />
                {annotations.filter((annotation) => annotation.page === currentPage).map((annotation, index) => (
                  <div
                    key={`${annotation.page}-${index}`}
                    className={
                      annotation.type === "highlight"
                        ? "pointer-events-none absolute bg-yellow-300/50"
                        : "pointer-events-none absolute rounded bg-blue-50 px-1 text-xs font-medium text-blue-800"
                    }
                    style={{
                      left: `${annotation.x * 100}%`,
                      top: `${annotation.y * 100}%`,
                      width: `${annotation.width * 100}%`,
                      height: `${annotation.height * 100}%`,
                    }}
                  >
                    {annotation.text}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex min-h-[320px] items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-sm text-slate-500">
              Upload a PDF or capture pages with your camera.
            </div>
          )}

          {ocrText && (
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="font-semibold">OCR text</h2>
              <textarea
                value={ocrText}
                onChange={(event) => setOcrText(event.target.value)}
                className="mt-3 min-h-48 w-full rounded-md border border-slate-300 p-3 font-mono text-sm"
                aria-label="Extracted OCR text"
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
