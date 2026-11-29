import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  buildGoogleAuthorizationUrl,
  OAUTH_STATE_COOKIE_NAME,
  sanitizeNextPath,
} from "@/modules/auth/google-oauth";
import { handleRouteError } from "@/shared/http/response";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const nextPath = sanitizeNextPath(url.searchParams.get("next"));
    const nonce = crypto.randomBytes(24).toString("base64url");
    const statePayload = JSON.stringify({
      nonce,
      next: nextPath,
    });
    const encodedState = Buffer.from(statePayload, "utf8").toString(
      "base64url",
    );

    const cookieStore = await cookies();
    cookieStore.set(OAUTH_STATE_COOKIE_NAME, encodedState, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });

    const authUrl = buildGoogleAuthorizationUrl({ state: encodedState });
    return NextResponse.redirect(authUrl);
  } catch (error) {
    return handleRouteError(error);
  }
}
