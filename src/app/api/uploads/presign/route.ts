import { z } from "zod";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import {
  requireApprovedMembership,
  requireCondominiumAdmin,
} from "@/shared/security/guards";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  createPresignedUploadUrl,
  UPLOAD_SCOPES,
} from "@/shared/storage/r2";

const presignBodySchema = z.object({
  scope: z.enum(UPLOAD_SCOPES),
  contentType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  sizeBytes: z.number().int().positive(),
});

export async function POST(request: Request) {
  try {
    await assertNotBot({ context: "POST /api/uploads/presign" });

    const rawBody: unknown = await request.json();
    const body = presignBodySchema.parse(rawBody);

    const ctx =
      body.scope === "garage-map"
        ? await requireCondominiumAdmin()
        : await requireApprovedMembership();

    const presigned = await createPresignedUploadUrl({
      condominiumId: ctx.condominiumId,
      scope: body.scope,
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
    });

    return jsonOk(presigned);
  } catch (error) {
    return handleRouteError(error);
  }
}
