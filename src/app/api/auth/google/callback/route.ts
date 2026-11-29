import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSecurityEnv } from "@/env";
import {
  exchangeGoogleCodeForProfile,
  OAUTH_STATE_COOKIE_NAME,
  sanitizeNextPath,
} from "@/modules/auth/google-oauth";
import { createAuthService } from "@/modules/auth/service";
import { resolveActiveMembership } from "@/shared/security/guards";
import { setSessionCookie } from "@/shared/security/session";

const statePayloadSchema = z.object({
  nonce: z.string().min(1),
  next: z.string().nullable().optional(),
});

function redirectWithError(appUrl: string, errorCode: string): NextResponse {
  const loginUrl = new URL("/login", appUrl);
  loginUrl.searchParams.set("error", errorCode);
  return NextResponse.redirect(loginUrl);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const cookieStore = await cookies();
  const storedState = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE_NAME);

  const { APP_URL } = getSecurityEnv();

  if (oauthError) {
    return redirectWithError(APP_URL, "google_denied");
  }

  if (!code || !state || !storedState || state !== storedState) {
    return redirectWithError(APP_URL, "google_state_invalid");
  }

  let nextPath: string | null = null;
  try {
    const decoded = Buffer.from(state, "base64url").toString("utf8");
    const parsedState = statePayloadSchema.safeParse(JSON.parse(decoded));
    if (parsedState.success) {
      nextPath = sanitizeNextPath(parsedState.data.next);
    }
  } catch {
    return redirectWithError(APP_URL, "google_state_invalid");
  }

  try {
    const profile = await exchangeGoogleCodeForProfile({ code });
    const authService = createAuthService();
    const sessionResult = await authService.authenticateWithGoogle(profile);

    await setSessionCookie({
      userId: sessionResult.user.id,
      activeCondominiumId: sessionResult.activeCondominiumId,
    });

    if (nextPath) {
      return NextResponse.redirect(new URL(nextPath, APP_URL));
    }

    const activeMembership = resolveActiveMembership(sessionResult.memberships);
    if (!activeMembership) {
      return NextResponse.redirect(new URL("/", APP_URL));
    }
    if (activeMembership.status === "APPROVED") {
      return NextResponse.redirect(new URL("/garage", APP_URL));
    }
    return NextResponse.redirect(new URL("/pending", APP_URL));
  } catch {
    return redirectWithError(APP_URL, "google_auth_failed");
  }
}
