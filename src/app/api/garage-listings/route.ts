import { createGarageService } from "@/modules/garage/service";
import { createNotificationsService } from "@/modules/notifications/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    const url = new URL(request.url);
    const type = url.searchParams.get("type") ?? undefined;
    const mapId = url.searchParams.get("mapId") ?? undefined;

    const service = createGarageService();
    const listings = await service.listActiveListings({
      actor,
      query: { type, mapId },
    });

    return jsonOk({ listings });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    await assertNotBot({ context: "POST /api/garage-listings" });

    const body: unknown = await request.json();

    const service = createGarageService();
    const listing = await service.createListing({
      actor,
      input: body,
    });

    if (listing.type === "REQUEST") {
      await createNotificationsService()
        .notifyGarageRequestCreated({ actor, listing })
        .catch(() => undefined);
    }

    return jsonOk({ listing }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
