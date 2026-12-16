import { z } from "zod";
import type {
  MembershipRole,
  MembershipStatus,
} from "@/generated/prisma/client";

export const requestMembershipInputSchema = z.object({
  condominiumSlug: z
    .string()
    .trim()
    .min(2, "Condomínio inválido.")
    .max(80)
    .transform((v) => v.toLowerCase()),
  block: z
    .string()
    .trim()
    .min(1, "Informe o bloco ou torre.")
    .max(30, "Bloco/torre muito longo."),
  unit: z
    .string()
    .trim()
    .min(1, "Informe o número do apartamento ou casa.")
    .max(20, "Unidade muito longa."),
  whatsapp: z
    .string()
    .trim()
    .transform((v) => (v.length === 0 ? undefined : v))
    .pipe(
      z
        .string()
        .min(10, "Informe um WhatsApp válido com DDD.")
        .max(25, "Número de WhatsApp inválido.")
        .optional(),
    )
    .optional(),
});

export const reviewMembershipInputSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
});

export const listMembershipsQuerySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

export type RequestMembershipInput = z.infer<
  typeof requestMembershipInputSchema
>;
export type ReviewMembershipInput = z.infer<typeof reviewMembershipInputSchema>;
export type ListMembershipsQuery = z.infer<typeof listMembershipsQuerySchema>;

export interface CondominiumPublicDto {
  id: string;
  name: string;
  slug: string;
  cep: string;
  address: string;
}

export interface MembershipDetailDto {
  id: string;
  userId: string;
  condominiumId: string;
  condominiumName: string;
  condominiumSlug: string;
  block: string;
  unit: string;
  role: MembershipRole;
  status: MembershipStatus;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    whatsappMasked: string;
  };
}
