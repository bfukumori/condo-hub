import { createMembershipsService } from "@/modules/memberships/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const service = createMembershipsService();
    const condominium = await service.getCondominiumBySlug(slug);
    return jsonOk({ condominium });
  } catch (error) {
    return handleRouteError(error);
  }
}
