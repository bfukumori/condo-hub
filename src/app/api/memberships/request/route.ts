import { createMembershipsService } from "@/modules/memberships/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { requireAuthenticatedUser } from "@/shared/security/guards";
import { setSessionCookie } from "@/shared/security/session";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    await assertNotBot({ context: "POST /api/memberships/request" });

    const body: unknown = await request.json();

    const service = createMembershipsService();
    const membership = await service.requestMembership({
      userId: auth.user.id,
      input: body,
    });

    await setSessionCookie({
      userId: auth.user.id,
      activeCondominiumId: membership.condominiumId,
    });

    return jsonOk({ membership }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
