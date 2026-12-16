import type { GarageListingDto } from "@/modules/garage/schema";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import { createReservationsService } from "@/modules/reservations/service";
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
  reservationsService?: ReturnType<typeof createReservationsService>;
  nowFn?: () => Date;
}

export function createNotificationsService(deps?: NotificationsServiceDeps) {
  const getRepo = () => deps?.repo ?? createNotificationsRepository();
  const getPushSender = () => deps?.pushSender ?? createWebPushSender();
  const getReservationsService = () =>
    deps?.reservationsService ?? createReservationsService();
  const nowFn = deps?.nowFn ?? (() => new Date());

  return {
    async listMyNotifications(params: {
      actor: ApprovedMembershipContext;
    }): Promise<NotificationsListDto> {
      const repo = getRepo();
      const pushSender = getPushSender();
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
        pushConfigured: pushSender.isConfigured(),
        vapidPublicKey: pushSender.getPublicKey(),
      };
    },

    async updateMyPreferences(params: {
      actor: ApprovedMembershipContext;
      input: unknown;
    }): Promise<{ notifyGarageRequests: boolean }> {
      const parsed = updateNotificationPreferencesSchema.parse(params.input);
      await getRepo().updateGarageNotificationPreference({
        condominiumId: params.actor.condominiumId,
        userId: params.actor.user.id,
        notifyGarageRequests: parsed.notifyGarageRequests,
      });

      return { notifyGarageRequests: parsed.notifyGarageRequests };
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
      });

      if (recipientIds.length === 0) {
        return { notifiedCount: 0, pushSent: 0 };
      }

      const title = `${params.listing.author.firstName} (${params.listing.author.block} • ${params.listing.author.unit}) precisa de uma vaga`;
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

    async notifyGarageRequestAccepted(params: {
      actor: ApprovedMembershipContext;
      reservation: ReservationDetailDto;
    }): Promise<{ pushSent: number }> {
      const repo = getRepo();
      const pushSender = getPushSender();

      const title = `${params.reservation.requester.firstName} (${params.reservation.requester.block} • ${params.reservation.requester.unit}) ofereceu uma vaga!`;
      const body = `Para o pedido "${params.reservation.targetTitle}". Combine os detalhes pelo WhatsApp.`;

      await repo.createNotification({
        condominiumId: params.actor.condominiumId,
        userId: params.reservation.ownerId,
        type: "GARAGE_LOAN_ACCEPTED",
        title,
        body,
        targetId: params.reservation.targetId,
      });

      let pushSent = 0;
      if (pushSender.isConfigured()) {
        const subscriptions = await repo.listPushSubscriptionsByUserIds([
          params.reservation.ownerId,
        ]);
        const result = await pushSender.sendToSubscriptions({
          subscriptions,
          payload: {
            title,
            body,
            url: "/profile",
            tag: `garage-accepted-${params.reservation.id}`,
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
      reservation?: ReservationDetailDto;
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

      const reservation = await getReservationsService().createReservation({
        actor: params.actor,
        input: {
          targetType: "GARAGE",
          targetId: existing.targetId,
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

      await this.notifyGarageRequestAccepted({
        actor: params.actor,
        reservation,
      }).catch(() => undefined);

      return {
        notification: updated ?? existing,
        reservation,
      };
    },
  };
}
