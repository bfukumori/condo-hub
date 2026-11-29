import { createClassifiedsService } from "@/modules/classifieds/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApprovedMembership();
    const { id } = await context.params;

    const service = createClassifiedsService();
    const item = await service.renewClassified({ actor, id });

    return jsonOk({ item });
  } catch (error) {
    return handleRouteError(error);
  }
}
