import { describe, expect, it } from "vitest";
import {
  DEFAULT_PUBLIC_APP_URL,
  detectMobileOs,
  detectPwaPlatform,
  isPwaBannerDismissed,
  isStandaloneDisplayMode,
  PWA_DISMISS_STORAGE_KEY,
  PWA_DISMISS_TTL_MS,
  persistPwaBannerDismissal,
  resolveInstallUrl,
  type StorageLike,
  shouldShowInstallBanner,
} from "../pwa";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("detectPwaPlatform", () => {
  it("identifies Android Chromium browsers", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36",
      }),
    ).toBe("android-chromium");

    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36",
      }),
    ).toBe("android-chromium");
  });

  it("identifies non-Chromium Android browsers", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Android 14; Mobile; rv:126.0) Gecko/126.0 Firefox/126.0",
      }),
    ).toBe("android-other");
  });

  it("identifies iOS Safari and iPadOS desktop-mode Safari", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      }),
    ).toBe("ios-safari");

    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
        maxTouchPoints: 5,
      }),
    ).toBe("ios-safari");
  });

  it("identifies third-party browsers on iOS", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1",
      }),
    ).toBe("ios-other");
  });

  it("identifies in-app browsers such as WhatsApp, Instagram, and Android WebView", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/FBIOS;FBAV/465.0.0;Instagram 333.0.0]",
      }),
    ).toBe("in-app-browser");

    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0.0.0 Mobile Safari/537.36 WhatsApp/2.24.11.79",
      }),
    ).toBe("in-app-browser");
  });

  it("defaults to desktop for standard desktop browsers", () => {
    expect(
      detectPwaPlatform({
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        maxTouchPoints: 0,
      }),
    ).toBe("desktop");
  });
});

describe("detectMobileOs", () => {
  it("detects ios, android, and unknown", () => {
    expect(detectMobileOs("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5)")).toBe(
      "ios",
    );
    expect(detectMobileOs("Mozilla/5.0 (Macintosh)", 5)).toBe("ios");
    expect(detectMobileOs("Mozilla/5.0 (Linux; Android 14)")).toBe("android");
    expect(detectMobileOs("Mozilla/5.0 (Windows NT 10.0)")).toBe("unknown");
  });
});

describe("isStandaloneDisplayMode", () => {
  it("detects standalone from media query, iOS navigator.standalone, or TWA referrer", () => {
    expect(
      isStandaloneDisplayMode({
        matchMediaStandalone: true,
        navigatorStandalone: false,
      }),
    ).toBe(true);
    expect(
      isStandaloneDisplayMode({
        matchMediaStandalone: false,
        navigatorStandalone: true,
      }),
    ).toBe(true);
    expect(
      isStandaloneDisplayMode({
        matchMediaStandalone: false,
        referrer: "android-app://com.google.android.apps.webapk",
      }),
    ).toBe(true);
    expect(
      isStandaloneDisplayMode({
        matchMediaStandalone: false,
        navigatorStandalone: false,
        referrer: "https://condohub.tamagolabs.com.br/",
      }),
    ).toBe(false);
  });
});

describe("dismissal persistence", () => {
  it("persists dismissal for 7 days and expires afterwards", () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;

    expect(isPwaBannerDismissed(storage, now)).toBe(false);

    persistPwaBannerDismissal(storage, now);
    expect(storage.getItem(PWA_DISMISS_STORAGE_KEY)).toBe(
      String(now + PWA_DISMISS_TTL_MS),
    );
    expect(isPwaBannerDismissed(storage, now + 1_000)).toBe(true);
    expect(isPwaBannerDismissed(storage, now + PWA_DISMISS_TTL_MS + 1)).toBe(
      false,
    );
  });

  it("handles throwing storage gracefully", () => {
    const brokenStorage: StorageLike = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };

    expect(() => persistPwaBannerDismissal(brokenStorage)).not.toThrow();
    expect(isPwaBannerDismissed(brokenStorage)).toBe(false);
  });
});

describe("shouldShowInstallBanner", () => {
  it("hides banner before mount, when installed, or when dismissed", () => {
    expect(
      shouldShowInstallBanner({
        mounted: false,
        isInstalled: false,
        isDismissed: false,
        canNativePrompt: true,
        platform: "android-chromium",
      }),
    ).toBe(false);

    expect(
      shouldShowInstallBanner({
        mounted: true,
        isInstalled: true,
        isDismissed: false,
        canNativePrompt: true,
        platform: "android-chromium",
      }),
    ).toBe(false);

    expect(
      shouldShowInstallBanner({
        mounted: true,
        isInstalled: false,
        isDismissed: true,
        canNativePrompt: true,
        platform: "android-chromium",
      }),
    ).toBe(false);
  });

  it("shows banner on mobile platforms and on desktop only when native prompt is ready", () => {
    expect(
      shouldShowInstallBanner({
        mounted: true,
        isInstalled: false,
        isDismissed: false,
        canNativePrompt: false,
        platform: "ios-safari",
      }),
    ).toBe(true);

    expect(
      shouldShowInstallBanner({
        mounted: true,
        isInstalled: false,
        isDismissed: false,
        canNativePrompt: false,
        platform: "desktop",
      }),
    ).toBe(false);

    expect(
      shouldShowInstallBanner({
        mounted: true,
        isInstalled: false,
        isDismissed: false,
        canNativePrompt: true,
        platform: "desktop",
      }),
    ).toBe(true);
  });
});

describe("resolveInstallUrl", () => {
  it("returns valid http/https origins or falls back to production URL", () => {
    expect(resolveInstallUrl("https://condohub.tamagolabs.com.br/login")).toBe(
      "https://condohub.tamagolabs.com.br",
    );
    expect(resolveInstallUrl("http://localhost:3000")).toBe(
      "http://localhost:3000",
    );
    expect(resolveInstallUrl("not-a-url")).toBe(DEFAULT_PUBLIC_APP_URL);
    expect(resolveInstallUrl(undefined)).toBe(DEFAULT_PUBLIC_APP_URL);
  });
});
