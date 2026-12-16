import { createNotificationsService } from "@/modules/notifications/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function POST(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    const body: unknown = await request.json();

    const result = await createNotificationsService().savePushSubscription({
      actor,
      input: body,
    });

    return jsonOk(result, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    const body: unknown = await request.json();

    const result = await createNotificationsService().removePushSubscription({
      actor,
      input: body,
    });

    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
