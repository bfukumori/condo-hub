import { z } from "zod";
import type {
  ServiceCategory,
  ServiceDirection,
  ServicePostStatus,
} from "@/generated/prisma/client";

export const SERVICE_DIRECTIONS = ["OFFER", "REQUEST"] as const;
export const SERVICE_CATEGORIES = [
  "MANUTENCAO",
  "AULAS",
  "ALIMENTACAO",
  "TECNOLOGIA",
  "PETS",
  "LIMPEZA",
  "SAUDE",
  "ESTETICA",
  "OUTROS",
] as const;

export const createServicePostInputSchema = z.object({
  direction: z.enum(SERVICE_DIRECTIONS),
  category: z.enum(SERVICE_CATEGORIES),
  title: z
    .string()
    .trim()
    .min(3, "Informe um título com pelo menos 3 caracteres.")
    .max(120, "Título muito longo."),
  description: z
    .string()
    .trim()
    .min(5, "Descreva o serviço com pelo menos 5 caracteres.")
    .max(1500, "Descrição muito longa."),
  availability: z
    .string()
    .trim()
    .max(120, "Texto de disponibilidade muito longo.")
    .nullable()
    .optional(),
  priceCents: z
    .number()
    .int("O valor deve ser inteiro em centavos.")
    .nonnegative("O valor não pode ser negativo.")
    .nullable()
    .optional(),
});

export const listServicePostsQuerySchema = z.object({
  direction: z.enum(SERVICE_DIRECTIONS).optional(),
  category: z.enum(SERVICE_CATEGORIES).optional(),
  search: z.string().trim().max(100).optional(),
});

export const updateServicePostStatusSchema = z.object({
  status: z.enum(["ACTIVE", "CLOSED"]),
});

export const updateServicePostInputSchema = z.object({
  category: z.enum(SERVICE_CATEGORIES).optional(),
  title: z
    .string()
    .trim()
    .min(3, "Informe um título com pelo menos 3 caracteres.")
    .max(120, "Título muito longo.")
    .optional(),
  description: z
    .string()
    .trim()
    .min(5, "Descreva o serviço com pelo menos 5 caracteres.")
    .max(1500, "Descrição muito longa.")
    .optional(),
  availability: z
    .string()
    .trim()
    .max(120, "Texto de disponibilidade muito longo.")
    .nullable()
    .optional(),
  priceCents: z
    .number()
    .int("O valor deve ser inteiro em centavos.")
    .nonnegative("O valor não pode ser negativo.")
    .nullable()
    .optional(),
  status: z.enum(["ACTIVE", "CLOSED"]).optional(),
});

export type CreateServicePostInput = z.infer<
  typeof createServicePostInputSchema
>;
export type ListServicePostsQuery = z.infer<typeof listServicePostsQuerySchema>;
export type UpdateServicePostStatusInput = z.infer<
  typeof updateServicePostStatusSchema
>;

export interface ServiceAuthorDto {
  id: string;
  firstName: string;
  block: string;
  unit: string;
  whatsappMasked: string;
}

export interface ServicePostDto {
  id: string;
  condominiumId: string;
  authorId: string;
  direction: ServiceDirection;
  category: ServiceCategory;
  title: string;
  description: string;
  availability: string | null;
  priceCents: number | null;
  status: ServicePostStatus;
  createdAt: string;
  author: ServiceAuthorDto;
}
