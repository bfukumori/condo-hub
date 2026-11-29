import { handleRouteError, jsonOk } from "@/shared/http/response";
import { clearSessionCookie } from "@/shared/security/session";

export async function POST() {
  try {
    await clearSessionCookie();
    return jsonOk({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
