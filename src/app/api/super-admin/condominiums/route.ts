import { createCondominiumsService } from "@/modules/condominiums/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireSuperAdmin } from "@/shared/security/guards";

export async function GET() {
  try {
    await requireSuperAdmin();
    const service = createCondominiumsService();
    const condominiums = await service.listCondominiums();

    return jsonOk({ condominiums });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireSuperAdmin();
    const body: unknown = await request.json();

    const service = createCondominiumsService();
    const condominium = await service.createCondominium({ actor, input: body });

    return jsonOk({ condominium }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
