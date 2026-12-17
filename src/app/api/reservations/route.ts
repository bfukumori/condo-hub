import { createReservationsService } from "@/modules/reservations/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET() {
  try {
    const actor = await requireApprovedMembership();
    const service = createReservationsService();
    const reservations = await service.listMyReservations({ actor });

    return jsonOk(reservations);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    await assertNotBot({ context: "POST /api/reservations" });

    const body: unknown = await request.json();

    const service = createReservationsService();
    const reservation = await service.createReservation({
      actor,
      input: body,
    });

    return jsonOk({ reservation }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
