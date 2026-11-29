import { z } from "zod";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";
import { setSessionCookie } from "@/shared/security/session";

const switchCondominiumSchema = z.object({
  condominiumId: z.uuid("condominiumId inválido."),
});

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = switchCondominiumSchema.parse(body);

    const ctx = await requireApprovedMembership({
      condominiumId: parsed.condominiumId,
    });

    await setSessionCookie({
      userId: ctx.user.id,
      activeCondominiumId: ctx.condominiumId,
    });

    return jsonOk({
      activeCondominiumId: ctx.condominiumId,
      condominiumName: ctx.membership.condominiumName,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
