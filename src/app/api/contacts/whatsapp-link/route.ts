import { createContactsService } from "@/modules/contacts/service";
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

    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
