import { createGarageService } from "@/modules/garage/service";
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

    const service = createGarageService();
    const listing = await service.updateListingStatus({
      actor,
      id,
      input: body,
    });

    return jsonOk({ listing });
  } catch (error) {
    return handleRouteError(error);
  }
}
