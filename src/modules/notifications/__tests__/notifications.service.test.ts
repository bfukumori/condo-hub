import { describe, expect, it } from "vitest";
import type {
  NotificationResponseStatus,
  NotificationType,
} from "@/generated/prisma/client";
import type { GarageListingDto } from "@/modules/garage/schema";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import type { createReservationsService } from "@/modules/reservations/service";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import type { PushSubscriptionRecord, WebPushSender } from "../push";
import type { NotificationsRepository } from "../repository";
import type { NotificationItemDto } from "../schema";
import { createNotificationsService } from "../service";

interface StoredNotification {
  id: string;
  condominiumId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  targetId: string | null;
  responseStatus: NotificationResponseStatus;
  readAt: Date | null;
  createdAt: Date;
}

function makeActor(
  userId: string,
  condominiumId = "condo-1",
  notifyGarageRequests = true,
): ApprovedMembershipContext {
  return {
    condominiumId,
    user: {
      id: userId,
      email: `${userId}@test.com`,
      fullName: `Morador ${userId}`,
      whatsappMasked: "(11) 9****-**89",
    },
    membership: {
      id: `mem-${userId}`,
      userId,
      condominiumId,
      condominiumName: "Residencial Aurora",
      condominiumSlug: "residencial-aurora",
      block: "Torre A",
      unit: "101",
      role: "RESIDENT",
      status: "APPROVED",
      notifyGarageRequests,
    },
  };
}

function createFakeNotificationsRepo(
  memberships: Array<{
    userId: string;
    condominiumId: string;
    approved: boolean;
    notifyGarageRequests: boolean;
  }>,
) {
  const notifications: StoredNotification[] = [];
  const subscriptions: PushSubscriptionRecord[] = [];
  let seq = 1;

  function toDto(row: StoredNotification): NotificationItemDto {
    return {
      ...row,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      target: null,
    };
  }

  const repository: NotificationsRepository = {
    async listOptedInCondominiumRecipientIds({ condominiumId, excludeUserId }) {
      return memberships
        .filter(
          (m) =>
            m.condominiumId === condominiumId &&
            m.approved &&
            m.notifyGarageRequests &&
            m.userId !== excludeUserId,
        )
        .map((m) => m.userId);
    },
    async createManyNotifications(rows) {
      for (const r of rows) {
        seq += 1;
        notifications.push({
          id: `notif-${seq}`,
          ...r,
          responseStatus: "PENDING",
          readAt: null,
          createdAt: new Date(),
        });
      }
      return rows.length;
    },
    async createNotification(row) {
      seq += 1;
      const created: StoredNotification = {
        id: `notif-${seq}`,
        ...row,
        responseStatus: "PENDING",
        readAt: null,
        createdAt: new Date(),
      };
      notifications.push(created);
      return toDto(created);
    },
    async listNotificationsForUser({ condominiumId, userId }) {
      return notifications
        .filter((n) => n.condominiumId === condominiumId && n.userId === userId)
        .map(toDto);
    },
    async countUnread({ condominiumId, userId }) {
      return notifications.filter(
        (n) =>
          n.condominiumId === condominiumId &&
          n.userId === userId &&
          n.readAt === null,
      ).length;
    },
    async findByIdForUser({ id, condominiumId, userId }) {
      const found = notifications.find(
        (n) =>
          n.id === id &&
          n.condominiumId === condominiumId &&
          n.userId === userId,
      );
      return found ? toDto(found) : null;
    },
    async updateNotificationForUser({ id, condominiumId, userId, data }) {
      const found = notifications.find(
        (n) =>
          n.id === id &&
          n.condominiumId === condominiumId &&
          n.userId === userId,
      );
      if (!found) return null;
      if (data.responseStatus !== undefined) {
        found.responseStatus = data.responseStatus;
      }
      if (data.readAt !== undefined) {
        found.readAt = data.readAt;
      }
      return toDto(found);
    },
    async markAllAsReadForUser({ condominiumId, userId, now }) {
      let count = 0;
      for (const n of notifications) {
        if (
          n.condominiumId === condominiumId &&
          n.userId === userId &&
          n.readAt === null
        ) {
          n.readAt = now;
          count += 1;
        }
      }
      return count;
    },
    async updateGarageNotificationPreference({
      condominiumId,
      userId,
      notifyGarageRequests,
    }) {
      const target = memberships.find(
        (m) => m.condominiumId === condominiumId && m.userId === userId,
      );
      if (!target) return false;
      target.notifyGarageRequests = notifyGarageRequests;
      return true;
    },
    async upsertPushSubscription({ userId, endpoint, p256dh, auth }) {
      const existing = subscriptions.find((s) => s.endpoint === endpoint);
      if (existing) {
        existing.userId = userId;
        existing.p256dh = p256dh;
        existing.auth = auth;
        return existing;
      }
      const created: PushSubscriptionRecord = {
        id: `sub-${subscriptions.length + 1}`,
        userId,
        endpoint,
        p256dh,
        auth,
      };
      subscriptions.push(created);
      return created;
    },
    async deletePushSubscription({ userId, endpoint }) {
      const idx = subscriptions.findIndex(
        (s) => s.userId === userId && s.endpoint === endpoint,
      );
      if (idx === -1) return false;
      subscriptions.splice(idx, 1);
      return true;
    },
    async listPushSubscriptionsByUserIds(userIds) {
      return subscriptions.filter((s) => userIds.includes(s.userId));
    },
    async deletePushSubscriptionsByEndpoints(endpoints) {
      let removed = 0;
      for (let i = subscriptions.length - 1; i >= 0; i -= 1) {
        if (endpoints.includes(subscriptions[i]?.endpoint ?? "")) {
          subscriptions.splice(i, 1);
          removed += 1;
        }
      }
      return removed;
    },
  };

  return { notifications, subscriptions, repository };
}

