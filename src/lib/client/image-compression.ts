export type RotationDegrees = 0 | 90 | 180 | 270;

export function normalizeRotation(degrees: number): RotationDegrees {
  return ((((Math.round(degrees / 90) * 90) % 360) + 360) %
    360) as RotationDegrees;
}

export interface ScaledDimensions {
  width: number;
  height: number;
}

export interface CompressedImageResult {
  blob: Blob;
  contentType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxWidth = 1080,
): ScaledDimensions {
  if (width <= 0 || height <= 0 || maxWidth <= 0) {
    throw new Error("Dimensões de imagem inválidas.");
  }
  if (width <= maxWidth) {
    return { width, height };
  }
  const ratio = maxWidth / width;
  return {
    width: maxWidth,
    height: Math.max(1, Math.round(height * ratio)),
  };
}

function loadImageFromFile(file: File): Promise<{
  image: HTMLImageElement;
  revoke: () => void;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({ image: img, revoke: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Não foi possível ler a imagem selecionada."));
    };
    img.src = objectUrl;
  });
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

export async function compressImageFile(
  file: File,
  options?: { maxWidth?: number; quality?: number; rotation?: RotationDegrees },
): Promise<CompressedImageResult> {
  const maxWidth = options?.maxWidth ?? 1080;
  const quality = options?.quality ?? 0.8;
  const rotation = normalizeRotation(options?.rotation ?? 0);

  const { image, revoke } = await loadImageFromFile(file);
  try {
    const isQuarterTurn = rotation === 90 || rotation === 270;
    const orientedWidth = isQuarterTurn
      ? image.naturalHeight
      : image.naturalWidth;
    const orientedHeight = isQuarterTurn
      ? image.naturalWidth
      : image.naturalHeight;

    const target = computeScaledDimensions(
      orientedWidth,
      orientedHeight,
      maxWidth,
    );

    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Não foi possível inicializar o canvas para compressão.");
    }

    if (rotation === 0) {
      ctx.drawImage(image, 0, 0, target.width, target.height);
    } else {
      const drawWidth = isQuarterTurn ? target.height : target.width;
      const drawHeight = isQuarterTurn ? target.width : target.height;
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(
        image,
        -drawWidth / 2,
        -drawHeight / 2,
        drawWidth,
        drawHeight,
      );
      ctx.restore();
    }

    const webpBlob = await canvasToBlob(canvas, "image/webp", quality);
    if (webpBlob && webpBlob.type === "image/webp") {
      return {
        blob: webpBlob,
        contentType: "image/webp",
        width: target.width,
        height: target.height,
        originalBytes: file.size,
        compressedBytes: webpBlob.size,
      };
    }

    const jpegBlob = await canvasToBlob(canvas, "image/jpeg", quality);
    if (!jpegBlob) {
      throw new Error("Falha ao comprimir a imagem.");
    }

    return {
      blob: jpegBlob,
      contentType: "image/jpeg",
      width: target.width,
      height: target.height,
      originalBytes: file.size,
      compressedBytes: jpegBlob.size,
    };
  } finally {
    revoke();
  }
}
