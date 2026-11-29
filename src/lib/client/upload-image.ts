import { compressImageFile } from "./image-compression";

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

export interface UploadedClassifiedPhoto {
  publicUrl: string;
  originalBytes: number;
  compressedBytes: number;
}

export async function uploadClassifiedPhoto(
  file: File,
): Promise<UploadedClassifiedPhoto> {
  const compressed = await compressImageFile(file, {
    maxWidth: 1080,
    quality: 0.8,
  });

  const presignRes = await fetch("/api/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scope: "classified",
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
    throw new Error("Falha ao enviar a foto para o armazenamento.");
  }

  return {
    publicUrl: presignData.publicUrl,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
  };
}
