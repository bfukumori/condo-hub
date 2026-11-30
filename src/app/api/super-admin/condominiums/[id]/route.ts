import { createCondominiumsService } from "@/modules/condominiums/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireSuperAdmin } from "@/shared/security/guards";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireSuperAdmin();
    const { id } = await context.params;
    const body: unknown = await request.json();

    const service = createCondominiumsService();
    const condominium = await service.updateCondominium({ id, input: body });

    return jsonOk({ condominium });
  } catch (error) {
    return handleRouteError(error);
  }
}
