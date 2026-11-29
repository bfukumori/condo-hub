import { createGarageService } from "@/modules/garage/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireCondominiumAdmin } from "@/shared/security/guards";

export async function GET() {
  try {
    const actor = await requireCondominiumAdmin();
    const service = createGarageService();
    const maps = await service.listMaps({ actor });

    return jsonOk({ maps });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireCondominiumAdmin();
    const body: unknown = await request.json();

    const service = createGarageService();
    const map = await service.createMap({ actor, input: body });

    return jsonOk({ map }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
