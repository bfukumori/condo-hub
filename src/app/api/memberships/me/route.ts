import { createMembershipsService } from "@/modules/memberships/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireAuthenticatedUser } from "@/shared/security/guards";

export async function GET() {
  try {
    const auth = await requireAuthenticatedUser();
    const service = createMembershipsService();
    const memberships = await service.listUserMemberships(auth.user.id);
    return jsonOk({ memberships });
  } catch (error) {
    return handleRouteError(error);
  }
}
