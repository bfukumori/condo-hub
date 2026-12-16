"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { PwaInstallDialog } from "@/components/pwa/pwa-install-dialog";
import {
  type BeforeInstallPromptEvent,
  detectMobileOs,
  detectPwaPlatform,
  isPwaBannerDismissed,
  isStandaloneDisplayMode,
  type MobileOs,
  type PwaPlatform,
  persistPwaBannerDismissal,
} from "@/lib/client/pwa";

interface PwaInstallContextValue {
  mounted: boolean;
  isInstalled: boolean;
  canNativePrompt: boolean;
  isPrompting: boolean;
  isDismissed: boolean;
  justInstalled: boolean;
  platform: PwaPlatform;
  mobileOs: MobileOs;
  openGuide: () => void;
  triggerInstall: () => Promise<void>;
  dismissBanner: () => void;
}

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [platform, setPlatform] = useState<PwaPlatform>("desktop");
  const [mobileOs, setMobileOs] = useState<MobileOs>("unknown");
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isPrompting, setIsPrompting] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    setMounted(true);

    const nav = window.navigator as NavigatorWithStandalone;
    const ua = nav.userAgent ?? "";
    const maxTouchPoints = nav.maxTouchPoints ?? 0;

    setPlatform(detectPwaPlatform({ userAgent: ua, maxTouchPoints }));
    setMobileOs(detectMobileOs(ua, maxTouchPoints));
    setIsDismissed(isPwaBannerDismissed(window.localStorage));

    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    setIsInstalled(
      isStandaloneDisplayMode({
        matchMediaStandalone: standaloneQuery.matches,
        navigatorStandalone: nav.standalone,
        referrer: document.referrer,
      }),
    );

    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Service worker registration is progressive enhancement.
        });
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setJustInstalled(true);
      setGuideOpen(false);
    };

    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsInstalled(true);
        setGuideOpen(false);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    standaloneQuery.addEventListener("change", handleDisplayModeChange);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      standaloneQuery.removeEventListener("change", handleDisplayModeChange);
    };
  }, []);

  const openGuide = useCallback(() => {
    setGuideOpen(true);
  }, []);

  const dismissBanner = useCallback(() => {
    persistPwaBannerDismissal(window.localStorage);
    setIsDismissed(true);
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) {
      setGuideOpen(true);
      return;
    }

    setIsPrompting(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
        setJustInstalled(true);
        setGuideOpen(false);
      }
    } catch {
      setGuideOpen(true);
    } finally {
      setIsPrompting(false);
    }
  }, [deferredPrompt]);

  const value: PwaInstallContextValue = {
    mounted,
    isInstalled,
    canNativePrompt: Boolean(deferredPrompt),
    isPrompting,
    isDismissed,
    justInstalled,
    platform,
    mobileOs,
    openGuide,
    triggerInstall,
    dismissBanner,
  };

  return (
    <PwaInstallContext.Provider value={value}>
      {children}
      <PwaInstallDialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        platform={platform}
        mobileOs={mobileOs}
        canNativePrompt={Boolean(deferredPrompt)}
        isPrompting={isPrompting}
        onTriggerNativeInstall={() => {
          void triggerInstall();
        }}
      />
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall(): PwaInstallContextValue {
  const ctx = useContext(PwaInstallContext);
  if (!ctx) {
    throw new Error("usePwaInstall must be used inside <PwaProvider>.");
  }
  return ctx;
}
