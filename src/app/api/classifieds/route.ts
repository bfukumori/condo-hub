import { createClassifiedsService } from "@/modules/classifieds/service";
import { handleRouteError, jsonOk } from "@/shared/http/response";
import { assertNotBot } from "@/shared/security/bot-protection";
import { requireApprovedMembership } from "@/shared/security/guards";

export async function GET(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") ?? undefined;
    const search = url.searchParams.get("search") ?? undefined;

    const service = createClassifiedsService();
    const items = await service.listActiveClassifieds({
      actor,
      query: { kind, search },
    });

    return jsonOk({ items });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireApprovedMembership();
    await assertNotBot({ context: "POST /api/classifieds" });

    const body: unknown = await request.json();

    const service = createClassifiedsService();
    const item = await service.createClassified({
      actor,
      input: body,
    });

    return jsonOk({ item }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
