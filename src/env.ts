import { z } from "zod";

const hex64Regex = /^[0-9a-fA-F]{64}$/;

export const databaseEnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .trim()
    .min(1, "DATABASE_URL é obrigatória.")
    .refine(
      (value) =>
        value.startsWith("postgresql://") || value.startsWith("postgres://"),
      "DATABASE_URL deve iniciar com postgresql:// ou postgres://.",
    ),
});

export const securityEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  APP_URL: z
    .url("APP_URL deve ser uma URL válida.")
    .default("http://localhost:3000"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET deve ter pelo menos 32 caracteres."),
  WHATSAPP_ENCRYPTION_KEY: z
    .string()
    .regex(
      hex64Regex,
      "WHATSAPP_ENCRYPTION_KEY deve conter exatamente 64 caracteres hexadecimais (32 bytes).",
    ),
});

export const googleOAuthEnvSchema = z.object({
  APP_URL: z
    .url("APP_URL deve ser uma URL válida.")
    .default("http://localhost:3000"),
  GOOGLE_CLIENT_ID: z.string().trim().min(1, "GOOGLE_CLIENT_ID é obrigatório."),
  GOOGLE_CLIENT_SECRET: z
    .string()
    .trim()
    .min(1, "GOOGLE_CLIENT_SECRET é obrigatório."),
});

export const r2EnvSchema = z.object({
  R2_ACCOUNT_ID: z.string().trim().min(1, "R2_ACCOUNT_ID é obrigatório."),
  R2_ACCESS_KEY_ID: z.string().trim().min(1, "R2_ACCESS_KEY_ID é obrigatório."),
  R2_SECRET_ACCESS_KEY: z
    .string()
    .trim()
    .min(1, "R2_SECRET_ACCESS_KEY é obrigatório."),
  R2_BUCKET_NAME: z.string().trim().min(1, "R2_BUCKET_NAME é obrigatório."),
  R2_PUBLIC_BASE_URL: z.url("R2_PUBLIC_BASE_URL deve ser uma URL válida."),
});

export const webPushEnvSchema = z.object({
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().trim().min(1),
  VAPID_PRIVATE_KEY: z.string().trim().min(1),
  VAPID_SUBJECT: z
    .string()
    .trim()
    .min(1)
    .default("mailto:contato@tamagolabs.com.br"),
});

export const fullServerEnvSchema = z.object({
  ...databaseEnvSchema.shape,
  ...securityEnvSchema.shape,
  ...googleOAuthEnvSchema.shape,
  ...r2EnvSchema.shape,
});

export type DatabaseEnv = z.infer<typeof databaseEnvSchema>;
export type SecurityEnv = z.infer<typeof securityEnvSchema>;
export type GoogleOAuthEnv = z.infer<typeof googleOAuthEnvSchema>;
export type R2Env = z.infer<typeof r2EnvSchema>;
export type FullServerEnv = z.infer<typeof fullServerEnvSchema>;

export function parseServerEnv(
  rawEnv: NodeJS.ProcessEnv = process.env,
): FullServerEnv {
  return fullServerEnvSchema.parse(rawEnv);
}

export function getDatabaseEnv(
  rawEnv: NodeJS.ProcessEnv = process.env,
): DatabaseEnv {
  return databaseEnvSchema.parse(rawEnv);
}

export function getSecurityEnv(
  rawEnv: NodeJS.ProcessEnv = process.env,
): SecurityEnv {
  return securityEnvSchema.parse(rawEnv);
}

export function getGoogleOAuthEnv(
  rawEnv: NodeJS.ProcessEnv = process.env,
): GoogleOAuthEnv {
  return googleOAuthEnvSchema.parse(rawEnv);
}

export function getR2Env(rawEnv: NodeJS.ProcessEnv = process.env): R2Env {
  return r2EnvSchema.parse(rawEnv);
}

export interface WebPushEnv {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export function getWebPushEnv(
  rawEnv: NodeJS.ProcessEnv = process.env,
): WebPushEnv | null {
  const parsed = webPushEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    return null;
  }
  return {
    publicKey: parsed.data.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    privateKey: parsed.data.VAPID_PRIVATE_KEY,
    subject: parsed.data.VAPID_SUBJECT,
  };
}

export function getSuperAdminEmails(
  rawEnv: NodeJS.ProcessEnv = process.env,
): string[] {
  const raw = rawEnv.SUPER_ADMIN_EMAILS;
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);
}
