import { registerInputSchema } from "@/modules/auth/schema";
import { createAuthService } from "@/modules/auth/service";
import { createMembershipsService } from "@/modules/memberships/service";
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
    const parsedInput = registerInputSchema.parse(body);

    const authService = createAuthService();
    const result = await authService.registerWithEmail(parsedInput);

    let memberships = result.memberships;
    let activeCondominiumId = result.activeCondominiumId;

    if (parsedInput.condominiumSlug && parsedInput.block && parsedInput.unit) {
      const membership = await createMembershipsService().requestMembership({
        userId: result.user.id,
        input: {
          condominiumSlug: parsedInput.condominiumSlug,
          block: parsedInput.block,
          unit: parsedInput.unit,
          whatsapp: parsedInput.whatsapp,
        },
      });
      memberships = [
        {
          id: membership.id,
          userId: membership.userId,
          condominiumId: membership.condominiumId,
          condominiumName: membership.condominiumName,
          condominiumSlug: membership.condominiumSlug,
          block: membership.block,
          unit: membership.unit,
          role: membership.role,
          status: membership.status,
        },
      ];
      activeCondominiumId = membership.condominiumId;
    }

    await setSessionCookie({
      userId: result.user.id,
      activeCondominiumId,
    });

    return jsonOk(
      {
        user: result.user,
        memberships,
      },
      201,
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
