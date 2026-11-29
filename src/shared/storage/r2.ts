import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { getR2Env, type R2Env } from "@/env";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const UPLOAD_SCOPES = ["garage-map", "classified"] as const;
export type UploadScope = (typeof UPLOAD_SCOPES)[number];

export const MAX_UPLOAD_SIZE_BYTES_BY_SCOPE: Record<UploadScope, number> = {
  "garage-map": 8 * 1024 * 1024,
  classified: 5 * 1024 * 1024,
};

const EXTENSION_BY_MIME: Record<AllowedImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const presignedUploadRequestSchema = z
  .object({
    condominiumId: z.uuid("condominiumId inválido."),
    scope: z.enum(UPLOAD_SCOPES),
    contentType: z.enum(ALLOWED_IMAGE_MIME_TYPES, {
      error: "Tipo de arquivo não permitido. Use JPEG, PNG ou WebP.",
    }),
    sizeBytes: z.number().int().positive("Tamanho de arquivo inválido."),
  })
  .superRefine((value, ctx) => {
    const maxBytes = MAX_UPLOAD_SIZE_BYTES_BY_SCOPE[value.scope];
    if (value.sizeBytes > maxBytes) {
      const maxMb = Math.round(maxBytes / (1024 * 1024));
      ctx.addIssue({
        code: "custom",
        path: ["sizeBytes"],
        message: `Arquivo excede o limite de ${maxMb}MB para ${value.scope}.`,
      });
    }
  });

export type PresignedUploadInput = z.infer<typeof presignedUploadRequestSchema>;

export interface PresignedUploadResult {
  uploadUrl: string;
  objectKey: string;
  publicUrl: string;
  expiresInSeconds: number;
  requiredHeaders: {
    "Content-Type": AllowedImageMimeType;
  };
}

export type SignPutObjectFn = (
  command: PutObjectCommand,
  expiresInSeconds: number,
) => Promise<string>;

export type SendDeleteObjectFn = (
  command: DeleteObjectCommand,
) => Promise<void>;

function createR2Client(config: R2Env): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.R2_ACCESS_KEY_ID,
      secretAccessKey: config.R2_SECRET_ACCESS_KEY,
    },
  });
}

export async function createPresignedUploadUrl(
  rawInput: PresignedUploadInput,
  deps?: {
    config?: R2Env;
    signFn?: SignPutObjectFn;
    uuidFn?: () => string;
  },
): Promise<PresignedUploadResult> {
  const input = presignedUploadRequestSchema.parse(rawInput);
  const config = deps?.config ?? getR2Env();
  const expiresInSeconds = 300;
  const extension = EXTENSION_BY_MIME[input.contentType];
  const fileId = deps?.uuidFn ? deps.uuidFn() : crypto.randomUUID();
  const objectKey = `condominiums/${input.condominiumId}/${input.scope}/${fileId}.${extension}`;

  const command = new PutObjectCommand({
    Bucket: config.R2_BUCKET_NAME,
    Key: objectKey,
    ContentType: input.contentType,
    ContentLength: input.sizeBytes,
  });

  const signFn: SignPutObjectFn =
    deps?.signFn ??
    ((cmd, expiresIn) => {
      const client = createR2Client(config);
      return getSignedUrl(client, cmd, { expiresIn });
    });

  const uploadUrl = await signFn(command, expiresInSeconds);
  const publicBase = config.R2_PUBLIC_BASE_URL.replace(/\/+$/, "");

  return {
    uploadUrl,
    objectKey,
    publicUrl: `${publicBase}/${objectKey}`,
    expiresInSeconds,
    requiredHeaders: {
      "Content-Type": input.contentType,
    },
  };
}

/**
 * Extracts a tenant-scoped R2 object key from a public URL.
 * Returns null if the URL does not belong to R2_PUBLIC_BASE_URL or the tenant prefix.
 */
export function extractTenantObjectKey(params: {
  publicUrl: string;
  publicBaseUrl: string;
  condominiumId: string;
}): string | null {
  const normalizedBase = params.publicBaseUrl.replace(/\/+$/, "");
  const expectedPrefix = `${normalizedBase}/condominiums/${params.condominiumId}/`;

  if (!params.publicUrl.startsWith(expectedPrefix)) {
    return null;
  }

  const key = params.publicUrl.slice(normalizedBase.length + 1);
  if (!key.startsWith(`condominiums/${params.condominiumId}/`)) {
    return null;
  }

  return key;
}

export async function deleteR2ObjectByPublicUrl(
  params: {
    publicUrl: string;
    condominiumId: string;
  },
  deps?: {
    config?: R2Env;
    deleteFn?: SendDeleteObjectFn;
  },
): Promise<boolean> {
  let config: R2Env;
  try {
    config = deps?.config ?? getR2Env();
  } catch {
    return false;
  }

  const objectKey = extractTenantObjectKey({
    publicUrl: params.publicUrl,
    publicBaseUrl: config.R2_PUBLIC_BASE_URL,
    condominiumId: params.condominiumId,
  });

  if (!objectKey) {
    return false;
  }

  const command = new DeleteObjectCommand({
    Bucket: config.R2_BUCKET_NAME,
    Key: objectKey,
  });

  const deleteFn: SendDeleteObjectFn =
    deps?.deleteFn ??
    (async (cmd) => {
      const client = createR2Client(config);
      await client.send(cmd);
    });

  await deleteFn(command);
  return true;
}
