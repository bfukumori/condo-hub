import { createContactsService } from "@/modules/contacts/service";
import { createNotificationsService } from "@/modules/notifications/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { requireApprovedMembership } from "@/shared/security/guards";
import { createDistributedRateLimiter } from "@/shared/security/rate-limit";

const whatsappRouteRateLimiter = createDistributedRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 15,
});

export async function POST(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    await assertNotBot({ context: "POST /api/contacts/whatsapp-link" });

    const body: unknown = await request.json();

    const service = createContactsService({
      rateLimiter: whatsappRouteRateLimiter,
    });
    const result = await service.generateWhatsappLink({ actor, input: body });

    if (
      typeof body === "object" &&
      body !== null &&
      "targetType" in body &&
      "targetId" in body &&
      body.targetType === "SERVICE" &&
      typeof body.targetId === "string"
    ) {
      await createNotificationsService()
        .notifyServiceOfferContacted({ actor, servicePostId: body.targetId })
        .catch(() => undefined);
    }

    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
