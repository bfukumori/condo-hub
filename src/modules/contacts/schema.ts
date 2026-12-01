import { z } from "zod";

export const CONTACT_TARGET_TYPES = [
  "GARAGE",
  "CLASSIFIED",
  "SERVICE",
  "RESERVATION",
] as const;

export type ContactTargetType = (typeof CONTACT_TARGET_TYPES)[number];

export const createWhatsappLinkInputSchema = z.object({
  targetType: z.enum(CONTACT_TARGET_TYPES),
  targetId: z.uuid("Identificador inválido."),
});

export type CreateWhatsappLinkInput = z.infer<
  typeof createWhatsappLinkInputSchema
>;

export interface WhatsappLinkResultDto {
  whatsappUrl: string;
  recipientFirstName: string;
  whatsappMasked: string;
}

export interface ContactAuditLogEntry {
  event: "WHATSAPP_LINK_GENERATED";
  timestamp: string;
  condominiumId: string;
  requesterId: string;
  targetType: ContactTargetType;
  targetId: string;
  authorId: string;
  recipientMasked: string;
}
