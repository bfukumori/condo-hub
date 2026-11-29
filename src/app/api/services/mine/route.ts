import { createServicesService } from "@/modules/services/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET() {
  try {
    const actor = await requireApprovedMembership();
    const service = createServicesService();
    const posts = await service.listMyPosts({ actor });

    return jsonOk({ posts });
  } catch (error) {
    return handleRouteError(error);
  }
}
