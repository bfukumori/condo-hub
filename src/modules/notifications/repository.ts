import type {
  NotificationResponseStatus,
  NotificationType,
  PrismaClient,
  ServiceDirection,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { PushSubscriptionRecord } from "./push";
import type {
  NotificationItemDto,
  NotificationReservationTargetPreviewDto,
  NotificationServiceTargetPreviewDto,
  NotificationTargetPreviewDto,
} from "./schema";

export type NotificationChannel = "GARAGE" | "SERVICE";

export interface ServicePostSummary {
  id: string;
  title: string;
  direction: ServiceDirection;
  authorId: string;
}

export interface NotificationsRepository {
  listOptedInCondominiumRecipientIds(params: {
    condominiumId: string;
    excludeUserId: string;
    channel: NotificationChannel;
  }): Promise<string[]>;
  findServicePostSummaryInCondominium(params: {
    id: string;
    condominiumId: string;
  }): Promise<ServicePostSummary | null>;
  createManyNotifications(
    rows: Array<{
      condominiumId: string;
      userId: string;
      type: NotificationType;
      title: string;
      body: string;
      targetId: string | null;
    }>,
  ): Promise<number>;
  createNotification(row: {
    condominiumId: string;
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    targetId: string | null;
  }): Promise<NotificationItemDto>;
  listNotificationsForUser(params: {
    condominiumId: string;
    userId: string;
    limit?: number;
  }): Promise<NotificationItemDto[]>;
  countUnread(params: {
    condominiumId: string;
    userId: string;
  }): Promise<number>;
  findByIdForUser(params: {
    id: string;
    condominiumId: string;
    userId: string;
  }): Promise<NotificationItemDto | null>;
  updateNotificationForUser(params: {
    id: string;
    condominiumId: string;
    userId: string;
    data: {
      responseStatus?: NotificationResponseStatus;
      readAt?: Date | null;
    };
  }): Promise<NotificationItemDto | null>;
  updateGarageRequestNotificationForUser(params: {
    condominiumId: string;
    userId: string;
    targetId: string;
    responseStatus: NotificationResponseStatus;
    readAt?: Date | null;
  }): Promise<number>;
  updateReservationNotificationForUser(params: {
    condominiumId: string;
    userId: string;
    targetId: string;
    responseStatus: NotificationResponseStatus;
    readAt?: Date | null;
  }): Promise<number>;
  markAllAsReadForUser(params: {
    condominiumId: string;
    userId: string;
    now: Date;
  }): Promise<number>;
  updateNotificationPreferences(params: {
    condominiumId: string;
    userId: string;
    notifyGarageRequests?: boolean;
    notifyServiceRequests?: boolean;
  }): Promise<boolean>;
  upsertPushSubscription(params: {
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }): Promise<PushSubscriptionRecord>;
  deletePushSubscription(params: {
    userId: string;
    endpoint: string;
  }): Promise<boolean>;
  listPushSubscriptionsByUserIds(
    userIds: string[],
  ): Promise<PushSubscriptionRecord[]>;
  deletePushSubscriptionsByEndpoints(endpoints: string[]): Promise<number>;
}

interface RawNotificationRow {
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

function extractFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : "Morador";
}

async function loadTargetsMap(
  prisma: PrismaClient,
  condominiumId: string,
  viewerUserId: string,
  rows: RawNotificationRow[],
): Promise<Map<string, NotificationTargetPreviewDto>> {
  const targetIds = Array.from(
    new Set(
      rows
        .filter(
          (r) =>
            (r.type === "GARAGE_LOAN_REQUEST" ||
              r.type === "GARAGE_LOAN_ACCEPTED" ||
              r.type === "GARAGE_LOAN_CANCELLED") &&
            r.targetId,
        )
        .map((r) => r.targetId as string),
    ),
  );

  const map = new Map<string, NotificationTargetPreviewDto>();
  if (targetIds.length === 0) {
    return map;
  }

  const listings = await prisma.garageListing.findMany({
    where: {
      condominiumId,
      id: { in: targetIds },
    },
    select: {
      id: true,
      title: true,
      availabilityText: true,
      spotLabel: true,
      mapId: true,
      status: true,
      requesterId: true,
      lenderId: true,
      map: {
        select: {
          floorName: true,
        },
      },
    },
  });

  const participantIds = Array.from(
    new Set(
      listings.flatMap((l) =>
        l.lenderId ? [l.requesterId, l.lenderId] : [l.requesterId],
      ),
    ),
  );
  const memberships =
    participantIds.length > 0
      ? await prisma.membership.findMany({
          where: {
            condominiumId,
            userId: { in: participantIds },
          },
          select: {
            userId: true,
            block: true,
            unit: true,
            user: {
              select: {
                fullName: true,
                whatsappMasked: true,
              },
            },
          },
        })
      : [];

  const participantsMap = new Map(
    memberships.map((m) => [
      m.userId,
      {
        firstName: extractFirstName(m.user.fullName),
        block: m.block,
        unit: m.unit,
        whatsappMasked: m.user.whatsappMasked,
      },
    ]),
  );

  for (const listing of listings) {
    const requester = participantsMap.get(listing.requesterId);
    const isInvolved =
      viewerUserId === listing.requesterId ||
      (listing.lenderId !== null && viewerUserId === listing.lenderId);
    const lender =
      isInvolved && listing.lenderId
        ? participantsMap.get(listing.lenderId)
        : undefined;

    map.set(listing.id, {
      id: listing.id,
      title: listing.title,
      availabilityText: listing.availabilityText,
      status: listing.status,
      requesterId: listing.requesterId,
      requesterFirstName: requester?.firstName ?? "Morador",
      requesterBlock: requester?.block ?? "-",
      requesterUnit: requester?.unit ?? "-",
      requesterWhatsappMasked: requester?.whatsappMasked ?? "",
      lenderId: isInvolved ? listing.lenderId : null,
      lenderFirstName:
        isInvolved && listing.lenderId
          ? (lender?.firstName ?? "Morador")
          : null,
      lenderBlock:
        isInvolved && listing.lenderId ? (lender?.block ?? "-") : null,
      lenderUnit: isInvolved && listing.lenderId ? (lender?.unit ?? "-") : null,
      lenderWhatsappMasked:
        isInvolved && listing.lenderId ? (lender?.whatsappMasked ?? "") : null,
      spotLabel: isInvolved ? listing.spotLabel : null,
      mapId: isInvolved ? listing.mapId : null,
      floorName: isInvolved ? (listing.map?.floorName ?? null) : null,
    });
  }

  return map;
}

function mapNotificationDto(
  row: RawNotificationRow,
  targets: Map<string, NotificationTargetPreviewDto>,
  serviceTargets: Map<string, NotificationServiceTargetPreviewDto>,
  reservationTargets: Map<string, NotificationReservationTargetPreviewDto>,
): NotificationItemDto {
  const isGarage =
    row.type === "GARAGE_LOAN_REQUEST" ||
    row.type === "GARAGE_LOAN_ACCEPTED" ||
    row.type === "GARAGE_LOAN_CANCELLED";
  const isService =
    row.type === "SERVICE_REQUEST" || row.type === "SERVICE_OFFER_CONTACT";
  const isReservation =
    row.type === "CLASSIFIED_RESERVATION_CREATED" ||
    row.type === "CLASSIFIED_RESERVATION_CONFIRMED" ||
    row.type === "CLASSIFIED_RESERVATION_CANCELLED";

  return {
    id: row.id,
    condominiumId: row.condominiumId,
    userId: row.userId,
    type: row.type,
    title: row.title,
    body: row.body,
    targetId: row.targetId,
    responseStatus: row.responseStatus,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    target:
      isGarage && row.targetId ? (targets.get(row.targetId) ?? null) : null,
    serviceTarget:
      isService && row.targetId
        ? (serviceTargets.get(row.targetId) ?? null)
        : null,
    reservationTarget:
      isReservation && row.targetId
        ? (reservationTargets.get(row.targetId) ?? null)
        : null,
  };
}

async function loadReservationTargetsMap(
  prisma: PrismaClient,
  condominiumId: string,
  viewerUserId: string,
  rows: RawNotificationRow[],
): Promise<Map<string, NotificationReservationTargetPreviewDto>> {
  const targetIds = Array.from(
    new Set(
      rows
        .filter(
          (r) =>
            (r.type === "CLASSIFIED_RESERVATION_CREATED" ||
              r.type === "CLASSIFIED_RESERVATION_CONFIRMED" ||
              r.type === "CLASSIFIED_RESERVATION_CANCELLED") &&
            r.targetId,
        )
        .map((r) => r.targetId as string),
    ),
  );

  const map = new Map<string, NotificationReservationTargetPreviewDto>();
  if (targetIds.length === 0) {
    return map;
  }

  const reservations = await prisma.reservation.findMany({
    where: {
      condominiumId,
      id: { in: targetIds },
    },
    select: {
      id: true,
      status: true,
      targetType: true,
      targetId: true,
      ownerId: true,
      requesterId: true,
    },
  });

  const visibleReservations = reservations.filter(
    (r) => r.ownerId === viewerUserId || r.requesterId === viewerUserId,
  );
  if (visibleReservations.length === 0) {
    return map;
  }

  const classifiedIds = Array.from(
    new Set(
      visibleReservations
        .filter((r) => r.targetType === "CLASSIFIED")
        .map((r) => r.targetId),
    ),
  );
  const participantIds = Array.from(
    new Set(visibleReservations.flatMap((r) => [r.ownerId, r.requesterId])),
  );

  const [classifieds, memberships] = await Promise.all([
    classifiedIds.length > 0
      ? prisma.classifiedItem.findMany({
          where: { condominiumId, id: { in: classifiedIds } },
          select: { id: true, title: true, status: true },
        })
      : Promise.resolve([]),
    participantIds.length > 0
      ? prisma.membership.findMany({
          where: { condominiumId, userId: { in: participantIds } },
          select: {
            userId: true,
            block: true,
            unit: true,
            user: {
              select: {
                fullName: true,
                whatsappMasked: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const classifiedMap = new Map(classifieds.map((c) => [c.id, c]));
  const participantsMap = new Map(
    memberships.map((m) => [
      m.userId,
      {
        firstName: extractFirstName(m.user.fullName),
        block: m.block,
        unit: m.unit,
        whatsappMasked: m.user.whatsappMasked,
      },
    ]),
  );

  for (const res of visibleReservations) {
    const item = classifiedMap.get(res.targetId);
    const owner = participantsMap.get(res.ownerId);
    const requester = participantsMap.get(res.requesterId);

    map.set(res.id, {
      id: res.id,
      status: res.status,
      targetId: res.targetId,
      targetTitle: item?.title ?? "Anúncio",
      targetStatus: item?.status ?? "AVAILABLE",
      ownerId: res.ownerId,
      ownerFirstName: owner?.firstName ?? "Morador",
      ownerBlock: owner?.block ?? "-",
      ownerUnit: owner?.unit ?? "-",
      ownerWhatsappMasked: owner?.whatsappMasked ?? "",
      requesterId: res.requesterId,
      requesterFirstName: requester?.firstName ?? "Morador",
      requesterBlock: requester?.block ?? "-",
      requesterUnit: requester?.unit ?? "-",
      requesterWhatsappMasked: requester?.whatsappMasked ?? "",
    });
  }

  return map;
}

async function loadServiceTargetsMap(
  prisma: PrismaClient,
  condominiumId: string,
  rows: RawNotificationRow[],
): Promise<Map<string, NotificationServiceTargetPreviewDto>> {
  const targetIds = Array.from(
    new Set(
      rows
        .filter(
          (r) =>
            (r.type === "SERVICE_REQUEST" ||
              r.type === "SERVICE_OFFER_CONTACT") &&
            r.targetId,
        )
        .map((r) => r.targetId as string),
    ),
  );

  const map = new Map<string, NotificationServiceTargetPreviewDto>();
  if (targetIds.length === 0) {
    return map;
  }

  const posts = await prisma.servicePost.findMany({
    where: {
      condominiumId,
      id: { in: targetIds },
    },
    select: {
      id: true,
      title: true,
      category: true,
      direction: true,
      priceCents: true,
      status: true,
      authorId: true,
    },
  });

  const authorIds = Array.from(new Set(posts.map((p) => p.authorId)));
  const memberships =
    authorIds.length > 0
      ? await prisma.membership.findMany({
          where: {
            condominiumId,
            userId: { in: authorIds },
          },
          select: {
            userId: true,
            block: true,
            unit: true,
            user: {
              select: {
                fullName: true,
                whatsappMasked: true,
              },
            },
          },
        })
      : [];

  const authorsMap = new Map(
    memberships.map((m) => [
      m.userId,
      {
        firstName: extractFirstName(m.user.fullName),
        block: m.block,
        unit: m.unit,
        whatsappMasked: m.user.whatsappMasked,
      },
    ]),
  );

  for (const post of posts) {
    const author = authorsMap.get(post.authorId);
    map.set(post.id, {
      id: post.id,
      title: post.title,
      category: post.category,
      direction: post.direction,
      priceCents: post.priceCents,
      status: post.status,
      authorId: post.authorId,
      authorFirstName: author?.firstName ?? "Morador",
      authorBlock: author?.block ?? "-",
      authorUnit: author?.unit ?? "-",
      authorWhatsappMasked: author?.whatsappMasked ?? "",
    });
  }

  return map;
}

export function createNotificationsRepository(
  db?: PrismaClient,
): NotificationsRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async listOptedInCondominiumRecipientIds({
      condominiumId,
      excludeUserId,
      channel,
    }) {
      const memberships = await prisma.membership.findMany({
        where: {
          condominiumId,
          status: "APPROVED",
          ...(channel === "GARAGE"
            ? { notifyGarageRequests: true }
            : { notifyServiceRequests: true }),
          userId: { not: excludeUserId },
        },
        select: { userId: true },
      });
      return memberships.map((m) => m.userId);
    },

    async findServicePostSummaryInCondominium({ id, condominiumId }) {
      return prisma.servicePost.findFirst({
        where: { id, condominiumId },
        select: {
          id: true,
          title: true,
          direction: true,
          authorId: true,
        },
      });
    },

    async createManyNotifications(rows) {
      if (rows.length === 0) {
        return 0;
      }
      const result = await prisma.notification.createMany({
        data: rows.map((r) => ({
          condominiumId: r.condominiumId,
          userId: r.userId,
          type: r.type,
          title: r.title,
          body: r.body,
          targetId: r.targetId,
        })),
      });
      return result.count;
    },

    async createNotification(row) {
      const created = await prisma.notification.create({
        data: {
          condominiumId: row.condominiumId,
          userId: row.userId,
          type: row.type,
          title: row.title,
          body: row.body,
          targetId: row.targetId,
        },
      });
      return mapNotificationDto(created, new Map(), new Map(), new Map());
    },

    async listNotificationsForUser({ condominiumId, userId, limit = 30 }) {
      const rows = await prisma.notification.findMany({
        where: { condominiumId, userId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });

      const [targets, serviceTargets, reservationTargets] = await Promise.all([
        loadTargetsMap(prisma, condominiumId, userId, rows),
        loadServiceTargetsMap(prisma, condominiumId, rows),
        loadReservationTargetsMap(prisma, condominiumId, userId, rows),
      ]);
      return rows.map((row) =>
        mapNotificationDto(row, targets, serviceTargets, reservationTargets),
      );
    },

    async countUnread({ condominiumId, userId }) {
      return prisma.notification.count({
        where: {
          condominiumId,
          userId,
          readAt: null,
        },
      });
    },

    async findByIdForUser({ id, condominiumId, userId }) {
      const row = await prisma.notification.findFirst({
        where: { id, condominiumId, userId },
      });
      if (!row) {
        return null;
      }
      const [targets, serviceTargets, reservationTargets] = await Promise.all([
        loadTargetsMap(prisma, condominiumId, userId, [row]),
        loadServiceTargetsMap(prisma, condominiumId, [row]),
        loadReservationTargetsMap(prisma, condominiumId, userId, [row]),
      ]);
      return mapNotificationDto(
        row,
        targets,
        serviceTargets,
        reservationTargets,
      );
    },

    async updateNotificationForUser({ id, condominiumId, userId, data }) {
      const updated = await prisma.notification.updateMany({
        where: { id, condominiumId, userId },
        data,
      });
      if (updated.count === 0) {
        return null;
      }
      const refreshed = await prisma.notification.findFirst({
        where: { id, condominiumId, userId },
      });
      if (!refreshed) {
        return null;
      }
      const [targets, serviceTargets, reservationTargets] = await Promise.all([
        loadTargetsMap(prisma, condominiumId, userId, [refreshed]),
        loadServiceTargetsMap(prisma, condominiumId, [refreshed]),
        loadReservationTargetsMap(prisma, condominiumId, userId, [refreshed]),
      ]);
      return mapNotificationDto(
        refreshed,
        targets,
        serviceTargets,
        reservationTargets,
      );
    },

    async updateGarageRequestNotificationForUser({
      condominiumId,
      userId,
      targetId,
      responseStatus,
      readAt,
    }) {
      const result = await prisma.notification.updateMany({
        where: {
          condominiumId,
          userId,
          type: "GARAGE_LOAN_REQUEST",
          targetId,
        },
        data: {
          responseStatus,
          ...(readAt !== undefined ? { readAt } : {}),
        },
      });
      return result.count;
    },

    async updateReservationNotificationForUser({
      condominiumId,
      userId,
      targetId,
      responseStatus,
      readAt,
    }) {
      const result = await prisma.notification.updateMany({
        where: {
          condominiumId,
          userId,
          type: "CLASSIFIED_RESERVATION_CREATED",
          targetId,
        },
        data: {
          responseStatus,
          ...(readAt !== undefined ? { readAt } : {}),
        },
      });
      return result.count;
    },

    async markAllAsReadForUser({ condominiumId, userId, now }) {
      const result = await prisma.notification.updateMany({
        where: {
          condominiumId,
          userId,
          readAt: null,
        },
        data: { readAt: now },
      });
      return result.count;
    },

    async updateNotificationPreferences({
      condominiumId,
      userId,
      notifyGarageRequests,
      notifyServiceRequests,
    }) {
      const result = await prisma.membership.updateMany({
        where: { condominiumId, userId },
        data: {
          ...(notifyGarageRequests !== undefined
            ? { notifyGarageRequests }
            : {}),
          ...(notifyServiceRequests !== undefined
            ? { notifyServiceRequests }
            : {}),
        },
      });
      return result.count > 0;
    },

    async upsertPushSubscription({ userId, endpoint, p256dh, auth }) {
      return prisma.pushSubscription.upsert({
        where: { endpoint },
        update: { userId, p256dh, auth },
        create: { userId, endpoint, p256dh, auth },
      });
    },

    async deletePushSubscription({ userId, endpoint }) {
      const result = await prisma.pushSubscription.deleteMany({
        where: { userId, endpoint },
      });
      return result.count > 0;
    },

    async listPushSubscriptionsByUserIds(userIds) {
      if (userIds.length === 0) {
        return [];
      }
      return prisma.pushSubscription.findMany({
        where: { userId: { in: userIds } },
      });
    },

    async deletePushSubscriptionsByEndpoints(endpoints) {
      if (endpoints.length === 0) {
        return 0;
      }
      const result = await prisma.pushSubscription.deleteMany({
        where: { endpoint: { in: endpoints } },
      });
      return result.count;
    },
  };
}
