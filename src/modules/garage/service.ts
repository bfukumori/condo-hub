import { AppError } from "@/shared/http/errors";
import {
  type ApprovedMembershipContext,
  assertActorHasWhatsapp,
  type CondominiumAdminContext,
} from "@/shared/security/guards";
import { deleteR2ObjectByPublicUrl } from "@/shared/storage/r2";
import { createGarageRepository, type GarageRepository } from "./repository";
import {
  acceptGarageLoanInputSchema,
  type CancelledGarageLoanResult,
  createGarageListingInputSchema,
  createGarageMapInputSchema,
  type GarageListingDto,
  type GarageMapDto,
  listGarageListingsQuerySchema,
  updateGarageListingInputSchema,
} from "./schema";

export function createGarageService(
  repo?: GarageRepository,
  nowFn: () => Date = () => new Date(),
) {
  const getRepo = () => repo ?? createGarageRepository();

  return {
    async listMaps(params: {
      actor: ApprovedMembershipContext;
    }): Promise<GarageMapDto[]> {
      return getRepo().listMapsByCondominium(params.actor.condominiumId);
    },

    async createMap(params: {
      actor: CondominiumAdminContext;
      input: unknown;
    }): Promise<GarageMapDto> {
      const parsed = createGarageMapInputSchema.parse(params.input);
      return getRepo().createMap({
        condominiumId: params.actor.condominiumId,
        floorName: parsed.floorName,
        imageUrl: parsed.imageUrl,
      });
    },

    async deleteMap(params: {
      actor: CondominiumAdminContext;
      mapId: string;
    }): Promise<void> {
      const repository = getRepo();
      const existing = await repository.findMapByIdInCondominium({
        mapId: params.mapId,
        condominiumId: params.actor.condominiumId,
      });
      if (!existing) {
        throw new AppError(
          "GARAGE_MAP_NOT_FOUND",
          404,
          "Planta de garagem não encontrada neste condomínio.",
        );
      }

      const deleted = await repository.deleteMapInCondominium({
        mapId: params.mapId,
        condominiumId: params.actor.condominiumId,
      });
      if (!deleted) {
        throw new AppError(
          "GARAGE_MAP_NOT_FOUND",
          404,
          "Planta de garagem não encontrada neste condomínio.",
        );
      }

      await deleteR2ObjectByPublicUrl({
        publicUrl: existing.imageUrl,
        condominiumId: params.actor.condominiumId,
      }).catch(() => false);
    },

    async createListing(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<GarageListingDto> {
      assertActorHasWhatsapp(params.actor);
      const parsed = createGarageListingInputSchema.parse(params.input);

      return getRepo().createListing({
        condominiumId: params.actor.condominiumId,
        requesterId: params.actor.user.id,
        title: parsed.title,
        availabilityText: parsed.availabilityText,
        notes: parsed.notes ?? null,
        endsAt: parsed.endsAt ? new Date(parsed.endsAt) : null,
      });
    },

    async syncExpiredLoans(params: {
      actor: ApprovedMembershipContext;
    }): Promise<number> {
      return getRepo().completeExpiredLoans({
        condominiumId: params.actor.condominiumId,
        now: nowFn(),
      });
    },

    async listBoardLoans(params: {
      actor: ApprovedMembershipContext;
      query?: unknown;
    }): Promise<GarageListingDto[]> {
      const parsed = listGarageListingsQuerySchema.parse(params.query ?? {});
      const repository = getRepo();
      await repository.completeExpiredLoans({
        condominiumId: params.actor.condominiumId,
        now: nowFn(),
      });
      return repository.listVisibleBoardLoans({
        condominiumId: params.actor.condominiumId,
        viewerUserId: params.actor.user.id,
        mapId: parsed.mapId,
      });
    },

    async listMyLoans(params: {
      actor: ApprovedMembershipContext;
    }): Promise<GarageListingDto[]> {
      const repository = getRepo();
      await repository.completeExpiredLoans({
        condominiumId: params.actor.condominiumId,
        now: nowFn(),
      });
      return repository.listLoansByParticipant({
        condominiumId: params.actor.condominiumId,
        userId: params.actor.user.id,
      });
    },

    async updateListing(params: {
      actor: ApprovedMembershipContext;
      id: string;
      input: unknown;
    }): Promise<GarageListingDto> {
      const parsed = updateGarageListingInputSchema.parse(params.input);
      const repository = getRepo();

      const existing = await repository.findListingByIdInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
      });
      if (!existing) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Pedido de vaga não encontrado.",
        );
      }

      if (existing.requesterId !== params.actor.user.id) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "Apenas o solicitante pode editar este pedido.",
        );
      }

      if (existing.status !== "OPEN") {
        throw new AppError(
          "LOAN_NOT_OPEN",
          409,
          "Apenas pedidos em aberto podem ser editados.",
        );
      }

      const updated = await repository.updateOpenListingByRequester({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        requesterId: params.actor.user.id,
        data: {
          ...(parsed.title !== undefined ? { title: parsed.title } : {}),
          ...(parsed.availabilityText !== undefined
            ? { availabilityText: parsed.availabilityText }
            : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          ...(parsed.endsAt !== undefined
            ? { endsAt: parsed.endsAt ? new Date(parsed.endsAt) : null }
            : {}),
        },
      });

      if (!updated) {
        throw new AppError(
          "LOAN_NOT_OPEN",
          409,
          "Não foi possível editar o pedido porque ele não está mais em aberto.",
        );
      }

      return updated;
    },

    async acceptLoan(params: {
      actor: ApprovedMembershipContext;
      id: string;
      input?: unknown;
    }): Promise<GarageListingDto> {
      const parsed = acceptGarageLoanInputSchema.parse(params.input ?? {});

      return getRepo().acceptLoanAtomically({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        lenderId: params.actor.user.id,
        now: nowFn(),
        spotLabel: parsed.spotLabel ?? null,
        mapId: parsed.mapId ?? null,
        pinX: parsed.pinX ?? null,
        pinY: parsed.pinY ?? null,
      });
    },

    async cancelLoan(params: {
      actor: ApprovedMembershipContext;
      id: string;
    }): Promise<CancelledGarageLoanResult> {
      return getRepo().cancelLoanAtomically({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        actorUserId: params.actor.user.id,
        now: nowFn(),
      });
    },
  };
}
