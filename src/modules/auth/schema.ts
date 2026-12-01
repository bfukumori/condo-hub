import { z } from "zod";
import type { SafeMembership, SafeUser } from "@/shared/security/guards";

export const registerInputSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Informe seu nome completo.")
    .max(120, "Nome muito longo."),
  email: z
    .email("Informe um e-mail válido.")
    .transform((v) => v.toLowerCase().trim()),
  password: z
    .string()
    .min(8, "A senha deve ter pelo menos 8 caracteres.")
    .max(128, "Senha muito longa."),
  whatsapp: z
    .string()
    .trim()
    .min(10, "Informe seu WhatsApp com DDD.")
    .max(25, "Número de WhatsApp muito longo."),
});

export const updateWhatsappInputSchema = z.object({
  whatsapp: z
    .string()
    .trim()
    .min(10, "Informe seu WhatsApp com DDD.")
    .max(25, "Número de WhatsApp muito longo."),
});

export const loginInputSchema = z.object({
  email: z
    .email("Informe um e-mail válido.")
    .transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1, "Informe sua senha.").max(128),
});

export const googleUserInfoSchema = z.object({
  sub: z.string().min(1),
  email: z.email().transform((v) => v.toLowerCase().trim()),
  email_verified: z.boolean().default(false),
  name: z.string().trim().min(1).default("Morador"),
});

export type RegisterInput = z.infer<typeof registerInputSchema>;
export type LoginInput = z.infer<typeof loginInputSchema>;
export type GoogleUserInfo = z.infer<typeof googleUserInfoSchema>;
export type UpdateWhatsappInput = z.infer<typeof updateWhatsappInputSchema>;

export interface AuthSessionResult {
  user: SafeUser;
  memberships: SafeMembership[];
  activeCondominiumId?: string;
}
