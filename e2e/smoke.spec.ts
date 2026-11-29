import { expect, test } from "@playwright/test";

test.describe("CondoHub PWA & Auth Smoke Suite", () => {
  test("serves valid PWA manifest with PNG icons", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);
    const manifest = (await response.json()) as {
      short_name: string;
      display: string;
      icons: Array<{ src: string; type: string }>;
    };

    expect(manifest.short_name).toBe("CondoHub");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.some((icon) => icon.type === "image/png")).toBe(true);
  });

  test("renders mobile-first login and registration tabs", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByRole("heading", { name: "CondoHub" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Continuar com Google/i }),
    ).toBeVisible();

    await page.getByRole("tab", { name: "Criar conta" }).click();
    await expect(page.getByLabel("Nome completo")).toBeVisible();
  });

  test("redirects unauthenticated users from protected app routes to /login", async ({
    page,
  }) => {
    for (const route of [
      "/garage",
      "/classifieds",
      "/services",
      "/profile",
      "/admin",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("returns 401 on protected API routes when unauthenticated", async ({
    request,
  }) => {
    const getEndpoints = [
      "/api/classifieds",
      "/api/garage-listings",
      "/api/services",
      "/api/admin/memberships",
    ];

    for (const endpoint of getEndpoints) {
      const res = await request.get(endpoint);
      expect(res.status()).toBe(401);
    }

    const waRes = await request.post("/api/contacts/whatsapp-link", {
      data: {
        targetType: "CLASSIFIED",
        targetId: "11111111-1111-4111-8111-111111111111",
      },
    });
    expect(waRes.status()).toBe(401);
  });
});
