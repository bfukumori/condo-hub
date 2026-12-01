import { AppError } from "@/shared/http/errors";
import {
  type ApprovedMembershipContext,
  assertActorHasWhatsapp,
  type CondominiumAdminContext,
} from "@/shared/security/guards";
import { deleteR2ObjectByPublicUrl } from "@/shared/storage/r2";
import { createGarageRepository, type GarageRepository } from "./repository";
import {
  createGarageListingInputSchema,
  createGarageMapInputSchema,
  type GarageListingDto,
  type GarageMapDto,
  listGarageListingsQuerySchema,
  updateGarageListingInputSchema,
  updateGarageListingStatusSchema,
} from "./schema";

export function createGarageService(repo?: GarageRepository) {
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
      const repository = getRepo();

      if (parsed.mapId) {
        const map = await repository.findMapByIdInCondominium({
          mapId: parsed.mapId,
          condominiumId: params.actor.condominiumId,
        });
        if (!map) {
          throw new AppError(
            "GARAGE_MAP_NOT_FOUND",
            404,
            "Planta de pavimento não encontrada neste condomínio.",
          );
        }
      }

      const normalizedPrice =
        parsed.type === "LOAN" ? 0 : (parsed.priceCents ?? null);

      return repository.createListing({
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        mapId: parsed.mapId ?? null,
        type: parsed.type,
        title: parsed.title,
        priceCents: normalizedPrice,
        availabilityText: parsed.availabilityText,
        notes: parsed.notes ?? null,
        pinX: parsed.pinX ?? null,
        pinY: parsed.pinY ?? null,
      });
    },

    async listActiveListings(params: {
      actor: ApprovedMembershipContext;
      query?: unknown;
    }): Promise<GarageListingDto[]> {
      const parsed = listGarageListingsQuerySchema.parse(params.query ?? {});
      return getRepo().listActiveListingsByCondominium({
        condominiumId: params.actor.condominiumId,
        type: parsed.type,
        mapId: parsed.mapId,
      });
    },

    async listMyListings(params: {
      actor: ApprovedMembershipContext;
    }): Promise<GarageListingDto[]> {
      return getRepo().listByAuthorInCondominium({
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
      });
    },

    async updateListingStatus(params: {
      actor: ApprovedMembershipContext;
      id: string;
      input: unknown;
    }): Promise<GarageListingDto> {
      const parsed = updateGarageListingStatusSchema.parse(params.input);
      const repository = getRepo();

      const existing = await repository.findListingByIdInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
      });
      if (!existing) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Anúncio de vaga não encontrado.",
        );
      }

      if (existing.authorId !== params.actor.user.id) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "Apenas o autor pode alterar o status deste anúncio.",
        );
      }

      const updated = await repository.updateListingStatusByAuthorInCondominium(
        {
          id: params.id,
          condominiumId: params.actor.condominiumId,
          authorId: params.actor.user.id,
          status: parsed.status,
        },
      );

      if (!updated) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Anúncio de vaga não encontrado.",
        );
      }

      return updated;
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
          "Anúncio de vaga não encontrado.",
        );
      }

      if (existing.authorId !== params.actor.user.id) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "Apenas o autor pode editar este anúncio.",
        );
      }

      if (
        (existing.type === "MONTHLY" || existing.type === "DAILY") &&
        parsed.priceCents !== undefined &&
        (parsed.priceCents === null || parsed.priceCents <= 0)
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          400,
          "Aluguel mensal ou diário exige valor maior que zero.",
        );
      }

      if (
        existing.type === "LOAN" &&
        parsed.priceCents !== undefined &&
        parsed.priceCents !== null &&
        parsed.priceCents !== 0
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          400,
          "Empréstimo gratuito não deve possuir valor cobrado.",
        );
      }

      const updated = await repository.updateListingByAuthorInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        data: parsed,
      });

      if (!updated) {
        throw new AppError(
          "GARAGE_LISTING_NOT_FOUND",
          404,
          "Anúncio de vaga não encontrado.",
        );
      }

      return updated;
    },
  };
}
