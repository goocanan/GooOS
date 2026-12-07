import type { Metadata, Viewport } from "next";
import { Inter, Chivo_Mono } from "next/font/google";
import "./globals.css";
import { GooSplashLoader } from "@/components/GooSplashLoader";
import { GooScrollNav } from "@/components/GooScrollNav";
import { PwaInstaller } from "@/components/PwaInstaller";
import { GooCyberpunkThemeToggle } from "@/components/GooCyberpunkThemeToggle";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const chivoMono = Chivo_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#020617",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export const metadata: Metadata = {
  applicationName: "GooOS",
  title: "GooOS — Unified Operating System for GooFlow, GOO-Studio & GooPrint",
  description:
    "GooOS: Platform terpadu manajemen konten studio, produksi cetak 3D GooFlow, dan antrean pencetakan GooPrint.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "GooOS",
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: "/brand/favicon.ico" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} ${chivoMono.variable} dark`}>
      <head>
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-rose-500/30 selection:text-white">
        <GooSplashLoader />
        {children}
        <GooScrollNav />
        <PwaInstaller />
        <GooCyberpunkThemeToggle headless />
      </body>
    </html>
  );
}
