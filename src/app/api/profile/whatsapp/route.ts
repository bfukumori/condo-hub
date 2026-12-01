import { createAuthService } from "@/modules/auth/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireAuthenticatedUser } from "@/shared/security/guards";

export async function PATCH(request: Request) {
  try {
    const actor = await requireAuthenticatedUser();
    const body: unknown = await request.json();
    const user = await createAuthService().updateMyWhatsapp(
      actor.user.id,
      body,
    );

    return jsonOk({ user });
  } catch (error) {
    return handleRouteError(error);
  }
}
