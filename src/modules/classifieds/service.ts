import { AppError } from "@/shared/http/errors";
import {
  type ApprovedMembershipContext,
  assertActorHasWhatsapp,
} from "@/shared/security/guards";
import {
  type ClassifiedsRepository,
  createClassifiedsRepository,
} from "./repository";
import {
  CLASSIFIED_EXPIRATION_DAYS,
  type ClassifiedItemDto,
  createClassifiedInputSchema,
  listClassifiedsQuerySchema,
  updateClassifiedInputSchema,
} from "./schema";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function computeClassifiedExpiresAt(now: Date): Date {
  return new Date(now.getTime() + CLASSIFIED_EXPIRATION_DAYS * MS_PER_DAY);
}

export function createClassifiedsService(
  repo?: ClassifiedsRepository,
  nowFn: () => Date = () => new Date(),
) {
  const getRepo = () => repo ?? createClassifiedsRepository();

  return {
    async createClassified(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<ClassifiedItemDto> {
      assertActorHasWhatsapp(params.actor);
      const parsed = createClassifiedInputSchema.parse(params.input);
      const now = nowFn();

      return getRepo().create({
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        kind: parsed.kind,
        title: parsed.title,
        description: parsed.description,
        condition: parsed.condition,
        priceCents: parsed.kind === "DONATION" ? 0 : parsed.priceCents,
        photos: parsed.photos,
        expiresAt: computeClassifiedExpiresAt(now),
        now,
      });
    },

    async listActiveClassifieds(params: {
      actor: ApprovedMembershipContext;
      query?: unknown;
    }): Promise<ClassifiedItemDto[]> {
      const parsed = listClassifiedsQuerySchema.parse(params.query ?? {});
      const search =
        parsed.search && parsed.search.length > 0 ? parsed.search : undefined;

      return getRepo().listActiveByCondominium({
        condominiumId: params.actor.condominiumId,
        now: nowFn(),
        kind: parsed.kind,
        search,
      });
    },

    async listMyClassifieds(params: {
      actor: ApprovedMembershipContext;
    }): Promise<ClassifiedItemDto[]> {
      return getRepo().listByAuthorInCondominium({
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        now: nowFn(),
      });
    },

    async renewClassified(params: {
      actor: ApprovedMembershipContext;
      id: string;
    }): Promise<ClassifiedItemDto> {
      const now = nowFn();
      const repository = getRepo();

      const existing = await repository.findByIdInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        now,
      });

      if (!existing) {
        throw new AppError(
          "CLASSIFIED_NOT_FOUND",
          404,
          "Anúncio não encontrado.",
        );
      }

      if (existing.authorId !== params.actor.user.id) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "Apenas o autor pode renovar este anúncio.",
        );
      }

      if (existing.status === "CLOSED") {
        throw new AppError(
          "CLASSIFIED_CLOSED",
          409,
          "Anúncios encerrados não podem ser renovados.",
        );
      }

      const renewed = await repository.renewByAuthorInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        newExpiresAt: computeClassifiedExpiresAt(now),
        now,
      });

      if (!renewed) {
        throw new AppError(
          "CLASSIFIED_NOT_FOUND",
          404,
          "Anúncio não encontrado.",
        );
      }

      return renewed;
    },

    async closeClassified(params: {
      actor: ApprovedMembershipContext;
      id: string;
    }): Promise<ClassifiedItemDto> {
      const now = nowFn();
      const repository = getRepo();

      const existing = await repository.findByIdInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        now,
      });

      if (!existing) {
        throw new AppError(
          "CLASSIFIED_NOT_FOUND",
          404,
          "Anúncio não encontrado.",
        );
      }

      if (existing.authorId !== params.actor.user.id) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "Apenas o autor pode encerrar este anúncio.",
        );
      }

      const closed = await repository.closeByAuthorInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        now,
      });

      if (!closed) {
        throw new AppError(
          "CLASSIFIED_NOT_FOUND",
          404,
          "Anúncio não encontrado.",
        );
      }

      return closed;
    },

    async updateClassified(params: {
      actor: ApprovedMembershipContext;
      id: string;
      input: unknown;
    }): Promise<ClassifiedItemDto> {
      const parsed = updateClassifiedInputSchema.parse(params.input);
      const now = nowFn();
      const repository = getRepo();

      const existing = await repository.findByIdInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        now,
      });

      if (!existing) {
        throw new AppError(
          "CLASSIFIED_NOT_FOUND",
          404,
          "Anúncio não encontrado.",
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
        existing.kind === "SALE" &&
        parsed.priceCents !== undefined &&
        parsed.priceCents <= 0
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          400,
          "Itens à venda precisam ter preço maior que zero.",
        );
      }

      if (
        existing.kind === "DONATION" &&
        parsed.priceCents !== undefined &&
        parsed.priceCents !== 0
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          400,
          "Doações devem ter preço igual a zero.",
        );
      }

      const updated = await repository.updateByAuthorInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        data: parsed,
        now,
      });

      if (!updated) {
        throw new AppError(
          "CLASSIFIED_NOT_FOUND",
          404,
          "Anúncio não encontrado.",
        );
      }

      return updated;
    },
  };
}
