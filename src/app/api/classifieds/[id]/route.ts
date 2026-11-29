import { createClassifiedsService } from "@/modules/classifieds/service";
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

    const service = createClassifiedsService();
    const item = await service.updateClassified({
      actor,
      id,
      input: body,
    });

    return jsonOk({ item });
  } catch (error) {
    return handleRouteError(error);
  }
}
