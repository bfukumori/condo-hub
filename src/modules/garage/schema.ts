import { z } from "zod";
import type { GarageLoanStatus } from "@/generated/prisma/client";

export const normalizedCoordSchema = z
  .number()
  .min(0, "Coordenada deve estar entre 0 e 1.")
  .max(1, "Coordenada deve estar entre 0 e 1.");

export const createGarageMapInputSchema = z.object({
  floorName: z
    .string()
    .trim()
    .min(2, "Informe o nome do pavimento (ex: Subsolo 1).")
    .max(60, "Nome do pavimento muito longo."),
  imageUrl: z.url("URL da imagem da planta inválida."),
});

export const createGarageListingInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Informe um título com pelo menos 3 caracteres.")
    .max(120, "Título muito longo."),
  availabilityText: z
    .string()
    .trim()
    .min(2, "Informe a disponibilidade da vaga.")
    .max(120, "Texto de disponibilidade muito longo."),
  notes: z
    .string()
    .trim()
    .max(1000, "Observações muito longas.")
    .nullable()
    .optional(),
  endsAt: z.iso.datetime({ offset: true }).nullable().optional(),
});

export const updateGarageListingInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Informe um título com pelo menos 3 caracteres.")
    .max(120, "Título muito longo.")
    .optional(),
  availabilityText: z
    .string()
    .trim()
    .min(2, "Informe a disponibilidade da vaga.")
    .max(120, "Texto de disponibilidade muito longo.")
    .optional(),
  notes: z
    .string()
    .trim()
    .max(1000, "Observações muito longas.")
    .nullable()
    .optional(),
  endsAt: z.iso.datetime({ offset: true }).nullable().optional(),
});

export const acceptGarageLoanInputSchema = z
  .object({
    spotLabel: z
      .string()
      .trim()
      .max(100, "Identificação da vaga muito longa.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    mapId: z.uuid("Identificador da planta inválido.").nullable().optional(),
    pinX: normalizedCoordSchema.nullable().optional(),
    pinY: normalizedCoordSchema.nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const hasMap = value.mapId !== undefined && value.mapId !== null;
    const hasPinX = value.pinX !== undefined && value.pinX !== null;
    const hasPinY = value.pinY !== undefined && value.pinY !== null;

    if (hasMap && (!hasPinX || !hasPinY)) {
      ctx.addIssue({
        code: "custom",
        path: ["pinX"],
        message: "Toque na planta para marcar a posição da vaga.",
      });
    }

    if (!hasMap && (hasPinX || hasPinY)) {
      ctx.addIssue({
        code: "custom",
        path: ["mapId"],
        message: "Selecione o pavimento correspondente ao pino marcado.",
      });
    }
  });

export const listGarageListingsQuerySchema = z.object({
  mapId: z.uuid("Identificador da planta inválido.").optional(),
});

export type CreateGarageMapInput = z.infer<typeof createGarageMapInputSchema>;
export type CreateGarageListingInput = z.infer<
  typeof createGarageListingInputSchema
>;
export type UpdateGarageListingInput = z.infer<
  typeof updateGarageListingInputSchema
>;
export type AcceptGarageLoanInput = z.infer<typeof acceptGarageLoanInputSchema>;
export type ListGarageListingsQuery = z.infer<
  typeof listGarageListingsQuerySchema
>;

export interface GarageMapDto {
  id: string;
  condominiumId: string;
  floorName: string;
  imageUrl: string;
  createdAt: string;
}

export interface GarageParticipantDto {
  id: string;
  firstName: string;
  block: string;
  unit: string;
  whatsappMasked: string;
}

export interface GarageListingDto {
  id: string;
  condominiumId: string;
  requesterId: string;
  lenderId: string | null;
  mapId: string | null;
  floorName: string | null;
  title: string;
  availabilityText: string;
  notes: string | null;
  spotLabel: string | null;
  pinX: number | null;
  pinY: number | null;
  status: GarageLoanStatus;
  acceptedAt: string | null;
  endsAt: string | null;
  createdAt: string;
  requester: GarageParticipantDto;
  lender: GarageParticipantDto | null;
}

export interface CancelledGarageLoanResult {
  listing: GarageListingDto;
  previousLenderId: string | null;
  previousLender: GarageParticipantDto | null;
  reopenedForNeighbors: boolean;
}
