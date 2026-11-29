import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  createPresignedUploadUrl,
  deleteR2ObjectByPublicUrl,
  extractTenantObjectKey,
} from "../r2";

const TEST_R2_CONFIG = {
  R2_ACCOUNT_ID: "acc123",
  R2_ACCESS_KEY_ID: "key123",
  R2_SECRET_ACCESS_KEY: "secret123",
  R2_BUCKET_NAME: "condohub-test",
  R2_PUBLIC_BASE_URL: "https://cdn.condohub.test",
};

const CONDO_ID = "22222222-2222-4222-8222-222222222222";

describe("Cloudflare R2 presigned uploads", () => {
  it("generates tenant-scoped object key and presigned URL for allowed MIME types", async () => {
    const result = await createPresignedUploadUrl(
      {
        condominiumId: CONDO_ID,
        scope: "classified",
        contentType: "image/webp",
        sizeBytes: 1024 * 500,
      },
      {
        config: TEST_R2_CONFIG,
        uuidFn: () => "file-uuid-001",
        signFn: async (cmd) => `https://signed.r2.test/${cmd.input.Key}`,
      },
    );

    expect(result.objectKey).toBe(
      `condominiums/${CONDO_ID}/classified/file-uuid-001.webp`,
    );
    expect(result.publicUrl).toBe(
      `https://cdn.condohub.test/condominiums/${CONDO_ID}/classified/file-uuid-001.webp`,
    );
    expect(result.uploadUrl).toContain(result.objectKey);
    expect(result.requiredHeaders["Content-Type"]).toBe("image/webp");
  });

  it("rejects unsupported MIME types", async () => {
    await expect(
      createPresignedUploadUrl(
        {
          condominiumId: CONDO_ID,
          scope: "classified",
          contentType: "image/svg+xml" as "image/png",
          sizeBytes: 1024,
        },
        { config: TEST_R2_CONFIG },
      ),
    ).rejects.toThrow(ZodError);
  });

  it("rejects files exceeding scope size limit", async () => {
    await expect(
      createPresignedUploadUrl(
        {
          condominiumId: CONDO_ID,
          scope: "classified",
          contentType: "image/jpeg",
          sizeBytes: 6 * 1024 * 1024,
        },
        { config: TEST_R2_CONFIG },
      ),
    ).rejects.toThrow(ZodError);
  });

  it("extracts tenant-scoped keys and blocks cross-tenant deletion", async () => {
    const validUrl = `https://cdn.condohub.test/condominiums/${CONDO_ID}/garage-map/map-1.webp`;
    const otherCondoUrl =
      "https://cdn.condohub.test/condominiums/99999999-9999-4999-8999-999999999999/garage-map/map-1.webp";

    expect(
      extractTenantObjectKey({
        publicUrl: validUrl,
        publicBaseUrl: TEST_R2_CONFIG.R2_PUBLIC_BASE_URL,
        condominiumId: CONDO_ID,
      }),
    ).toBe(`condominiums/${CONDO_ID}/garage-map/map-1.webp`);

    expect(
      extractTenantObjectKey({
        publicUrl: otherCondoUrl,
        publicBaseUrl: TEST_R2_CONFIG.R2_PUBLIC_BASE_URL,
        condominiumId: CONDO_ID,
      }),
    ).toBeNull();

    const deletedKeys: string[] = [];
    const deleted = await deleteR2ObjectByPublicUrl(
      { publicUrl: validUrl, condominiumId: CONDO_ID },
      {
        config: TEST_R2_CONFIG,
        deleteFn: async (cmd) => {
          if (cmd.input.Key) deletedKeys.push(cmd.input.Key);
        },
      },
    );
    expect(deleted).toBe(true);
    expect(deletedKeys).toEqual([
      `condominiums/${CONDO_ID}/garage-map/map-1.webp`,
    ]);

    const blocked = await deleteR2ObjectByPublicUrl(
      { publicUrl: otherCondoUrl, condominiumId: CONDO_ID },
      {
        config: TEST_R2_CONFIG,
        deleteFn: async (cmd) => {
          if (cmd.input.Key) deletedKeys.push(cmd.input.Key);
        },
      },
    );
    expect(blocked).toBe(false);
    expect(deletedKeys).toHaveLength(1);
  });
});
