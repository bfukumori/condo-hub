import { createAuthService } from "@/modules/auth/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireAuthenticatedUser } from "@/shared/security/guards";

export async function GET() {
  try {
    const auth = await requireAuthenticatedUser();
    const authService = createAuthService();
    const profile = await authService.getCurrentSessionProfile(
      auth.user.id,
      auth.session.activeCondominiumId,
    );

    return jsonOk(profile);
  } catch (error) {
    return handleRouteError(error);
  }
}
