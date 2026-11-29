import { createGarageService } from "@/modules/garage/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireCondominiumAdmin } from "@/shared/security/guards";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireCondominiumAdmin();
    const { id } = await context.params;

    const service = createGarageService();
    await service.deleteMap({ actor, mapId: id });

    return jsonOk({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