describe("notifications service", () => {
  const sampleListing: GarageListingDto = {
    id: "11111111-1111-4111-8111-111111111111",
    condominiumId: "condo-1",
    authorId: "author-1",
    mapId: null,
    floorName: null,
    type: "REQUEST",
    title: "Vaga para visita hoje à noite",
    priceCents: null,
    availabilityText: "Hoje (16/12), das 19:00 às 23:00",
    notes: null,
    pinX: null,
    pinY: null,
    status: "AVAILABLE",
    createdAt: new Date().toISOString(),
    author: {
      id: "author-1",
      firstName: "Ana",
      block: "Torre A",
      unit: "101",
      whatsappMasked: "(11) 9****-**11",
    },
  };

  it("notifies only opted-in approved neighbors in the same condominium and cleans expired push endpoints", async () => {
    const { notifications, subscriptions, repository } =
      createFakeNotificationsRepo([
        {
          userId: "author-1",
          condominiumId: "condo-1",
          approved: true,
          notifyGarageRequests: true,
        },
        {
          userId: "neighbor-opted-in",
          condominiumId: "condo-1",
          approved: true,
          notifyGarageRequests: true,
        },
        {
          userId: "neighbor-opted-out",
          condominiumId: "condo-1",
          approved: true,
          notifyGarageRequests: false,
        },
        {
          userId: "neighbor-pending",
          condominiumId: "condo-1",
          approved: false,
          notifyGarageRequests: true,
        },
        {
          userId: "other-condo-user",
          condominiumId: "condo-2",
          approved: true,
          notifyGarageRequests: true,
        },
      ]);

    await repository.upsertPushSubscription({
      userId: "neighbor-opted-in",
      endpoint: "https://push.test/valid",
      p256dh: "key",
      auth: "auth",
    });
    await repository.upsertPushSubscription({
      userId: "neighbor-opted-in",
      endpoint: "https://push.test/expired",
      p256dh: "key2",
      auth: "auth2",
    });

    const fakePushSender: WebPushSender = {
      isConfigured: () => true,
      getPublicKey: () => "vapid-pub",
      async sendToSubscriptions({ subscriptions: subs }) {
        expect(subs).toHaveLength(2);
        return {
          configured: true,
          sent: 1,
          expiredEndpoints: ["https://push.test/expired"],
        };
      },
    };

    const service = createNotificationsService({
      repo: repository,
      pushSender: fakePushSender,
    });

    const result = await service.notifyGarageRequestCreated({
      actor: makeActor("author-1", "condo-1"),
      listing: sampleListing,
    });

    expect(result).toEqual({ notifiedCount: 1, pushSent: 1 });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.userId).toBe("neighbor-opted-in");
    expect(subscriptions).toHaveLength(1);
    expect(subscriptions[0]?.endpoint).toBe("https://push.test/valid");
  });

  it("handles ACCEPT and DECLINE responses and enforces user isolation", async () => {
    const { notifications, repository } = createFakeNotificationsRepo([
      {
        userId: "author-1",
        condominiumId: "condo-1",
        approved: true,
        notifyGarageRequests: true,
      },
      {
        userId: "neighbor-1",
        condominiumId: "condo-1",
        approved: true,
        notifyGarageRequests: true,
      },
      {
        userId: "neighbor-2",
        condominiumId: "condo-1",
        approved: true,
        notifyGarageRequests: true,
      },
    ]);

    const fakeReservation: ReservationDetailDto = {
      id: "res-1",
      condominiumId: "condo-1",
      targetType: "GARAGE",
      targetId: sampleListing.id,
      targetTitle: sampleListing.title,
      targetStatus: "RESERVED",
      requesterId: "neighbor-1",
      ownerId: "author-1",
      status: "PENDING_OWNER",
      createdAt: new Date().toISOString(),
      requester: {
        id: "neighbor-1",
        firstName: "Bruno",
        block: "Torre B",
        unit: "302",
        whatsappMasked: "(11) 9****-**22",
      },
      owner: {
        id: "author-1",
        firstName: "Ana",
        block: "Torre A",
        unit: "101",
        whatsappMasked: "(11) 9****-**11",
      },
    };

    const fakeReservationsService = {
      async createReservation() {
        return fakeReservation;
      },
    } as unknown as ReturnType<typeof createReservationsService>;

    const service = createNotificationsService({
      repo: repository,
      pushSender: {
        isConfigured: () => false,
        getPublicKey: () => null,
        sendToSubscriptions: async () => ({
          configured: false,
          sent: 0,
          expiredEndpoints: [],
        }),
      },
      reservationsService: fakeReservationsService,
    });

    await service.notifyGarageRequestCreated({
      actor: makeActor("author-1", "condo-1"),
      listing: sampleListing,
    });

    const n1 = notifications.find((n) => n.userId === "neighbor-1");
    const n2 = notifications.find((n) => n.userId === "neighbor-2");
    expect(n1).toBeDefined();
    expect(n2).toBeDefined();

    // neighbor-2 cannot respond to neighbor-1's notification
    await expect(
      service.respondToNotification({
        actor: makeActor("neighbor-2", "condo-1"),
        notificationId: n1?.id ?? "",
        input: { action: "DECLINE" },
      }),
    ).rejects.toMatchObject({
      code: "NOTIFICATION_NOT_FOUND",
      statusCode: 404,
    });

    // neighbor-2 declines own notification
    const declined = await service.respondToNotification({
      actor: makeActor("neighbor-2", "condo-1"),
      notificationId: n2?.id ?? "",
      input: { action: "DECLINE" },
    });
    expect(declined.notification.responseStatus).toBe("DECLINED");

    // neighbor-1 accepts own notification -> creates reservation + notifies author
    const accepted = await service.respondToNotification({
      actor: makeActor("neighbor-1", "condo-1"),
      notificationId: n1?.id ?? "",
      input: { action: "ACCEPT" },
    });
    expect(accepted.notification.responseStatus).toBe("ACCEPTED");
    expect(accepted.reservation?.id).toBe("res-1");

    const authorNotif = notifications.find(
      (n) => n.userId === "author-1" && n.type === "GARAGE_LOAN_ACCEPTED",
    );
    expect(authorNotif).toBeDefined();
  });
});
