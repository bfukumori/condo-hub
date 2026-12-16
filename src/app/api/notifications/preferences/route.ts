import { createNotificationsService } from "@/modules/notifications/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function PATCH(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    const body: unknown = await request.json();

    const preferences = await createNotificationsService().updateMyPreferences({
      actor,
      input: body,
    });

    return jsonOk(preferences);
  } catch (error) {
    return handleRouteError(error);
  }
}
