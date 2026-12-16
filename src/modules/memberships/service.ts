import { AppError } from "@/shared/http/errors";
import type { CondominiumAdminContext } from "@/shared/security/guards";
import { encryptWhatsapp, maskWhatsapp } from "@/shared/security/whatsapp";
import {
  createMembershipsRepository,
  type MembershipsRepository,
} from "./repository";
import {
  type CondominiumPublicDto,
  listMembershipsQuerySchema,
  type MembershipDetailDto,
  requestMembershipInputSchema,
  reviewMembershipInputSchema,
} from "./schema";

export function createMembershipsService(
  repo?: MembershipsRepository,
  encryptionKey?: string,
) {
  const getRepo = () => repo ?? createMembershipsRepository();

  return {
    async listActiveCondominiums(): Promise<CondominiumPublicDto[]> {
      return getRepo().listActiveCondominiums();
    },

    async getCondominiumBySlug(slug: string): Promise<CondominiumPublicDto> {
      const normalizedSlug = slug.trim().toLowerCase();
      const condominium =
        await getRepo().findActiveCondominiumBySlug(normalizedSlug);
      if (!condominium) {
        throw new AppError(
          "CONDOMINIUM_NOT_FOUND",
          404,
          "Condomínio não encontrado.",
        );
      }
      return condominium;
    },

    async requestMembership(params: {
      userId: string;
      input: unknown;
    }): Promise<MembershipDetailDto> {
      const parsed = requestMembershipInputSchema.parse(params.input);
      const repository = getRepo();

      const condominium = await repository.findActiveCondominiumBySlug(
        parsed.condominiumSlug,
      );
      if (!condominium) {
        throw new AppError(
          "CONDOMINIUM_NOT_FOUND",
          404,
          "Condomínio não encontrado.",
        );
      }

      const existing = await repository.findMembershipByUserAndCondominium(
        params.userId,
        condominium.id,
      );

      if (existing?.status === "APPROVED") {
        throw new AppError(
          "MEMBERSHIP_ALREADY_APPROVED",
          409,
          "Você já possui vínculo aprovado neste condomínio.",
        );
      }

      if (existing?.status === "PENDING") {
        throw new AppError(
          "MEMBERSHIP_ALREADY_PENDING",
          409,
          "Sua solicitação neste condomínio já está em análise.",
        );
      }

      let whatsappEncrypted: string | undefined;
      let whatsappMasked: string | undefined;

      if (parsed.whatsapp) {
        whatsappEncrypted = encryptWhatsapp(parsed.whatsapp, encryptionKey);
        whatsappMasked = maskWhatsapp(parsed.whatsapp);
      } else {
        const hasWhatsapp = await repository.findUserHasWhatsapp(params.userId);
        if (!hasWhatsapp) {
          throw new AppError(
            "VALIDATION_ERROR",
            400,
            "Informe um WhatsApp válido com DDD.",
          );
        }
      }

      return repository.createOrResubmitPendingMembership({
        userId: params.userId,
        condominiumId: condominium.id,
        block: parsed.block,
        unit: parsed.unit,
        whatsappEncrypted,
        whatsappMasked,
      });
    },

    async listUserMemberships(userId: string): Promise<MembershipDetailDto[]> {
      return getRepo().listMembershipsByUser(userId);
    },

    async listCondominiumMemberships(params: {
      actor: CondominiumAdminContext;
      query: unknown;
    }): Promise<MembershipDetailDto[]> {
      const parsedQuery = listMembershipsQuerySchema.parse(params.query ?? {});
      return getRepo().listMembershipsByCondominium({
        condominiumId: params.actor.condominiumId,
        status: parsedQuery.status,
      });
    },

    async reviewCondominiumMembership(params: {
      actor: CondominiumAdminContext;
      membershipId: string;
      input: unknown;
    }): Promise<MembershipDetailDto> {
      const parsed = reviewMembershipInputSchema.parse(params.input);
      const repository = getRepo();

      const target = await repository.findMembershipByIdInCondominium({
        membershipId: params.membershipId,
        condominiumId: params.actor.condominiumId,
      });

      if (!target) {
        throw new AppError(
          "MEMBERSHIP_NOT_FOUND",
          404,
          "Solicitação de vínculo não encontrada neste condomínio.",
        );
      }

      if (target.id === params.actor.membership.id) {
        throw new AppError(
          "CANNOT_REVIEW_OWN_MEMBERSHIP",
          400,
          "Você não pode alterar o status do seu próprio vínculo.",
        );
      }

      const nextStatus = parsed.action === "APPROVE" ? "APPROVED" : "REJECTED";
      const updated = await repository.updateMembershipStatusInCondominium({
        membershipId: target.id,
        condominiumId: params.actor.condominiumId,
        status: nextStatus,
      });

      if (!updated) {
        throw new AppError(
          "MEMBERSHIP_NOT_FOUND",
          404,
          "Solicitação de vínculo não encontrada neste condomínio.",
        );
      }

      return updated;
    },
  };
}
