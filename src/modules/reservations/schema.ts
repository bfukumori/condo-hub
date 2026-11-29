import { z } from "zod";
import type {
  ListingStatus,
  ReservationStatus,
  ReservationTargetType,
} from "@/generated/prisma/client";

export const createReservationInputSchema = z.object({
  targetType: z.enum(["GARAGE", "CLASSIFIED"]),
  targetId: z.uuid("Identificador do anúncio inválido."),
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
