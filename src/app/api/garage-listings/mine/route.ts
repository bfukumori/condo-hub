import { createGarageService } from "@/modules/garage/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET() {
  try {
    const actor = await requireApprovedMembership();
    const service = createGarageService();
    const listings = await service.listMyListings({ actor });

    return jsonOk({ listings });
  } catch (error) {
    return handleRouteError(error);
  }
}
