import { createAuthService } from "@/modules/auth/service";
import { AppError } from "@/shared/http/errors";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { createDistributedRateLimiter } from "@/shared/security/rate-limit";
import { setSessionCookie } from "@/shared/security/session";

const loginLimiter = createDistributedRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
});

export async function POST(request: Request) {
  try {
    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    const limit = await loginLimiter.check(`login:${clientIp}`);
    if (!limit.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        429,
        `Muitas tentativas de login. Aguarde ${limit.retryAfterSeconds}s.`,
      );
    }

    await assertNotBot({ context: "POST /api/auth/login" });

    const body: unknown = await request.json();
    const authService = createAuthService();
    const result = await authService.loginWithEmail(body);

    await setSessionCookie({
      userId: result.user.id,
      activeCondominiumId: result.activeCondominiumId,
    });

    return jsonOk({
      user: result.user,
      memberships: result.memberships,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
