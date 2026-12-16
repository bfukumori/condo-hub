import { z } from "zod";
import type {
  ListingStatus,
  NotificationResponseStatus,
  NotificationType,
} from "@/generated/prisma/client";

export const updateNotificationPreferencesSchema = z.object({
  notifyGarageRequests: z.boolean(),
});

export const pushSubscriptionInputSchema = z.object({
  endpoint: z.url("Endpoint de push inválido.").max(2000),
  keys: z.object({
    p256dh: z.string().trim().min(1, "Chave p256dh obrigatória.").max(500),
    auth: z.string().trim().min(1, "Chave auth obrigatória.").max(500),
  }),
});

export const deletePushSubscriptionInputSchema = z.object({
  endpoint: z.url("Endpoint de push inválido.").max(2000),
});

export const respondNotificationInputSchema = z.object({
  action: z.enum(["READ", "ACCEPT", "DECLINE"]),
});

export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionInputSchema>;
export type RespondNotificationInput = z.infer<
  typeof respondNotificationInputSchema
>;

export interface NotificationTargetPreviewDto {
  id: string;
  title: string;
  availabilityText: string;
  floorName: string | null;
  status: ListingStatus;
  authorId: string;
  authorFirstName: string;
  authorBlock: string;
  authorUnit: string;
  authorWhatsappMasked: string;
}

export interface NotificationItemDto {
  id: string;
  condominiumId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  targetId: string | null;
  responseStatus: NotificationResponseStatus;
  readAt: string | null;
  createdAt: string;
  target: NotificationTargetPreviewDto | null;
}

export interface NotificationsListDto {
  notifications: NotificationItemDto[];
  unreadCount: number;
  notifyGarageRequests: boolean;
  pushConfigured: boolean;
  vapidPublicKey: string | null;
}
