import { AppError } from "@/shared/http/errors";
import {
  type ApprovedMembershipContext,
  assertActorHasWhatsapp,
} from "@/shared/security/guards";
import {
  createServicesRepository,
  type ServicesRepository,
} from "./repository";
import {
  createServicePostInputSchema,
  listServicePostsQuerySchema,
  type ServicePostDto,
  updateServicePostInputSchema,
  updateServicePostStatusSchema,
} from "./schema";

export function createServicesService(repo?: ServicesRepository) {
  const getRepo = () => repo ?? createServicesRepository();

  return {
    async createPost(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<ServicePostDto> {
      assertActorHasWhatsapp(params.actor);
      const parsed = createServicePostInputSchema.parse(params.input);

      return getRepo().create({
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        direction: parsed.direction,
        category: parsed.category,
        title: parsed.title,
        description: parsed.description,
        availability:
          parsed.availability && parsed.availability.length > 0
            ? parsed.availability
            : null,
        priceCents:
          parsed.priceCents && parsed.priceCents > 0 ? parsed.priceCents : null,
      });
    },

    async listActivePosts(params: {
      actor: ApprovedMembershipContext;
      query?: unknown;
    }): Promise<ServicePostDto[]> {
      const parsed = listServicePostsQuerySchema.parse(params.query ?? {});
      const search =
        parsed.search && parsed.search.length > 0 ? parsed.search : undefined;

      return getRepo().listActiveByCondominium({
        condominiumId: params.actor.condominiumId,
        direction: parsed.direction,
        category: parsed.category,
        search,
      });
    },

    async listMyPosts(params: {
      actor: ApprovedMembershipContext;
    }): Promise<ServicePostDto[]> {
      return getRepo().listByAuthorInCondominium({
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
      });
    },

    async updatePostStatus(params: {
      actor: ApprovedMembershipContext;
      id: string;
      input: unknown;
    }): Promise<ServicePostDto> {
      const parsed = updateServicePostStatusSchema.parse(params.input);
      const repository = getRepo();

      const existing = await repository.findByIdInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
      });

      if (!existing) {
        throw new AppError(
          "SERVICE_POST_NOT_FOUND",
          404,
          "Publicação de serviço não encontrada.",
        );
      }

      if (existing.authorId !== params.actor.user.id) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "Apenas o autor pode alterar o status deste serviço.",
        );
      }

      const updated = await repository.updateStatusByAuthorInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        status: parsed.status,
      });

      if (!updated) {
        throw new AppError(
          "SERVICE_POST_NOT_FOUND",
          404,
          "Publicação de serviço não encontrada.",
        );
      }

      return updated;
    },

    async updatePost(params: {
      actor: ApprovedMembershipContext;
      id: string;
      input: unknown;
    }): Promise<ServicePostDto> {
      const parsed = updateServicePostInputSchema.parse(params.input);
      const repository = getRepo();

      const existing = await repository.findByIdInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
      });

      if (!existing) {
        throw new AppError(
          "SERVICE_POST_NOT_FOUND",
          404,
          "Publicação de serviço não encontrada.",
        );
      }

      if (existing.authorId !== params.actor.user.id) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "Apenas o autor pode editar este serviço.",
        );
      }

      const normalizedData = {
        ...parsed,
        ...(parsed.priceCents !== undefined
          ? {
              priceCents:
                parsed.priceCents && parsed.priceCents > 0
                  ? parsed.priceCents
                  : null,
            }
          : {}),
      };

      const updated = await repository.updatePostByAuthorInCondominium({
        id: params.id,
        condominiumId: params.actor.condominiumId,
        authorId: params.actor.user.id,
        data: normalizedData,
      });

      if (!updated) {
        throw new AppError(
          "SERVICE_POST_NOT_FOUND",
          404,
          "Publicação de serviço não encontrada.",
        );
      }

      return updated;
    },
  };
}
