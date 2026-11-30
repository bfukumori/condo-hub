import crypto from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { z } from "zod";
import { getSecurityEnv } from "@/env";

export const SESSION_COOKIE_NAME = "condohub_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export const sessionPayloadSchema = z.object({
  sub: z.uuid(),
  activeCondominiumId: z.uuid().optional(),
  iat: z.number().int(),
  exp: z.number().int(),
});

export type SessionPayload = z.infer<typeof sessionPayloadSchema>;

function signHmac(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}

export function signSessionToken(
  input: { sub: string; activeCondominiumId?: string; nowSeconds?: number },
  secret?: string,
): string {
  const resolvedSecret = secret ?? getSecurityEnv().SESSION_SECRET;
  const iat = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: input.sub,
    ...(input.activeCondominiumId
      ? { activeCondominiumId: input.activeCondominiumId }
      : {}),
    iat,
    exp: iat + SESSION_TTL_SECONDS,
  };

  const validated = sessionPayloadSchema.parse(payload);
  const encodedPayload = Buffer.from(
    JSON.stringify(validated),
    "utf8",
  ).toString("base64url");
  const signature = signHmac(encodedPayload, resolvedSecret);
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(
  token: string,
  secret?: string,
  nowSeconds?: number,
): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  const resolvedSecret = secret ?? getSecurityEnv().SESSION_SECRET;
  const expectedSignature = signHmac(encodedPayload, resolvedSecret);

  const providedBuffer = Buffer.from(providedSignature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");
  if (providedBuffer.length !== expectedBuffer.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(providedBuffer, expectedBuffer)) {
    return null;
  }

  try {
    const rawJson = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const parsed = sessionPayloadSchema.safeParse(JSON.parse(rawJson));
    if (!parsed.success) {
      return null;
    }

    const currentSeconds = nowSeconds ?? Math.floor(Date.now() / 1000);
    if (parsed.data.exp <= currentSeconds) {
      return null;
    }

    return parsed.data;
  } catch {
    return null;
  }
}

export async function setSessionCookie(params: {
  userId: string;
  activeCondominiumId?: string;
}): Promise<void> {
  const token = signSessionToken({
    sub: params.userId,
    activeCondominiumId: params.activeCondominiumId,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  await connection();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}
