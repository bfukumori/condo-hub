import { createGarageService } from "@/modules/garage/service";
import { createNotificationsService } from "@/modules/notifications/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApprovedMembership();
    const { id } = await context.params;

    const result = await createGarageService().cancelLoan({
      actor,
      id,
    });

    if (result.previousLenderId && result.previousLender) {
      await createNotificationsService()
        .notifyGarageLoanCancelled({
          actor,
          listing: result.listing,
          previousLenderId: result.previousLenderId,
          previousLender: result.previousLender,
        })
        .catch(() => undefined);
    }

    return jsonOk({ listing: result.listing });
  } catch (error) {
    return handleRouteError(error);
  }
}
