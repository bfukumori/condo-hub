import { z } from "zod";
import type {
  ListingStatus,
  ReservationStatus,
  ReservationTargetType,
} from "@/generated/prisma/client";

const normalizedCoordSchema = z
  .number()
  .min(0, "Coordenada deve estar entre 0 e 1.")
  .max(1, "Coordenada deve estar entre 0 e 1.");

export const createReservationInputSchema = z
  .object({
    targetType: z.enum(["GARAGE", "CLASSIFIED"]),
    targetId: z.uuid("Identificador do anúncio inválido."),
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

export const updateReservationInputSchema = z.object({
  action: z.enum(["CONFIRM", "CANCEL"]),
  completeListing: z.boolean().optional().default(false),
});

export type CreateReservationInput = z.infer<
  typeof createReservationInputSchema
>;
export type UpdateReservationInput = z.infer<
  typeof updateReservationInputSchema
>;

export interface ReservationParticipantDto {
  id: string;
  firstName: string;
  block: string;
  unit: string;
  whatsappMasked: string;
}

export interface ReservationDetailDto {
  id: string;
  condominiumId: string;
  targetType: ReservationTargetType;
  targetId: string;
  targetTitle: string;
  targetStatus: ListingStatus;
  targetMapId?: string | null;
  targetFloorName?: string | null;
  targetPinX?: number | null;
  targetPinY?: number | null;
  requesterId: string;
  ownerId: string;
  status: ReservationStatus;
  createdAt: string;
  requester: ReservationParticipantDto;
  owner: ReservationParticipantDto;
}

export interface UserReservationsDto {
  incoming: ReservationDetailDto[];
  outgoing: ReservationDetailDto[];
}
