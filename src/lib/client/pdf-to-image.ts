import {
  type CompressedImageResult,
  normalizeRotation,
  type RotationDegrees,
} from "./image-compression";

const DEFAULT_MAX_DIMENSION = 2400;
const DEFAULT_QUALITY = 0.88;
const MIN_RENDER_SCALE = 0.25;
const MAX_RENDER_SCALE = 4;

export interface RenderedPdfPageResult {
  compressed: CompressedImageResult;
  pageNumber: number;
  numPages: number;
}

/**
 * Checks whether a File-like object represents a PDF by MIME type or `.pdf` extension.
 */
export function isPdfFile(file: { type: string; name: string }): boolean {
  if (file.type === "application/pdf") {
    return true;
  }
  return file.name.trim().toLowerCase().endsWith(".pdf");
}

/**
 * Computes a clamped PDF rendering scale targeting `maxDimension` on the longest side.
 */
export function computePdfRenderScale(
  pageWidth: number,
  pageHeight: number,
  maxDimension = DEFAULT_MAX_DIMENSION,
): number {
  if (pageWidth <= 0 || pageHeight <= 0 || maxDimension <= 0) {
    throw new Error("Dimensões da página do PDF inválidas.");
  }

  const rawScale = maxDimension / Math.max(pageWidth, pageHeight);
  const clamped = Math.min(
    MAX_RENDER_SCALE,
    Math.max(MIN_RENDER_SCALE, rawScale),
  );
  return Math.round(clamped * 10000) / 10000;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  originalBytes: number,
  quality: number,
): Promise<CompressedImageResult> {
  const webpBlob = await canvasToBlob(canvas, "image/webp", quality);
  if (webpBlob && webpBlob.type === "image/webp") {
    return {
      blob: webpBlob,
      contentType: "image/webp",
      width: canvas.width,
      height: canvas.height,
      originalBytes,
      compressedBytes: webpBlob.size,
    };
  }

  const jpegBlob = await canvasToBlob(canvas, "image/jpeg", quality);
  if (!jpegBlob) {
    throw new Error("Falha ao converter a página do PDF em imagem.");
  }

  return {
    blob: jpegBlob,
    contentType: "image/jpeg",
    width: canvas.width,
    height: canvas.height,
    originalBytes,
    compressedBytes: jpegBlob.size,
  };
}

/**
 * Renders a single PDF page in the browser into a WebP/JPEG image ready for upload.
 */
export async function renderPdfPageToImage(
  file: File,
  pageNumber = 1,
  options?: {
    maxDimension?: number;
    quality?: number;
    rotation?: RotationDegrees;
  },
): Promise<RenderedPdfPageResult> {
  const maxDimension = options?.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const quality = options?.quality ?? DEFAULT_QUALITY;
  const extraRotation = options?.rotation ?? 0;

  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  let pdf: Awaited<typeof loadingTask.promise>;

  try {
    pdf = await loadingTask.promise;
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      throw new Error(
        "Este PDF está protegido por senha e não pode ser importado.",
      );
    }
    throw new Error(
      "Não foi possível ler o arquivo PDF. Verifique se o arquivo é válido.",
    );
  }

  try {
    const safePage = Math.min(
      Math.max(1, Math.trunc(pageNumber)),
      pdf.numPages,
    );
    const page = await pdf.getPage(safePage);

    try {
      const effectiveRotation = normalizeRotation(page.rotate + extraRotation);
      const baseViewport = page.getViewport({
        scale: 1,
        rotation: effectiveRotation,
      });
      const scale = computePdfRenderScale(
        baseViewport.width,
        baseViewport.height,
        maxDimension,
      );
      const viewport = page.getViewport({
        scale,
        rotation: effectiveRotation,
      });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error(
          "Não foi possível inicializar o canvas para converter o PDF.",
        );
      }

      // Architectural PDFs often have transparent backgrounds; fill white first.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      const compressed = await encodeCanvas(canvas, file.size, quality);
      return {
        compressed,
        pageNumber: safePage,
        numPages: pdf.numPages,
      };
    } finally {
      page.cleanup();
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }
}
