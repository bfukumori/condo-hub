import { createNotificationsService } from "@/modules/notifications/service";
import { createServicesService } from "@/modules/services/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    const url = new URL(request.url);
    const direction = url.searchParams.get("direction") ?? undefined;
    const category = url.searchParams.get("category") ?? undefined;
    const search = url.searchParams.get("search") ?? undefined;

    const service = createServicesService();
    const posts = await service.listActivePosts({
      actor,
      query: { direction, category, search },
    });

    return jsonOk({ posts });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    await assertNotBot({ context: "POST /api/services" });

    const body: unknown = await request.json();

    const service = createServicesService();
    const post = await service.createPost({ actor, input: body });

    if (post.direction === "REQUEST") {
      await createNotificationsService()
        .notifyServiceRequestCreated({ actor, post })
        .catch(() => undefined);
    }

    return jsonOk({ post }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
