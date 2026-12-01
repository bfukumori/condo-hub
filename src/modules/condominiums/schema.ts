import { z } from "zod";
import type { BrandConfig } from "@/shared/theme/brand-config";

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const cepRegex = /^\d{5}-?\d{3}$/;
const hexColorRegex = /^#[0-9a-fA-F]{6}$/;

export const createCondominiumInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Informe o nome do condomínio (mínimo 3 caracteres).")
    .max(120, "Nome muito longo."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Slug deve ter pelo menos 3 caracteres.")
    .max(80, "Slug muito longo.")
    .regex(
      slugRegex,
      "Slug deve conter apenas letras minúsculas, números e hífens.",
    ),
  cep: z
    .string()
    .trim()
    .regex(cepRegex, "CEP inválido. Use o formato 00000-000 ou 00000000."),
  address: z
    .string()
    .trim()
    .min(5, "Informe o endereço completo.")
    .max(240, "Endereço muito longo."),
  primaryColor: z
    .string()
    .regex(hexColorRegex, "Cor primária deve estar no formato #RRGGBB.")
    .optional(),
  accentColor: z
    .string()
    .regex(hexColorRegex, "Cor secundária deve estar no formato #RRGGBB.")
    .optional(),
  displayName: z.string().trim().min(1).max(80).optional(),
  assignSelfAsAdmin: z.boolean().default(true),
  adminBlock: z.string().trim().min(1).max(40).optional(),
  adminUnit: z.string().trim().min(1).max(40).optional(),
  adminWhatsapp: z
    .string()
    .trim()
    .min(10, "Informe um WhatsApp válido com DDD.")
    .max(25, "Número de WhatsApp muito longo.")
    .optional(),
});

export const updateCondominiumInputSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  cep: z.string().trim().regex(cepRegex, "CEP inválido.").optional(),
  address: z.string().trim().min(5).max(240).optional(),
  isActive: z.boolean().optional(),
  primaryColor: z
    .string()
    .regex(hexColorRegex, "Cor primária inválida.")
    .optional(),
  accentColor: z
    .string()
    .regex(hexColorRegex, "Cor secundária inválida.")
    .optional(),
  displayName: z.string().trim().max(80).nullable().optional(),
});

export type CreateCondominiumInput = z.infer<
  typeof createCondominiumInputSchema
>;
export type UpdateCondominiumInput = z.infer<
  typeof updateCondominiumInputSchema
>;

export interface CondominiumAdminDto {
  id: string;
  name: string;
  slug: string;
  cep: string;
  address: string;
  isActive: boolean;
  brandConfig: BrandConfig;
  createdAt: string;
  membersCount: number;
  pendingCount: number;
}
