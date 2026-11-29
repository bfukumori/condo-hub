import { createMembershipsService } from "@/modules/memberships/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireCondominiumAdmin } from "@/shared/security/guards";

export async function GET(request: Request) {
  try {
    const actor = await requireCondominiumAdmin();
    const url = new URL(request.url);
    const statusParam = url.searchParams.get("status") ?? undefined;

    const service = createMembershipsService();
    const memberships = await service.listCondominiumMemberships({
      actor,
      query: { status: statusParam },
    });

    return jsonOk({
      condominiumId: actor.condominiumId,
      memberships,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
