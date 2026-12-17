import { createGarageService } from "@/modules/garage/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApprovedMembership();
    const { id } = await context.params;

    const listing = await createGarageService().completeLoan({
      actor,
      id,
    });

    return jsonOk({ listing });
  } catch (error) {
    return handleRouteError(error);
  }
}
