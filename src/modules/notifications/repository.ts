import type {
  NotificationResponseStatus,
  NotificationType,
  PrismaClient,
} from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";
import type { PushSubscriptionRecord } from "./push";
import type {
  NotificationItemDto,
  NotificationTargetPreviewDto,
} from "./schema";

export interface NotificationsRepository {
  listOptedInCondominiumRecipientIds(params: {
    condominiumId: string;
    excludeUserId: string;
  }): Promise<string[]>;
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
  markAllAsReadForUser(params: {
    condominiumId: string;
    userId: string;
    now: Date;
  }): Promise<number>;
  updateGarageNotificationPreference(params: {
    condominiumId: string;
    userId: string;
    notifyGarageRequests: boolean;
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
  rows: RawNotificationRow[],
): Promise<Map<string, NotificationTargetPreviewDto>> {
  const targetIds = Array.from(
    new Set(
      rows
        .filter((r) => r.type === "GARAGE_LOAN_REQUEST" && r.targetId)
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
      status: true,
      authorId: true,
      map: {
        select: {
          floorName: true,
        },
      },
    },
  });

  const authorIds = Array.from(new Set(listings.map((l) => l.authorId)));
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

  for (const listing of listings) {
    const author = authorsMap.get(listing.authorId);
    map.set(listing.id, {
      id: listing.id,
      title: listing.title,
      availabilityText: listing.availabilityText,
      floorName: listing.map?.floorName ?? null,
      status: listing.status,
      authorId: listing.authorId,
      authorFirstName: author?.firstName ?? "Morador",
      authorBlock: author?.block ?? "-",
      authorUnit: author?.unit ?? "-",
      authorWhatsappMasked: author?.whatsappMasked ?? "",
    });
  }

  return map;
}

function mapNotificationDto(
  row: RawNotificationRow,
  targets: Map<string, NotificationTargetPreviewDto>,
): NotificationItemDto {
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
    target: row.targetId ? (targets.get(row.targetId) ?? null) : null,
  };
}

export function createNotificationsRepository(
  db?: PrismaClient,
): NotificationsRepository {
  const prisma = db ?? getPrismaClient();

  return {
    async listOptedInCondominiumRecipientIds({ condominiumId, excludeUserId }) {
      const memberships = await prisma.membership.findMany({
        where: {
          condominiumId,
          status: "APPROVED",
          notifyGarageRequests: true,
          userId: { not: excludeUserId },
        },
        select: { userId: true },
      });
      return memberships.map((m) => m.userId);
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
      return mapNotificationDto(created, new Map());
    },

    async listNotificationsForUser({ condominiumId, userId, limit = 30 }) {
      const rows = await prisma.notification.findMany({
        where: { condominiumId, userId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });

      const targets = await loadTargetsMap(prisma, condominiumId, rows);
      return rows.map((row) => mapNotificationDto(row, targets));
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
      const targets = await loadTargetsMap(prisma, condominiumId, [row]);
      return mapNotificationDto(row, targets);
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
      const targets = await loadTargetsMap(prisma, condominiumId, [refreshed]);
      return mapNotificationDto(refreshed, targets);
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

    async updateGarageNotificationPreference({
      condominiumId,
      userId,
      notifyGarageRequests,
    }) {
      const result = await prisma.membership.updateMany({
        where: { condominiumId, userId },
        data: { notifyGarageRequests },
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
