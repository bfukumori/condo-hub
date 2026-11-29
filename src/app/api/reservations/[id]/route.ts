import { createReservationsService } from "@/modules/reservations/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApprovedMembership();
    const { id } = await context.params;
    const body: unknown = await request.json();

    const service = createReservationsService();
    const reservation = await service.reviewReservation({
      actor,
      reservationId: id,
      input: body,
    });

    return jsonOk({ reservation });
  } catch (error) {
    return handleRouteError(error);
  }
}
