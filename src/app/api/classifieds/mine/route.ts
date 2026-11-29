import { createClassifiedsService } from "@/modules/classifieds/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET() {
  try {
    const actor = await requireApprovedMembership();
    const service = createClassifiedsService();
    const items = await service.listMyClassifieds({ actor });

    return jsonOk({ items });
  } catch (error) {
    return handleRouteError(error);
  }
}
