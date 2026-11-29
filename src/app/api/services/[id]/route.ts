import { createServicesService } from "@/modules/services/service";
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

    const service = createServicesService();
    const post = await service.updatePostStatus({
      actor,
      id,
      input: body,
    });

    return jsonOk({ post });
  } catch (error) {
    return handleRouteError(error);
  }
}
