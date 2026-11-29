import { z } from "zod";

const hexColorRegex = /^#[0-9a-fA-F]{6}$/;

export const brandConfigSchema = z.object({
  primaryColor: z.string().regex(hexColorRegex).default("#0f766e"),
  accentColor: z.string().regex(hexColorRegex).default("#0d9488"),
  displayName: z.string().trim().min(1).max(80).optional(),
  logoUrl: z.url().optional(),
});

export type BrandConfig = z.infer<typeof brandConfigSchema>;

export const DEFAULT_BRAND_CONFIG: BrandConfig = {
  primaryColor: "#0f766e",
  accentColor: "#0d9488",
};

export function parseBrandConfig(raw: unknown): BrandConfig {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_BRAND_CONFIG;
  }
  const parsed = brandConfigSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_BRAND_CONFIG;
}
