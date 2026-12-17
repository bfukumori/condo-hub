import { createNotificationsService } from "@/modules/notifications/service";
import { createReservationsService } from "@/modules/reservations/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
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

    const body: unknown = await request.json();

    const service = createReservationsService();
    const reservation = await service.createReservation({
      actor,
      input: body,
    });

    await createNotificationsService()
      .notifyClassifiedReservationCreated({ actor, reservation })
      .catch(() => undefined);

    return jsonOk({ reservation }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
