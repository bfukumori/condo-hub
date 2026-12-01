import { AppError } from "@/shared/http/errors";
import type { AuthenticatedContext } from "@/shared/security/guards";
import {
  encryptWhatsapp,
  maskWhatsapp,
  normalizeBrazilianWhatsapp,
} from "@/shared/security/whatsapp";
import { parseBrandConfig } from "@/shared/theme/brand-config";
import {
  type CondominiumsRepository,
  createCondominiumsRepository,
} from "./repository";
import {
  type CondominiumAdminDto,
  createCondominiumInputSchema,
  updateCondominiumInputSchema,
} from "./schema";

export function createCondominiumsService(repo?: CondominiumsRepository) {
  const getRepo = () => repo ?? createCondominiumsRepository();

  return {
    async listCondominiums(): Promise<CondominiumAdminDto[]> {
      return getRepo().listAll();
    },

    async createCondominium(params: {
      actor: AuthenticatedContext;
      input: unknown;
    }): Promise<CondominiumAdminDto> {
      const parsed = createCondominiumInputSchema.parse(params.input);
      const repository = getRepo();

      const existing = await repository.findBySlug(parsed.slug);
      if (existing) {
        throw new AppError(
          "CONDOMINIUM_SLUG_EXISTS",
          409,
          "Já existe um condomínio cadastrado com este slug.",
        );
      }

      const brandConfig = parseBrandConfig({
        ...(parsed.primaryColor ? { primaryColor: parsed.primaryColor } : {}),
        ...(parsed.accentColor ? { accentColor: parsed.accentColor } : {}),
        ...(parsed.displayName ? { displayName: parsed.displayName } : {}),
      });

      let initialAdminWhatsappEncrypted: string | undefined;
      let initialAdminWhatsappMasked: string | undefined;

      if (parsed.assignSelfAsAdmin) {
        if (parsed.adminWhatsapp) {
          const normalized = normalizeBrazilianWhatsapp(parsed.adminWhatsapp);
          initialAdminWhatsappEncrypted = encryptWhatsapp(normalized);
          initialAdminWhatsappMasked = maskWhatsapp(normalized);
        } else if (params.actor.user.whatsappMasked.trim().length === 0) {
          throw new AppError(
            "WHATSAPP_REQUIRED",
            400,
            "Informe seu WhatsApp para se vincular como Admin do condomínio.",
          );
        }
      }

      return repository.create({
        name: parsed.name,
        slug: parsed.slug,
        cep: parsed.cep,
        address: parsed.address,
        brandConfig,
        initialAdminUserId: parsed.assignSelfAsAdmin
          ? params.actor.user.id
          : undefined,
        initialAdminBlock: parsed.adminBlock,
        initialAdminUnit: parsed.adminUnit,
        initialAdminWhatsappEncrypted,
        initialAdminWhatsappMasked,
      });
    },

    async updateCondominium(params: {
      id: string;
      input: unknown;
    }): Promise<CondominiumAdminDto> {
      const parsed = updateCondominiumInputSchema.parse(params.input);
      const repository = getRepo();

      const existing = await repository.findById(params.id);
      if (!existing) {
        throw new AppError(
          "CONDOMINIUM_NOT_FOUND",
          404,
          "Condomínio não encontrado.",
        );
      }

      const hasBrandChange =
        parsed.primaryColor !== undefined ||
        parsed.accentColor !== undefined ||
        parsed.displayName !== undefined;

      const nextDisplayName =
        parsed.displayName === undefined
          ? existing.brandConfig.displayName
          : parsed.displayName && parsed.displayName.length > 0
            ? parsed.displayName
            : undefined;

      const nextBrandConfig = hasBrandChange
        ? parseBrandConfig({
            primaryColor:
              parsed.primaryColor ?? existing.brandConfig.primaryColor,
            accentColor: parsed.accentColor ?? existing.brandConfig.accentColor,
            ...(nextDisplayName ? { displayName: nextDisplayName } : {}),
            ...(existing.brandConfig.logoUrl
              ? { logoUrl: existing.brandConfig.logoUrl }
              : {}),
          })
        : undefined;

      const updated = await repository.update({
        id: params.id,
        name: parsed.name,
        cep: parsed.cep,
        address: parsed.address,
        isActive: parsed.isActive,
        brandConfig: nextBrandConfig,
      });

      if (!updated) {
        throw new AppError(
          "CONDOMINIUM_NOT_FOUND",
          404,
          "Condomínio não encontrado.",
        );
      }

      return updated;
    },
  };
}
