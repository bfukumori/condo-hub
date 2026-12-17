import { z } from "zod";
import type {
  GarageLoanStatus,
  ListingStatus,
  NotificationResponseStatus,
  NotificationType,
  ReservationStatus,
  ServiceCategory,
  ServiceDirection,
  ServicePostStatus,
} from "@/generated/prisma/client";

export const updateNotificationPreferencesSchema = z
  .object({
    notifyGarageRequests: z.boolean().optional(),
    notifyServiceRequests: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.notifyGarageRequests !== undefined ||
      v.notifyServiceRequests !== undefined,
    {
      message: "Informe ao menos uma preferência para atualizar.",
    },
  );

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

const normalizedCoordSchema = z
  .number()
  .min(0, "Coordenada deve estar entre 0 e 1.")
  .max(1, "Coordenada deve estar entre 0 e 1.");

export const respondNotificationInputSchema = z
  .object({
    action: z.enum(["READ", "ACCEPT", "DECLINE"]),
    spotLabel: z
      .string()
      .trim()
      .max(100, "Identificação da vaga muito longa.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    mapId: z.uuid("Identificador da planta inválido.").nullable().optional(),
    pinX: normalizedCoordSchema.nullable().optional(),
    pinY: normalizedCoordSchema.nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const hasMap = value.mapId !== undefined && value.mapId !== null;
    const hasPinX = value.pinX !== undefined && value.pinX !== null;
    const hasPinY = value.pinY !== undefined && value.pinY !== null;

    if (hasMap && (!hasPinX || !hasPinY)) {
      ctx.addIssue({
        code: "custom",
        path: ["pinX"],
        message: "Toque na planta para marcar a posição da vaga.",
      });
    }

    if (!hasMap && (hasPinX || hasPinY)) {
      ctx.addIssue({
        code: "custom",
        path: ["mapId"],
        message: "Selecione o pavimento correspondente ao pino marcado.",
      });
    }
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
  status: GarageLoanStatus;
  requesterId: string;
  requesterFirstName: string;
  requesterBlock: string;
  requesterUnit: string;
  requesterWhatsappMasked: string;
  lenderId: string | null;
  lenderFirstName: string | null;
  lenderBlock: string | null;
  lenderUnit: string | null;
  lenderWhatsappMasked: string | null;
  spotLabel: string | null;
  mapId: string | null;
  floorName: string | null;
}

export interface NotificationServiceTargetPreviewDto {
  id: string;
  title: string;
  category: ServiceCategory;
  direction: ServiceDirection;
  priceCents: number | null;
  status: ServicePostStatus;
  authorId: string;
  authorFirstName: string;
  authorBlock: string;
  authorUnit: string;
  authorWhatsappMasked: string;
}

export interface NotificationReservationTargetPreviewDto {
  id: string;
  status: ReservationStatus;
  targetId: string;
  targetTitle: string;
  targetStatus: ListingStatus;
  ownerId: string;
  ownerFirstName: string;
  ownerBlock: string;
  ownerUnit: string;
  ownerWhatsappMasked: string;
  requesterId: string;
  requesterFirstName: string;
  requesterBlock: string;
  requesterUnit: string;
  requesterWhatsappMasked: string;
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
  serviceTarget: NotificationServiceTargetPreviewDto | null;
  reservationTarget: NotificationReservationTargetPreviewDto | null;
}

export interface NotificationsListDto {
  notifications: NotificationItemDto[];
  unreadCount: number;
  notifyGarageRequests: boolean;
  notifyServiceRequests: boolean;
  pushConfigured: boolean;
  vapidPublicKey: string | null;
}
