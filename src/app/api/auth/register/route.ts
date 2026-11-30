import { createAuthService } from "@/modules/auth/service";
import { AppError } from "@/shared/http/errors";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { createDistributedRateLimiter } from "@/shared/security/rate-limit";
import { setSessionCookie } from "@/shared/security/session";

const registerLimiter = createDistributedRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
});

export async function POST(request: Request) {
  try {
    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    const limit = await registerLimiter.check(`register:${clientIp}`);
    if (!limit.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        429,
        `Muitas tentativas. Tente novamente em ${limit.retryAfterSeconds}s.`,
      );
    }

    await assertNotBot({ context: "POST /api/auth/register" });

    const body: unknown = await request.json();
    const authService = createAuthService();
    const result = await authService.registerWithEmail(body);

    await setSessionCookie({
      userId: result.user.id,
      activeCondominiumId: result.activeCondominiumId,
    });

    return jsonOk(
      {
        user: result.user,
        memberships: result.memberships,
      },
      201,
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
