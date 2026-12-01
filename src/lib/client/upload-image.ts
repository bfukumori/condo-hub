import {
  type CompressedImageResult,
  compressImageFile,
} from "./image-compression";

interface PresignResponse {
  uploadUrl: string;
  publicUrl: string;
  requiredHeaders: {
    "Content-Type": string;
  };
  error?: {
    message?: string;
  };
}

export interface UploadedPhotoResult {
  publicUrl: string;
  originalBytes: number;
  compressedBytes: number;
}

async function uploadCompressedScopedPhoto(
  compressed: CompressedImageResult,
  scope: "classified" | "garage-map",
): Promise<UploadedPhotoResult> {
  const presignRes = await fetch("/api/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scope,
      contentType: compressed.contentType,
      sizeBytes: compressed.compressedBytes,
    }),
  });

  const presignData = (await presignRes
    .json()
    .catch(() => ({}))) as Partial<PresignResponse>;

  if (!presignRes.ok || !presignData.uploadUrl || !presignData.publicUrl) {
    throw new Error(
      presignData.error?.message ?? "Não foi possível gerar URL de upload.",
    );
  }

  const uploadRes = await fetch(presignData.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type":
        presignData.requiredHeaders?.["Content-Type"] ?? compressed.contentType,
    },
    body: compressed.blob,
  });

  if (!uploadRes.ok) {
    throw new Error("Falha ao enviar a imagem para o armazenamento.");
  }

  return {
    publicUrl: presignData.publicUrl,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
  };
}

async function uploadScopedPhoto(
  file: File,
  scope: "classified" | "garage-map",
  options: { maxWidth: number; quality: number },
): Promise<UploadedPhotoResult> {
  const compressed = await compressImageFile(file, options);
  return uploadCompressedScopedPhoto(compressed, scope);
}

export function uploadClassifiedPhoto(
  file: File,
): Promise<UploadedPhotoResult> {
  return uploadScopedPhoto(file, "classified", {
    maxWidth: 1080,
    quality: 0.8,
  });
}

export function uploadGarageMapPhoto(file: File): Promise<UploadedPhotoResult> {
  return uploadScopedPhoto(file, "garage-map", {
    maxWidth: 2400,
    quality: 0.88,
  });
}

export function uploadCompressedGarageMap(
  compressed: CompressedImageResult,
): Promise<UploadedPhotoResult> {
  return uploadCompressedScopedPhoto(compressed, "garage-map");
}
