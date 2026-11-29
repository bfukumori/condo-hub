import { describe, expect, it } from "vitest";
import { signSessionToken, verifySessionToken } from "../session";

const TEST_SECRET = "super-secret-session-key-with-at-least-32-chars";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const CONDO_ID = "22222222-2222-4222-8222-222222222222";

describe("session token signing and verification", () => {
  it("signs and verifies a valid session token", () => {
    const now = 1_700_000_000;
    const token = signSessionToken(
      {
        sub: USER_ID,
        activeCondominiumId: CONDO_ID,
        nowSeconds: now,
      },
      TEST_SECRET,
    );

    const verified = verifySessionToken(token, TEST_SECRET, now + 60);
    expect(verified).not.toBeNull();
    expect(verified?.sub).toBe(USER_ID);
    expect(verified?.activeCondominiumId).toBe(CONDO_ID);
  });

  it("rejects expired tokens", () => {
    const now = 1_700_000_000;
    const token = signSessionToken(
      { sub: USER_ID, nowSeconds: now },
      TEST_SECRET,
    );
    const verified = verifySessionToken(
      token,
      TEST_SECRET,
      now + 60 * 60 * 24 * 8,
    );
    expect(verified).toBeNull();
  });

  it("rejects tokens with tampered payload or signature", () => {
    const now = 1_700_000_000;
    const token = signSessionToken(
      { sub: USER_ID, nowSeconds: now },
      TEST_SECRET,
    );
    const [payload, signature] = token.split(".");

    const tamperedPayload = Buffer.from(
      JSON.stringify({
        sub: "99999999-9999-4999-8999-999999999999",
        iat: now,
        exp: now + 3600,
      }),
      "utf8",
    ).toString("base64url");

    expect(
      verifySessionToken(`${tamperedPayload}.${signature}`, TEST_SECRET, now),
    ).toBeNull();
    expect(
      verifySessionToken(`${payload}.tampered`, TEST_SECRET, now),
    ).toBeNull();
    expect(
      verifySessionToken(token, "wrong-secret-key-with-at-least-32-chars", now),
    ).toBeNull();
  });
});
