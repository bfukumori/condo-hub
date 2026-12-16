import type { ApprovedMembershipContext } from "@/shared/security/guards";
import {
  createReservationsRepository,
  type ReservationsRepository,
} from "./repository";
import {
  createReservationInputSchema,
  type ReservationDetailDto,
  type UserReservationsDto,
  updateReservationInputSchema,
} from "./schema";

export function createReservationsService(
  repo?: ReservationsRepository,
  nowFn: () => Date = () => new Date(),
) {
  const getRepo = () => repo ?? createReservationsRepository();

  return {
    async createReservation(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<ReservationDetailDto> {
      const parsed = createReservationInputSchema.parse(params.input);

      return getRepo().createAtomicReservation({
        condominiumId: params.actor.condominiumId,
        targetType: parsed.targetType,
        targetId: parsed.targetId,
        requesterId: params.actor.user.id,
        now: nowFn(),
        mapId: parsed.mapId ?? null,
        pinX: parsed.pinX ?? null,
        pinY: parsed.pinY ?? null,
      });
    },

    async reviewReservation(params: {
      actor: ApprovedMembershipContext;
      reservationId: string;
      input: unknown;
    }): Promise<ReservationDetailDto> {
      const parsed = updateReservationInputSchema.parse(params.input);

      return getRepo().updateAtomicReservationStatus({
        reservationId: params.reservationId,
        condominiumId: params.actor.condominiumId,
        actorUserId: params.actor.user.id,
        action: parsed.action,
        completeListing: parsed.completeListing,
      });
    },

    async listMyReservations(params: {
      actor: ApprovedMembershipContext;
    }): Promise<UserReservationsDto> {
      return getRepo().listForUserInCondominium({
        condominiumId: params.actor.condominiumId,
        userId: params.actor.user.id,
      });
    },
  };
}
