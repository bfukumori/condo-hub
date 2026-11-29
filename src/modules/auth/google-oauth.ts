import { z } from "zod";
import { type GoogleOAuthEnv, getGoogleOAuthEnv } from "@/env";
import { AppError } from "@/shared/http/errors";
import { type GoogleUserInfo, googleUserInfoSchema } from "./schema";

export const OAUTH_STATE_COOKIE_NAME = "condohub_oauth_state";

const googleTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().optional(),
});

export function sanitizeNextPath(nextPath?: string | null): string | null {
  if (!nextPath) {
    return null;
  }
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }
  return trimmed;
}

export function buildGoogleCallbackUrl(appUrl: string): string {
  const base = appUrl.replace(/\/+$/, "");
  return `${base}/api/auth/google/callback`;
}

export function buildGoogleAuthorizationUrl(params: {
  state: string;
  config?: GoogleOAuthEnv;
}): string {
  const config = params.config ?? getGoogleOAuthEnv();
  const redirectUri = buildGoogleCallbackUrl(config.APP_URL);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export async function exchangeGoogleCodeForProfile(params: {
  code: string;
  config?: GoogleOAuthEnv;
}): Promise<GoogleUserInfo> {
  const config = params.config ?? getGoogleOAuthEnv();
  const redirectUri = buildGoogleCallbackUrl(config.APP_URL);

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      code: params.code,
      client_id: config.GOOGLE_CLIENT_ID,
      client_secret: config.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    throw new AppError(
      "GOOGLE_OAUTH_FAILED",
      401,
      "Não foi possível autenticar com o Google.",
    );
  }

  const tokenJson = googleTokenResponseSchema.safeParse(await tokenRes.json());
  if (!tokenJson.success) {
    throw new AppError(
      "GOOGLE_OAUTH_FAILED",
      401,
      "Resposta inválida do provedor Google.",
    );
  }

  const userInfoRes = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: {
        Authorization: `Bearer ${tokenJson.data.access_token}`,
      },
    },
  );

  if (!userInfoRes.ok) {
    throw new AppError(
      "GOOGLE_OAUTH_FAILED",
      401,
      "Não foi possível obter os dados da conta Google.",
    );
  }

  const parsedProfile = googleUserInfoSchema.safeParse(
    await userInfoRes.json(),
  );
  if (!parsedProfile.success) {
    throw new AppError("GOOGLE_OAUTH_FAILED", 401, "Perfil Google incompleto.");
  }

  return parsedProfile.data;
}
