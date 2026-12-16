import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import "./globals.css";

function resolveMetadataBase(): URL {
  const raw = process.env.APP_URL;
  if (raw) {
    try {
      return new URL(raw);
    } catch {
      // Ignore malformed APP_URL and fall back to production domain.
    }
  }
  return new URL("https://condohub.tamagolabs.com.br");
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  applicationName: "CondoHub",
  title: {
    default: "CondoHub",
    template: "%s | CondoHub",
  },
  description:
    "Plataforma mobile-first para garagem, classificados e serviços do seu condomínio.",
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-192.svg", type: "image/svg+xml" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CondoHub",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f766e",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-slate-100 font-sans text-slate-900">
        <PwaProvider>{children}</PwaProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
