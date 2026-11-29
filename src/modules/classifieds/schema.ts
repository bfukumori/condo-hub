import { z } from "zod";
import type {
  ClassifiedKind,
  ItemCondition,
  ListingStatus,
} from "@/generated/prisma/client";

export const CLASSIFIED_EXPIRATION_DAYS = 15;
export const MAX_CLASSIFIED_PHOTOS = 3;

export const createClassifiedInputSchema = z
  .object({
    kind: z.enum(["SALE", "DONATION"]),
    title: z
      .string()
      .trim()
      .min(3, "Informe um título com pelo menos 3 caracteres.")
      .max(120, "Título muito longo (máximo 120 caracteres)."),
    description: z
      .string()
      .trim()
      .min(5, "Descreva o item com pelo menos 5 caracteres.")
      .max(1500, "Descrição muito longa (máximo 1500 caracteres)."),
    condition: z.enum(["NEW", "USED"]),
    priceCents: z
      .number()
      .int("O preço deve ser um número inteiro em centavos.")
      .nonnegative("O preço não pode ser negativo.")
      .default(0),
    photos: z
      .array(z.url("URL de foto inválida."))
      .max(MAX_CLASSIFIED_PHOTOS, "Máximo de 3 fotos por anúncio.")
      .default([]),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "SALE" && value.priceCents <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["priceCents"],
        message: "Itens à venda precisam ter preço maior que zero.",
      });
    }
    if (value.kind === "DONATION" && value.priceCents !== 0) {
      ctx.addIssue({
        code: "custom",
        path: ["priceCents"],
        message: "Doações devem ter preço igual a zero.",
      });
    }
  });

export const listClassifiedsQuerySchema = z.object({
  kind: z.enum(["SALE", "DONATION"]).optional(),
  search: z.string().trim().max(100).optional(),
});

export const updateClassifiedInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Informe um título com pelo menos 3 caracteres.")
    .max(120, "Título muito longo (máximo 120 caracteres).")
    .optional(),
  description: z
    .string()
    .trim()
    .min(5, "Descreva o item com pelo menos 5 caracteres.")
    .max(1500, "Descrição muito longa (máximo 1500 caracteres).")
    .optional(),
  condition: z.enum(["NEW", "USED"]).optional(),
  priceCents: z
    .number()
    .int("O preço deve ser um número inteiro em centavos.")
    .nonnegative("O preço não pode ser negativo.")
    .optional(),
});

export type CreateClassifiedInput = z.infer<typeof createClassifiedInputSchema>;
export type UpdateClassifiedInput = z.infer<typeof updateClassifiedInputSchema>;
export type ListClassifiedsQuery = z.infer<typeof listClassifiedsQuerySchema>;

export interface ClassifiedAuthorDto {
  id: string;
  firstName: string;
  block: string;
  unit: string;
  whatsappMasked: string;
}

export interface ClassifiedItemDto {
  id: string;
  condominiumId: string;
  authorId: string;
  kind: ClassifiedKind;
  title: string;
  description: string;
  condition: ItemCondition;
  priceCents: number;
  photos: string[];
  status: ListingStatus;
  expiresAt: string;
  createdAt: string;
  isExpired: boolean;
  author: ClassifiedAuthorDto;
}
