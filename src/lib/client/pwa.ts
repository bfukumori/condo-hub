export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type PwaPlatform =
  | "android-chromium"
  | "android-other"
  | "ios-safari"
  | "ios-other"
  | "in-app-browser"
  | "desktop";

export type MobileOs = "ios" | "android" | "unknown";

export const PWA_DISMISS_STORAGE_KEY = "condohub:pwa-install-dismissed-until";
export const PWA_DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const DEFAULT_PUBLIC_APP_URL = "https://condohub.tamagolabs.com.br";

const IN_APP_BROWSER_REGEX =
  /WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Line\/|Telegram|TikTok|BytedanceWebview|;\s*wv\)/i;
const IOS_DEVICE_REGEX = /iPhone|iPad|iPod/i;
const IOS_THIRD_PARTY_BROWSER_REGEX = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i;
const ANDROID_CHROMIUM_REGEX = /Chrome\/|EdgA\/|SamsungBrowser\/|OPR\//i;

function isIosDevice(userAgent: string, maxTouchPoints = 0): boolean {
  if (IOS_DEVICE_REGEX.test(userAgent)) {
    return true;
  }
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

export function detectMobileOs(
  userAgent: string,
  maxTouchPoints = 0,
): MobileOs {
  if (isIosDevice(userAgent, maxTouchPoints)) {
    return "ios";
  }
  if (/Android/i.test(userAgent)) {
    return "android";
  }
  return "unknown";
}

export function detectPwaPlatform(input: {
  userAgent: string;
  maxTouchPoints?: number;
}): PwaPlatform {
  const { userAgent, maxTouchPoints = 0 } = input;
  if (!userAgent) {
    return "desktop";
  }

  if (IN_APP_BROWSER_REGEX.test(userAgent)) {
    return "in-app-browser";
  }

  if (isIosDevice(userAgent, maxTouchPoints)) {
    const isSafari =
      /Safari\//i.test(userAgent) &&
      !IOS_THIRD_PARTY_BROWSER_REGEX.test(userAgent);
    return isSafari ? "ios-safari" : "ios-other";
  }

  if (/Android/i.test(userAgent)) {
    const isChromium =
      ANDROID_CHROMIUM_REGEX.test(userAgent) && !/Firefox\//i.test(userAgent);
    return isChromium ? "android-chromium" : "android-other";
  }

  return "desktop";
}

export function isStandaloneDisplayMode(input: {
  matchMediaStandalone: boolean;
  navigatorStandalone?: boolean;
  referrer?: string;
}): boolean {
  return (
    input.matchMediaStandalone ||
    Boolean(input.navigatorStandalone) ||
    Boolean(input.referrer?.startsWith("android-app://"))
  );
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isPwaBannerDismissed(
  storage: Pick<StorageLike, "getItem"> | null | undefined,
  now = Date.now(),
): boolean {
  if (!storage) {
    return false;
  }
  try {
    const raw = storage.getItem(PWA_DISMISS_STORAGE_KEY);
    if (!raw) {
      return false;
    }
    const until = Number(raw);
    return Number.isFinite(until) && until > now;
  } catch {
    return false;
  }
}

export function persistPwaBannerDismissal(
  storage: Pick<StorageLike, "setItem"> | null | undefined,
  now = Date.now(),
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(PWA_DISMISS_STORAGE_KEY, String(now + PWA_DISMISS_TTL_MS));
  } catch {
    // Ignore storage errors in private browsing or restricted contexts.
  }
}

export function shouldShowInstallBanner(input: {
  mounted: boolean;
  isInstalled: boolean;
  isDismissed: boolean;
  canNativePrompt: boolean;
  platform: PwaPlatform;
}): boolean {
  if (!input.mounted || input.isInstalled || input.isDismissed) {
    return false;
  }
  if (input.canNativePrompt) {
    return true;
  }
  return input.platform !== "desktop";
}

export function resolveInstallUrl(currentOrigin?: string): string {
  if (!currentOrigin) {
    return DEFAULT_PUBLIC_APP_URL;
  }
  try {
    const parsed = new URL(currentOrigin);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // Fall back to canonical production URL.
  }
  return DEFAULT_PUBLIC_APP_URL;
}
