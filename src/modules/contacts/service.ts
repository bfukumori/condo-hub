import { AppError } from "@/shared/http/errors";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import {
  createRateLimiter,
  type RateLimiter,
} from "@/shared/security/rate-limit";
import {
  buildWhatsappMeUrl,
  decryptWhatsapp,
} from "@/shared/security/whatsapp";
import {
  type ContactsRepository,
  createContactsRepository,
} from "./repository";
import {
  type ContactAuditLogEntry,
  createWhatsappLinkInputSchema,
  type WhatsappLinkResultDto,
} from "./schema";

const defaultContactRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 15,
});

export type ContactAuditLogger = (entry: ContactAuditLogEntry) => void;

const defaultAuditLogger: ContactAuditLogger = (entry) => {
  console.info(JSON.stringify(entry));
};

export function createContactsService(deps?: {
  repo?: ContactsRepository;
  rateLimiter?: RateLimiter;
  encryptionKey?: string;
  auditLogger?: ContactAuditLogger;
  nowFn?: () => Date;
}) {
  const getRepo = () => deps?.repo ?? createContactsRepository();
  const rateLimiter = deps?.rateLimiter ?? defaultContactRateLimiter;
  const auditLogger = deps?.auditLogger ?? defaultAuditLogger;
  const nowFn = deps?.nowFn ?? (() => new Date());

  return {
    async generateWhatsappLink(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<WhatsappLinkResultDto> {
      if (params.actor.membership.status !== "APPROVED") {
        throw new AppError(
          "MEMBERSHIP_NOT_APPROVED",
          403,
          "Apenas moradores aprovados podem solicitar contato.",
        );
      }

      const parsed = createWhatsappLinkInputSchema.parse(params.input);

      const rateKey = `wa:${params.actor.condominiumId}:${params.actor.user.id}`;
      const limit = await rateLimiter.check(rateKey, nowFn().getTime());
      if (!limit.allowed) {
        throw new AppError(
          "RATE_LIMITED",
          429,
          `Limite de solicitações de contato atingido. Tente novamente em ${limit.retryAfterSeconds}s.`,
        );
      }

      if (parsed.targetType === "RESERVATION") {
        const reservation = await getRepo().findReservationContactInCondominium(
          {
            reservationId: parsed.targetId,
            condominiumId: params.actor.condominiumId,
          },
        );

        if (!reservation) {
          throw new AppError(
            "CONTACT_TARGET_NOT_FOUND",
            404,
            "Reserva não encontrada neste condomínio.",
          );
        }

        const isOwner = reservation.ownerId === params.actor.user.id;
        const isRequester = reservation.requesterId === params.actor.user.id;

        if (!isOwner && !isRequester) {
          throw new AppError(
            "FORBIDDEN",
            403,
            "Apenas os participantes da reserva podem solicitar contato.",
          );
        }

        if (reservation.status === "CANCELLED") {
          throw new AppError(
            "RESERVATION_CANCELLED",
            409,
            "Não é possível gerar contato para uma reserva cancelada.",
          );
        }

        const recipient = isOwner
          ? {
              id: reservation.requesterId,
              firstName: reservation.requesterFirstName,
              whatsappEncrypted: reservation.requesterWhatsappEncrypted,
              whatsappMasked: reservation.requesterWhatsappMasked,
            }
          : {
              id: reservation.ownerId,
              firstName: reservation.ownerFirstName,
              whatsappEncrypted: reservation.ownerWhatsappEncrypted,
              whatsappMasked: reservation.ownerWhatsappMasked,
            };

        if (!recipient.whatsappEncrypted) {
          throw new AppError(
            "WHATSAPP_UNAVAILABLE",
            404,
            "O morador não possui WhatsApp cadastrado.",
          );
        }

        const normalizedPhone = decryptWhatsapp(
          recipient.whatsappEncrypted,
          deps?.encryptionKey,
        );

        const message = isOwner
          ? `Olá ${recipient.firstName}! Vi sua reserva no meu anúncio '${reservation.title}' no app do condomínio.`
          : `Olá ${recipient.firstName}! Sobre minha reserva no seu anúncio '${reservation.title}' no app do condomínio.`;
        const whatsappUrl = buildWhatsappMeUrl(normalizedPhone, message);

        auditLogger({
          event: "WHATSAPP_LINK_GENERATED",
          timestamp: nowFn().toISOString(),
          condominiumId: params.actor.condominiumId,
          requesterId: params.actor.user.id,
          targetType: "RESERVATION",
          targetId: reservation.reservationId,
          authorId: recipient.id,
          recipientMasked: recipient.whatsappMasked,
        });

        return {
          whatsappUrl,
          recipientFirstName: recipient.firstName,
          whatsappMasked: recipient.whatsappMasked,
        };
      }

      const target = await getRepo().findContactTargetInCondominium({
        targetType: parsed.targetType,
        targetId: parsed.targetId,
        condominiumId: params.actor.condominiumId,
      });

      if (!target) {
        throw new AppError(
          "CONTACT_TARGET_NOT_FOUND",
          404,
          "Anúncio não encontrado neste condomínio.",
        );
      }

      if (!target.authorWhatsappEncrypted) {
        throw new AppError(
          "WHATSAPP_UNAVAILABLE",
          404,
          "O anunciante não possui WhatsApp cadastrado.",
        );
      }

      const normalizedPhone = decryptWhatsapp(
        target.authorWhatsappEncrypted,
        deps?.encryptionKey,
      );

      const message = `Olá ${target.authorFirstName}! Vi seu anúncio '${target.title}' no app do condomínio.`;
      const whatsappUrl = buildWhatsappMeUrl(normalizedPhone, message);

      auditLogger({
        event: "WHATSAPP_LINK_GENERATED",
        timestamp: nowFn().toISOString(),
        condominiumId: params.actor.condominiumId,
        requesterId: params.actor.user.id,
        targetType: target.targetType,
        targetId: target.targetId,
        authorId: target.authorId,
        recipientMasked: target.authorWhatsappMasked,
      });

      return {
        whatsappUrl,
        recipientFirstName: target.authorFirstName,
        whatsappMasked: target.authorWhatsappMasked,
      };
    },
  };
}
