import { z } from "zod";
import type {
  GarageListingType,
  ListingStatus,
  ReservationStatus,
} from "@/generated/prisma/client";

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

export const createGarageListingInputSchema = z
  .object({
    type: z.enum(["MONTHLY", "DAILY", "LOAN", "REQUEST"]).default("REQUEST"),
    title: z
      .string()
      .trim()
      .min(3, "Informe um título com pelo menos 3 caracteres.")
      .max(120, "Título muito longo."),
    priceCents: z
      .number()
      .int("O valor deve ser inteiro em centavos.")
      .nonnegative("O valor não pode ser negativo.")
      .nullable()
      .optional(),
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
    mapId: z.uuid("Identificador da planta inválido.").nullable().optional(),
    pinX: normalizedCoordSchema.nullable().optional(),
    pinY: normalizedCoordSchema.nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      (value.type === "MONTHLY" || value.type === "DAILY") &&
      (typeof value.priceCents !== "number" || value.priceCents <= 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["priceCents"],
        message: "Aluguel mensal ou diário exige valor maior que zero.",
      });
    }

    if (
      value.type === "LOAN" &&
      value.priceCents !== undefined &&
      value.priceCents !== null &&
      value.priceCents !== 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["priceCents"],
        message: "Empréstimo gratuito não deve possuir valor cobrado.",
      });
    }

    const hasMap = value.mapId !== undefined && value.mapId !== null;
    const hasPinX = value.pinX !== undefined && value.pinX !== null;
    const hasPinY = value.pinY !== undefined && value.pinY !== null;

    if (hasMap && (!hasPinX || !hasPinY)) {
      ctx.addIssue({
        code: "custom",
        path: ["pinX"],
        message: "Selecione o ponto exato da vaga na planta.",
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

export const updateGarageListingStatusSchema = z.object({
  status: z.enum(["AVAILABLE", "RESERVED", "CLOSED"]),
});

export const updateGarageListingInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Informe um título com pelo menos 3 caracteres.")
    .max(120, "Título muito longo.")
    .optional(),
  priceCents: z
    .number()
    .int("O valor deve ser inteiro em centavos.")
    .nonnegative("O valor não pode ser negativo.")
    .nullable()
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
  status: z.enum(["AVAILABLE", "RESERVED", "CLOSED"]).optional(),
});

export const listGarageListingsQuerySchema = z.object({
  type: z.enum(["MONTHLY", "DAILY", "LOAN", "REQUEST"]).optional(),
  mapId: z.uuid("Identificador da planta inválido.").optional(),
});

export type CreateGarageMapInput = z.infer<typeof createGarageMapInputSchema>;
export type CreateGarageListingInput = z.infer<
  typeof createGarageListingInputSchema
>;
export type UpdateGarageListingStatusInput = z.infer<
  typeof updateGarageListingStatusSchema
>;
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

export interface GarageAuthorDto {
  id: string;
  firstName: string;
  block: string;
  unit: string;
  whatsappMasked: string;
}

export interface GarageActiveOfferDto {
  reservationId: string;
  status: ReservationStatus;
  lenderId: string;
  lenderFirstName: string;
  lenderBlock: string;
  lenderUnit: string;
  lenderWhatsappMasked: string;
}

export interface GarageListingDto {
  id: string;
  condominiumId: string;
  authorId: string;
  mapId: string | null;
  floorName: string | null;
  type: GarageListingType;
  title: string;
  priceCents: number | null;
  availabilityText: string;
  notes: string | null;
  pinX: number | null;
  pinY: number | null;
  status: ListingStatus;
  createdAt: string;
  author: GarageAuthorDto;
  activeOffer?: GarageActiveOfferDto | null;
}
