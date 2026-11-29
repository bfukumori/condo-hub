import { createMembershipsService } from "@/modules/memberships/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireCondominiumAdmin } from "@/shared/security/guards";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireCondominiumAdmin();
    const { id } = await context.params;
    const body: unknown = await request.json();

    const service = createMembershipsService();
    const membership = await service.reviewCondominiumMembership({
      actor,
      membershipId: id,
      input: body,
    });

    return jsonOk({ membership });
  } catch (error) {
    return handleRouteError(error);
  }
}
