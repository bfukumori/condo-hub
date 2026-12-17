import { createGarageService } from "@/modules/garage/service";
import { createNotificationsService } from "@/modules/notifications/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApprovedMembership();
    await assertNotBot({ context: "POST /api/garage-listings/[id]/accept" });

    const { id } = await context.params;
    const body: unknown = await request.json().catch(() => ({}));

    const listing = await createGarageService().acceptLoan({
      actor,
      id,
      input: body,
    });

    await createNotificationsService()
      .notifyGarageLoanAccepted({ actor, listing })
      .catch(() => undefined);

    return jsonOk({ listing });
  } catch (error) {
    return handleRouteError(error);
  }
}
