import { createNotificationsService } from "@/modules/notifications/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET() {
  try {
    const actor = await requireApprovedMembership();
    const result = await createNotificationsService().listMyNotifications({
      actor,
    });
    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
