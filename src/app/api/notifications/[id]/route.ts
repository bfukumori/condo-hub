import { createNotificationsService } from "@/modules/notifications/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApprovedMembership();
    const { id } = await context.params;
    const body: unknown = await request.json();

    const result = await createNotificationsService().respondToNotification({
      actor,
      notificationId: id,
      input: body,
    });

    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
