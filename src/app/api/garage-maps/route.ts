import { createGarageService } from "@/modules/garage/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET() {
  try {
    const actor = await requireApprovedMembership();
    const service = createGarageService();
    const maps = await service.listMaps({ actor });

    return jsonOk({ maps });
  } catch (error) {
    return handleRouteError(error);
  }
}
