import { describe, expect, it } from "vitest";
import type {
  NotificationResponseStatus,
  NotificationType,
} from "@/generated/prisma/client";
import type { GarageListingDto } from "@/modules/garage/schema";
import type { createGarageService } from "@/modules/garage/service";
import type { ReservationDetailDto } from "@/modules/reservations/schema";
import type { ServicePostDto } from "@/modules/services/schema";
import type { ApprovedMembershipContext } from "@/shared/security/guards";
import type { PushSubscriptionRecord, WebPushSender } from "../push";
import type {
  NotificationsRepository,
  ServicePostSummary,
} from "../repository";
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
  notifyServiceRequests = true,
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
      notifyServiceRequests,
    },
  };
}

function createFakeNotificationsRepo(
  memberships: Array<{
    userId: string;
    condominiumId: string;
    approved: boolean;
    notifyGarageRequests: boolean;
    notifyServiceRequests?: boolean;
  }>,
  servicePosts: Array<ServicePostSummary & { condominiumId: string }> = [],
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
      serviceTarget: null,
      reservationTarget: null,
    };
  }

  const repository: NotificationsRepository = {
    async listOptedInCondominiumRecipientIds({
      condominiumId,
      excludeUserId,
      channel,
    }) {
      return memberships
        .filter(
          (m) =>
            m.condominiumId === condominiumId &&
            m.approved &&
            (channel === "GARAGE"
              ? m.notifyGarageRequests
              : (m.notifyServiceRequests ?? true)) &&
            m.userId !== excludeUserId,
        )
        .map((m) => m.userId);
    },
    async findServicePostSummaryInCondominium({ id, condominiumId }) {
      const found = servicePosts.find(
        (p) => p.id === id && p.condominiumId === condominiumId,
      );
      return found
        ? {
            id: found.id,
            title: found.title,
            direction: found.direction,
            authorId: found.authorId,
          }
        : null;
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
    async updateGarageRequestNotificationForUser({
      condominiumId,
      userId,
      targetId,
      responseStatus,
      readAt,
    }) {
      let count = 0;
      for (const n of notifications) {
        if (
          n.condominiumId === condominiumId &&
          n.userId === userId &&
          n.type === "GARAGE_LOAN_REQUEST" &&
          n.targetId === targetId
        ) {
          n.responseStatus = responseStatus;
          if (readAt !== undefined) {
            n.readAt = readAt;
          }
          count += 1;
        }
      }
      return count;
    },
    async updateReservationNotificationForUser({
      condominiumId,
      userId,
      targetId,
      responseStatus,
      readAt,
    }) {
      let count = 0;
      for (const n of notifications) {
        if (
          n.condominiumId === condominiumId &&
          n.userId === userId &&
          n.type === "CLASSIFIED_RESERVATION_CREATED" &&
          n.targetId === targetId
        ) {
          n.responseStatus = responseStatus;
          if (readAt !== undefined) {
            n.readAt = readAt;
          }
          count += 1;
        }
      }
      return count;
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
    async updateNotificationPreferences({
      condominiumId,
      userId,
      notifyGarageRequests,
      notifyServiceRequests,
    }) {
      const target = memberships.find(
        (m) => m.condominiumId === condominiumId && m.userId === userId,
      );
      if (!target) return false;
      if (notifyGarageRequests !== undefined) {
        target.notifyGarageRequests = notifyGarageRequests;
      }
      if (notifyServiceRequests !== undefined) {
        target.notifyServiceRequests = notifyServiceRequests;
      }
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
    requesterId: "author-1",
    lenderId: null,
    mapId: null,
    floorName: null,
    title: "Vaga para visita hoje à noite",
    availabilityText: "Hoje (16/12), das 19:00 às 23:00",
    notes: null,
    spotLabel: null,
    pinX: null,
    pinY: null,
    status: "OPEN",
    acceptedAt: null,
    endsAt: null,
    createdAt: new Date().toISOString(),
    requester: {
      id: "author-1",
      firstName: "Ana",
      block: "Torre A",
      unit: "101",
      whatsappMasked: "(11) 9****-**11",
    },
    lender: null,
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

    const acceptedListing: GarageListingDto = {
      ...sampleListing,
      lenderId: "neighbor-1",
      spotLabel: "Vaga 42 • Subsolo 1",
      status: "ACCEPTED",
      acceptedAt: new Date().toISOString(),
      lender: {
        id: "neighbor-1",
        firstName: "Bruno",
        block: "Torre B",
        unit: "302",
        whatsappMasked: "(11) 9****-**22",
      },
    };

    const fakeGarageService = {
      async acceptLoan(params: { input?: { spotLabel?: string | null } }) {
        expect(params.input?.spotLabel).toBe("Vaga 42 • Subsolo 1");
        return acceptedListing;
      },
    } as unknown as ReturnType<typeof createGarageService>;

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
      garageService: fakeGarageService,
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

    // neighbor-1 accepts own notification -> accepts loan + notifies requester with spotLabel
    const accepted = await service.respondToNotification({
      actor: makeActor("neighbor-1", "condo-1"),
      notificationId: n1?.id ?? "",
      input: { action: "ACCEPT", spotLabel: "Vaga 42 • Subsolo 1" },
    });
    expect(accepted.notification.responseStatus).toBe("ACCEPTED");
    expect(accepted.listing?.id).toBe(sampleListing.id);
    expect(accepted.listing?.status).toBe("ACCEPTED");

    const authorNotif = notifications.find(
      (n) => n.userId === "author-1" && n.type === "GARAGE_LOAN_ACCEPTED",
    );
    expect(authorNotif).toBeDefined();
    expect(authorNotif?.body).toContain("Vaga: Vaga 42 • Subsolo 1");
  });

  it("broadcasts service requests to opted-in residents and notifies only the offer owner on contact", async () => {
    const memberships = [
      {
        userId: "author-1",
        condominiumId: "condo-1",
        approved: true,
        notifyGarageRequests: true,
        notifyServiceRequests: true,
      },
      {
        userId: "neighbor-service-in",
        condominiumId: "condo-1",
        approved: true,
        notifyGarageRequests: false,
        notifyServiceRequests: true,
      },
      {
        userId: "neighbor-service-out",
        condominiumId: "condo-1",
        approved: true,
        notifyGarageRequests: true,
        notifyServiceRequests: false,
      },
      {
        userId: "neighbor-pending",
        condominiumId: "condo-1",
        approved: false,
        notifyGarageRequests: true,
        notifyServiceRequests: true,
      },
    ];

    const offerPost: ServicePostDto = {
      id: "srv-offer-1",
      condominiumId: "condo-1",
      authorId: "author-1",
      direction: "OFFER",
      category: "ESTETICA",
      title: "Manicure domiciliar",
      description: "Atendimento com hora marcada.",
      availability: "Sábados",
      priceCents: 6000,
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      author: {
        id: "author-1",
        firstName: "Ana",
        block: "Torre A",
        unit: "101",
        whatsappMasked: "(11) 9****-**11",
      },
    };

    const requestPost: ServicePostDto = {
      ...offerPost,
      id: "srv-req-1",
      direction: "REQUEST",
      category: "SAUDE",
      title: "Procuro fisioterapeuta",
    };

    const { notifications, repository } = createFakeNotificationsRepo(
      memberships,
      [
        {
          id: offerPost.id,
          condominiumId: "condo-1",
          title: offerPost.title,
          direction: "OFFER",
          authorId: "author-1",
        },
        {
          id: requestPost.id,
          condominiumId: "condo-1",
          title: requestPost.title,
          direction: "REQUEST",
          authorId: "author-1",
        },
      ],
    );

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
    });

    // Request broadcasts only to opted-in approved neighbors
    const broadcastResult = await service.notifyServiceRequestCreated({
      actor: makeActor("author-1", "condo-1"),
      post: requestPost,
    });
    expect(broadcastResult.notifiedCount).toBe(1);
    expect(
      notifications.filter((n) => n.type === "SERVICE_REQUEST"),
    ).toHaveLength(1);
    expect(notifications[0]?.userId).toBe("neighbor-service-in");

    // Offer creation does NOT broadcast
    const offerBroadcast = await service.notifyServiceRequestCreated({
      actor: makeActor("author-1", "condo-1"),
      post: offerPost,
    });
    expect(offerBroadcast.notifiedCount).toBe(0);

    // Contacting an OFFER notifies ONLY the offer author
    const contactRes = await service.notifyServiceOfferContacted({
      actor: makeActor("neighbor-service-out", "condo-1"),
      servicePostId: offerPost.id,
    });
    expect(contactRes.notified).toBe(true);
    const offerNotifs = notifications.filter(
      (n) => n.type === "SERVICE_OFFER_CONTACT",
    );
    expect(offerNotifs).toHaveLength(1);
    expect(offerNotifs[0]?.userId).toBe("author-1");

    // Contacting a REQUEST or self-contact does not trigger SERVICE_OFFER_CONTACT
    const reqContact = await service.notifyServiceOfferContacted({
      actor: makeActor("neighbor-service-out", "condo-1"),
      servicePostId: requestPost.id,
    });
    expect(reqContact.notified).toBe(false);

    // Updating notifyServiceRequests independently works
    const prefs = await service.updateMyPreferences({
      actor: makeActor("neighbor-service-in", "condo-1", false, true),
      input: { notifyServiceRequests: false },
    });
    expect(prefs).toEqual({
      notifyGarageRequests: false,
      notifyServiceRequests: false,
    });
  });

  it("notifies the requester when the lender cancels and notifies the lender when the requester cancels", async () => {
    const { notifications, repository } = createFakeNotificationsRepo([]);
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
    });

    await service.notifyGarageLoanCancelled({
      actor: makeActor("lender-1", "condo-1"),
      listing: sampleListing,
      previousLenderId: "lender-1",
      previousLender: {
        id: "lender-1",
        firstName: "Carlos",
        block: "Torre B",
        unit: "204",
        whatsappMasked: "(11) 9****-**44",
      },
    });

    const requesterWarning = notifications.find(
      (n) => n.userId === "author-1" && n.type === "GARAGE_LOAN_CANCELLED",
    );
    expect(requesterWarning).toBeDefined();
    expect(requesterWarning?.body).toContain("não está mais reservada");

    await service.notifyGarageLoanCancelled({
      actor: makeActor("author-1", "condo-1"),
      listing: sampleListing,
      previousLenderId: "lender-1",
      previousLender: {
        id: "lender-1",
        firstName: "Carlos",
        block: "Torre B",
        unit: "204",
        whatsappMasked: "(11) 9****-**44",
      },
    });

    const lenderNotice = notifications.find(
      (n) => n.userId === "lender-1" && n.type === "GARAGE_LOAN_CANCELLED",
    );
    expect(lenderNotice).toBeDefined();
    expect(lenderNotice?.body).toContain("Sua vaga está liberada");
  });

  it("notifies owner on classified reservation and notifies involved party on confirm/cancel", async () => {
    const { notifications, repository } = createFakeNotificationsRepo([]);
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
    });

    const sampleReservation: ReservationDetailDto = {
      id: "res-1",
      condominiumId: "condo-1",
      targetType: "CLASSIFIED",
      targetId: "item-1",
      targetTitle: "Bicicleta Aro 29",
      targetStatus: "RESERVED",
      requesterId: "buyer-1",
      ownerId: "seller-1",
      status: "PENDING_OWNER",
      createdAt: new Date().toISOString(),
      requester: {
        id: "buyer-1",
        firstName: "Lucas",
        block: "Torre B",
        unit: "202",
        whatsappMasked: "(11) 9****-**22",
      },
      owner: {
        id: "seller-1",
        firstName: "Mariana",
        block: "Torre A",
        unit: "101",
        whatsappMasked: "(11) 9****-**11",
      },
    };

    await service.notifyClassifiedReservationCreated({
      actor: makeActor("buyer-1", "condo-1"),
      reservation: sampleReservation,
    });

    const ownerCreatedNotif = notifications.find(
      (n) =>
        n.userId === "seller-1" && n.type === "CLASSIFIED_RESERVATION_CREATED",
    );
    expect(ownerCreatedNotif).toBeDefined();
    expect(ownerCreatedNotif?.body).toContain("Bicicleta Aro 29");

    await service.notifyClassifiedReservationReviewed({
      actor: makeActor("seller-1", "condo-1"),
      reservation: { ...sampleReservation, status: "CONFIRMED" },
      action: "CONFIRM",
      completeListing: false,
    });

    expect(ownerCreatedNotif?.responseStatus).toBe("ACCEPTED");
    const buyerConfirmedNotif = notifications.find(
      (n) =>
        n.userId === "buyer-1" && n.type === "CLASSIFIED_RESERVATION_CONFIRMED",
    );
    expect(buyerConfirmedNotif).toBeDefined();
    expect(buyerConfirmedNotif?.body).toContain("confirmada");

    await service.notifyClassifiedReservationReviewed({
      actor: makeActor("buyer-1", "condo-1"),
      reservation: {
        ...sampleReservation,
        status: "CANCELLED",
        targetStatus: "AVAILABLE",
      },
      action: "CANCEL",
      completeListing: false,
    });

    const ownerCancelledNotif = notifications.find(
      (n) =>
        n.userId === "seller-1" &&
        n.type === "CLASSIFIED_RESERVATION_CANCELLED",
    );
    expect(ownerCancelledNotif).toBeDefined();
    expect(ownerCancelledNotif?.body).toContain("voltou a ficar disponível");
  });
});
