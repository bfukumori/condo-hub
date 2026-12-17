import type {
  GarageListingDto,
  GarageParticipantDto,
} from "@/modules/garage/schema";
import { createGarageService } from "@/modules/garage/service";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import { SERVICE_CATEGORY_LABELS } from "@/modules/services/categories";
import type { ServicePostDto } from "@/modules/services/schema";
import { AppError } from "@/shared/http/errors";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import { createWebPushSender, type WebPushSender } from "./push";
import {
  createNotificationsRepository,
  type NotificationsRepository,
} from "./repository";
import {
  deletePushSubscriptionInputSchema,
  type NotificationItemDto,
  type NotificationsListDto,
  pushSubscriptionInputSchema,
  respondNotificationInputSchema,
  updateNotificationPreferencesSchema,
} from "./schema";

export interface NotificationsServiceDeps {
  repo?: NotificationsRepository;
  pushSender?: WebPushSender;
  garageService?: ReturnType<typeof createGarageService>;
  nowFn?: () => Date;
}

export function createNotificationsService(deps?: NotificationsServiceDeps) {
  const getRepo = () => deps?.repo ?? createNotificationsRepository();
  const getPushSender = () => deps?.pushSender ?? createWebPushSender();
  const getGarageService = () => deps?.garageService ?? createGarageService();
  const nowFn = deps?.nowFn ?? (() => new Date());

  return {
    async listMyNotifications(params: {
      actor: ApprovedMembershipContext;
    }): Promise<NotificationsListDto> {
      const repo = getRepo();
      const pushSender = getPushSender();
      await getGarageService()
        .syncExpiredLoans?.({ actor: params.actor })
        .catch(() => undefined);
      const [notifications, unreadCount] = await Promise.all([
        repo.listNotificationsForUser({
          condominiumId: params.actor.condominiumId,
          userId: params.actor.user.id,
        }),
        repo.countUnread({
          condominiumId: params.actor.condominiumId,
          userId: params.actor.user.id,
        }),
      ]);

      return {
        notifications,
        unreadCount,
        notifyGarageRequests:
          params.actor.membership.notifyGarageRequests ?? true,
        notifyServiceRequests:
          params.actor.membership.notifyServiceRequests ?? true,
        pushConfigured: pushSender.isConfigured(),
        vapidPublicKey: pushSender.getPublicKey(),
      };
    },

    async updateMyPreferences(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<{
      notifyGarageRequests: boolean;
      notifyServiceRequests: boolean;
    }> {
      const parsed = updateNotificationPreferencesSchema.parse(params.input);
      await getRepo().updateNotificationPreferences({
        condominiumId: params.actor.condominiumId,
        userId: params.actor.user.id,
        notifyGarageRequests: parsed.notifyGarageRequests,
        notifyServiceRequests: parsed.notifyServiceRequests,
      });

      return {
        notifyGarageRequests:
          parsed.notifyGarageRequests ??
          params.actor.membership.notifyGarageRequests ??
          true,
        notifyServiceRequests:
          parsed.notifyServiceRequests ??
          params.actor.membership.notifyServiceRequests ??
          true,
      };
    },

    async savePushSubscription(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<{ saved: true }> {
      const parsed = pushSubscriptionInputSchema.parse(params.input);
      await getRepo().upsertPushSubscription({
        userId: params.actor.user.id,
        endpoint: parsed.endpoint,
        p256dh: parsed.keys.p256dh,
        auth: parsed.keys.auth,
      });
      return { saved: true };
    },

    async removePushSubscription(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<{ removed: boolean }> {
      const parsed = deletePushSubscriptionInputSchema.parse(params.input);
      const removed = await getRepo().deletePushSubscription({
        userId: params.actor.user.id,
        endpoint: parsed.endpoint,
      });
      return { removed };
    },

    async markAllRead(params: {
      actor: ApprovedMembershipContext;
    }): Promise<{ updatedCount: number }> {
      const updatedCount = await getRepo().markAllAsReadForUser({
        condominiumId: params.actor.condominiumId,
        userId: params.actor.user.id,
        now: nowFn(),
      });
      return { updatedCount };
    },

    async notifyGarageRequestCreated(params: {
      actor: ApprovedMembershipContext;
      listing: GarageListingDto;
    }): Promise<{ notifiedCount: number; pushSent: number }> {
      const repo = getRepo();
      const pushSender = getPushSender();

      const recipientIds = await repo.listOptedInCondominiumRecipientIds({
        condominiumId: params.actor.condominiumId,
        excludeUserId: params.actor.user.id,
        channel: "GARAGE",
      });

      if (recipientIds.length === 0) {
        return { notifiedCount: 0, pushSent: 0 };
      }

      const title = `${params.listing.requester.firstName} (${params.listing.requester.block} • ${params.listing.requester.unit}) precisa de uma vaga`;
      const body = `${params.listing.title} — ${params.listing.availabilityText}`;

      const notifiedCount = await repo.createManyNotifications(
        recipientIds.map((userId) => ({
          condominiumId: params.actor.condominiumId,
          userId,
          type: "GARAGE_LOAN_REQUEST",
          title,
          body,
          targetId: params.listing.id,
        })),
      );

      let pushSent = 0;
      if (pushSender.isConfigured()) {
        const subscriptions =
          await repo.listPushSubscriptionsByUserIds(recipientIds);
        const result = await pushSender.sendToSubscriptions({
          subscriptions,
          payload: {
            title,
            body,
            url: "/garage",
            tag: `garage-request-${params.listing.id}`,
          },
        });
        pushSent = result.sent;
        if (result.expiredEndpoints.length > 0) {
          await repo.deletePushSubscriptionsByEndpoints(
            result.expiredEndpoints,
          );
        }
      }

      return { notifiedCount, pushSent };
    },

    async notifyGarageLoanAccepted(params: {
      actor: ApprovedMembershipContext;
      listing: GarageListingDto;
    }): Promise<{ pushSent: number }> {
      const repo = getRepo();
      const pushSender = getPushSender();
      const now = nowFn();

      const lenderFirstName =
        params.listing.lender?.firstName ??
        (params.actor.user.fullName.trim().split(/\s+/)[0] || "Morador");
      const lenderBlock =
        params.listing.lender?.block ?? params.actor.membership.block;
      const lenderUnit =
        params.listing.lender?.unit ?? params.actor.membership.unit;
      const lenderId = params.listing.lenderId ?? params.actor.user.id;

      await repo.updateGarageRequestNotificationForUser({
        condominiumId: params.actor.condominiumId,
        userId: lenderId,
        targetId: params.listing.id,
        responseStatus: "ACCEPTED",
        readAt: now,
      });

      const title = `${lenderFirstName} (${lenderBlock} • ${lenderUnit}) emprestou uma vaga para você!`;
      const spotHint = params.listing.spotLabel
        ? ` Vaga: ${params.listing.spotLabel}.`
        : "";
      const floorHint = params.listing.floorName
        ? ` Pavimento: ${params.listing.floorName}.`
        : "";
      const body = `Seu pedido "${params.listing.title}" foi confirmado.${spotHint}${floorHint} Combine os detalhes pelo WhatsApp.`;
      const targetUrl = params.listing.mapId
        ? `/garage?view=map&listingId=${params.listing.id}`
        : "/garage";

      await repo.createNotification({
        condominiumId: params.actor.condominiumId,
        userId: params.listing.requesterId,
        type: "GARAGE_LOAN_ACCEPTED",
        title,
        body,
        targetId: params.listing.id,
      });

      let pushSent = 0;
      if (pushSender.isConfigured()) {
        const subscriptions = await repo.listPushSubscriptionsByUserIds([
          params.listing.requesterId,
        ]);
        const result = await pushSender.sendToSubscriptions({
          subscriptions,
          payload: {
            title,
            body,
            url: targetUrl,
            tag: `garage-accepted-${params.listing.id}`,
          },
        });
        pushSent = result.sent;
        if (result.expiredEndpoints.length > 0) {
          await repo.deletePushSubscriptionsByEndpoints(
            result.expiredEndpoints,
          );
        }
      }

      return { pushSent };
    },

    async notifyGarageLoanCancelled(params: {
      actor: ApprovedMembershipContext;
      listing: GarageListingDto;
      previousLenderId: string;
      previousLender: GarageParticipantDto;
    }): Promise<{ pushSent: number }> {
      const repo = getRepo();
      const pushSender = getPushSender();

      const lenderCancelled = params.actor.user.id === params.previousLenderId;
      const recipientId = lenderCancelled
        ? params.listing.requesterId
        : params.previousLenderId;

      if (lenderCancelled) {
        await repo.updateGarageRequestNotificationForUser({
          condominiumId: params.actor.condominiumId,
          userId: params.previousLenderId,
          targetId: params.listing.id,
          responseStatus: "DECLINED",
        });
      }

      const title = lenderCancelled
        ? `${params.previousLender.firstName} (${params.previousLender.block} • ${params.previousLender.unit}) cancelou o empréstimo da vaga`
        : `${params.listing.requester.firstName} (${params.listing.requester.block} • ${params.listing.requester.unit}) cancelou a solicitação de vaga`;

      const body = lenderCancelled
        ? `Atenção: a vaga para "${params.listing.title}" não está mais reservada. Seu pedido voltou a ficar em aberto para outros vizinhos.`
        : `A solicitação "${params.listing.title}" foi cancelada. Sua vaga está liberada.`;

      await repo.createNotification({
        condominiumId: params.actor.condominiumId,
        userId: recipientId,
        type: "GARAGE_LOAN_CANCELLED",
        title,
        body,
        targetId: params.listing.id,
      });

      let pushSent = 0;
      if (pushSender.isConfigured()) {
        const subscriptions = await repo.listPushSubscriptionsByUserIds([
          recipientId,
        ]);
        const result = await pushSender.sendToSubscriptions({
          subscriptions,
          payload: {
            title,
            body,
            url: "/garage",
            tag: `garage-cancelled-${params.listing.id}`,
          },
        });
        pushSent = result.sent;
        if (result.expiredEndpoints.length > 0) {
          await repo.deletePushSubscriptionsByEndpoints(
            result.expiredEndpoints,
          );
        }
      }

      return { pushSent };
    },

    async notifyServiceRequestCreated(params: {
      actor: ApprovedMembershipContext;
      post: ServicePostDto;
    }): Promise<{ notifiedCount: number; pushSent: number }> {
      if (params.post.direction !== "REQUEST") {
        return { notifiedCount: 0, pushSent: 0 };
      }

      const repo = getRepo();
      const pushSender = getPushSender();

      const recipientIds = await repo.listOptedInCondominiumRecipientIds({
        condominiumId: params.actor.condominiumId,
        excludeUserId: params.actor.user.id,
        channel: "SERVICE",
      });

      if (recipientIds.length === 0) {
        return { notifiedCount: 0, pushSent: 0 };
      }

      const categoryLabel = SERVICE_CATEGORY_LABELS[params.post.category];
      const title = `${params.post.author.firstName} (${params.post.author.block} • ${params.post.author.unit}) precisa de um serviço`;
      const body = `${categoryLabel}: ${params.post.title}`;

      const notifiedCount = await repo.createManyNotifications(
        recipientIds.map((userId) => ({
          condominiumId: params.actor.condominiumId,
          userId,
          type: "SERVICE_REQUEST",
          title,
          body,
          targetId: params.post.id,
        })),
      );

      let pushSent = 0;
      if (pushSender.isConfigured()) {
        const subscriptions =
          await repo.listPushSubscriptionsByUserIds(recipientIds);
        const result = await pushSender.sendToSubscriptions({
          subscriptions,
          payload: {
            title,
            body,
            url: "/services",
            tag: `service-request-${params.post.id}`,
          },
        });
        pushSent = result.sent;
        if (result.expiredEndpoints.length > 0) {
          await repo.deletePushSubscriptionsByEndpoints(
            result.expiredEndpoints,
          );
        }
      }

      return { notifiedCount, pushSent };
    },

    async notifyServiceOfferContacted(params: {
      actor: ApprovedMembershipContext;
      servicePostId: string;
    }): Promise<{ notified: boolean; pushSent: number }> {
      const repo = getRepo();
      const pushSender = getPushSender();

      const post = await repo.findServicePostSummaryInCondominium({
        id: params.servicePostId,
        condominiumId: params.actor.condominiumId,
      });

      if (
        post?.direction !== "OFFER" ||
        post.authorId === params.actor.user.id
      ) {
        return { notified: false, pushSent: 0 };
      }

      const firstName =
        params.actor.user.fullName.trim().split(/\s+/)[0] || "Morador";
      const title = `${firstName} (${params.actor.membership.block} • ${params.actor.membership.unit}) entrou em contato`;
      const body = `Sobre sua oferta de serviço "${post.title}".`;

      await repo.createNotification({
        condominiumId: params.actor.condominiumId,
        userId: post.authorId,
        type: "SERVICE_OFFER_CONTACT",
        title,
        body,
        targetId: post.id,
      });

      let pushSent = 0;
      if (pushSender.isConfigured()) {
        const subscriptions = await repo.listPushSubscriptionsByUserIds([
          post.authorId,
        ]);
        const result = await pushSender.sendToSubscriptions({
          subscriptions,
          payload: {
            title,
            body,
            url: "/services",
            tag: `service-offer-contact-${post.id}-${params.actor.user.id}`,
          },
        });
        pushSent = result.sent;
        if (result.expiredEndpoints.length > 0) {
          await repo.deletePushSubscriptionsByEndpoints(
            result.expiredEndpoints,
          );
        }
      }

      return { notified: true, pushSent };
    },

    async notifyClassifiedReservationCreated(params: {
      actor: ApprovedMembershipContext;
      reservation: ReservationDetailDto;
    }): Promise<{ pushSent: number }> {
      const repo = getRepo();
      const pushSender = getPushSender();
      const { reservation } = params;

      const title = `${reservation.requester.firstName} (${reservation.requester.block} • ${reservation.requester.unit}) reservou seu anúncio`;
      const body = `Item "${reservation.targetTitle}" reservado. Combine a entrega pelo WhatsApp e marque como entregue ao finalizar.`;

      await repo.createNotification({
        condominiumId: params.actor.condominiumId,
        userId: reservation.ownerId,
        type: "CLASSIFIED_RESERVATION_CREATED",
        title,
        body,
        targetId: reservation.id,
      });

      let pushSent = 0;
      if (pushSender.isConfigured()) {
        const subscriptions = await repo.listPushSubscriptionsByUserIds([
          reservation.ownerId,
        ]);
        const result = await pushSender.sendToSubscriptions({
          subscriptions,
          payload: {
            title,
            body,
            url: "/classifieds",
            tag: `classified-reservation-${reservation.id}`,
          },
        });
        pushSent = result.sent;
        if (result.expiredEndpoints.length > 0) {
          await repo.deletePushSubscriptionsByEndpoints(
            result.expiredEndpoints,
          );
        }
      }

      return { pushSent };
    },

    async notifyClassifiedReservationReviewed(params: {
      actor: ApprovedMembershipContext;
      reservation: ReservationDetailDto;
      action: "CONFIRM" | "CANCEL";
      completeListing: boolean;
    }): Promise<{ pushSent: number }> {
      const repo = getRepo();
      const pushSender = getPushSender();
      const now = nowFn();
      const { reservation, action, completeListing } = params;

      let recipientId: string;
      let type:
        | "CLASSIFIED_RESERVATION_CONFIRMED"
        | "CLASSIFIED_RESERVATION_CANCELLED";
      let title: string;
      let body: string;
      let tag: string;

      if (action === "CONFIRM") {
        await repo.updateReservationNotificationForUser({
          condominiumId: params.actor.condominiumId,
          userId: reservation.ownerId,
          targetId: reservation.id,
          responseStatus: "ACCEPTED",
          readAt: now,
        });

        recipientId = reservation.requesterId;
        type = "CLASSIFIED_RESERVATION_CONFIRMED";
        if (completeListing) {
          title = `${reservation.owner.firstName} concluiu o anúncio "${reservation.targetTitle}"`;
          body = `O item "${reservation.targetTitle}" foi concluído. Obrigado por usar o CondoHub!`;
        } else {
          title = `${reservation.owner.firstName} (${reservation.owner.block} • ${reservation.owner.unit}) confirmou sua reserva!`;
          body = `Sua reserva de "${reservation.targetTitle}" foi confirmada. Combine a retirada pelo WhatsApp.`;
        }
        tag = `classified-confirmed-${reservation.id}`;
      } else {
        const ownerCancelled = params.actor.user.id === reservation.ownerId;
        recipientId = ownerCancelled
          ? reservation.requesterId
          : reservation.ownerId;

        await repo.updateReservationNotificationForUser({
          condominiumId: params.actor.condominiumId,
          userId: reservation.ownerId,
          targetId: reservation.id,
          responseStatus: "DECLINED",
          readAt: now,
        });

        type = "CLASSIFIED_RESERVATION_CANCELLED";
        title = ownerCancelled
          ? `${reservation.owner.firstName} (${reservation.owner.block} • ${reservation.owner.unit}) cancelou sua reserva`
          : `${reservation.requester.firstName} (${reservation.requester.block} • ${reservation.requester.unit}) cancelou a reserva`;
        body = ownerCancelled
          ? `Atenção: sua reserva em "${reservation.targetTitle}" foi cancelada pelo anunciante.`
          : `O anúncio "${reservation.targetTitle}" voltou a ficar disponível nos Classificados.`;
        tag = `classified-cancelled-${reservation.id}`;
      }

      await repo.createNotification({
        condominiumId: params.actor.condominiumId,
        userId: recipientId,
        type,
        title,
        body,
        targetId: reservation.id,
      });

      let pushSent = 0;
      if (pushSender.isConfigured()) {
        const subscriptions = await repo.listPushSubscriptionsByUserIds([
          recipientId,
        ]);
        const result = await pushSender.sendToSubscriptions({
          subscriptions,
          payload: {
            title,
            body,
            url: "/classifieds",
            tag,
          },
        });
        pushSent = result.sent;
        if (result.expiredEndpoints.length > 0) {
          await repo.deletePushSubscriptionsByEndpoints(
            result.expiredEndpoints,
          );
        }
      }

      return { pushSent };
    },

    async respondToNotification(params: {
      actor: ApprovedMembershipContext;
      notificationId: string;
      input: unknown;
    }): Promise<{
      notification: NotificationItemDto;
      listing?: GarageListingDto;
    }> {
      const parsed = respondNotificationInputSchema.parse(params.input);
      const repo = getRepo();

      const existing = await repo.findByIdForUser({
        id: params.notificationId,
        condominiumId: params.actor.condominiumId,
        userId: params.actor.user.id,
      });

      if (!existing) {
        throw new AppError(
          "NOTIFICATION_NOT_FOUND",
          404,
          "Notificação não encontrada.",
        );
      }

      const now = nowFn();

      if (parsed.action === "READ") {
        const updated = await repo.updateNotificationForUser({
          id: existing.id,
          condominiumId: params.actor.condominiumId,
          userId: params.actor.user.id,
          data: { readAt: existing.readAt ? undefined : now },
        });
        return { notification: updated ?? existing };
      }

      if (parsed.action === "DECLINE") {
        const updated = await repo.updateNotificationForUser({
          id: existing.id,
          condominiumId: params.actor.condominiumId,
          userId: params.actor.user.id,
          data: {
            responseStatus: "DECLINED",
            readAt: now,
          },
        });
        return { notification: updated ?? existing };
      }

      if (existing.type !== "GARAGE_LOAN_REQUEST" || !existing.targetId) {
        throw new AppError(
          "INVALID_NOTIFICATION_ACTION",
          400,
          "Esta notificação não permite aceitar empréstimo.",
        );
      }

      const listing = await getGarageService().acceptLoan({
        actor: params.actor,
        id: existing.targetId,
        input: {
          spotLabel: parsed.spotLabel ?? null,
          mapId: parsed.mapId ?? null,
          pinX: parsed.pinX ?? null,
          pinY: parsed.pinY ?? null,
        },
      });

      const updated = await repo.updateNotificationForUser({
        id: existing.id,
        condominiumId: params.actor.condominiumId,
        userId: params.actor.user.id,
        data: {
          responseStatus: "ACCEPTED",
          readAt: now,
        },
      });

      await this.notifyGarageLoanAccepted({
        actor: params.actor,
        listing,
      }).catch(() => undefined);

      return {
        notification: updated ?? existing,
        listing,
      };
    },
  };
}
