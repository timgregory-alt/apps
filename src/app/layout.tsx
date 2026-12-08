import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Cormorant_Garamond } from "next/font/google";
import { BottomNav } from "@/components/layout/BottomNav";
import { GlobalTierCelebration } from "@/components/rewards/GlobalTierCelebration";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const SITE_URL = "https://winetrailonline.com";
const SITE_DESCRIPTION =
  "Plan a self-guided wine trail across Middle Tennessee. Check in at local wineries, earn points, and redeem rewards along the way — free to join.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Tennessee Wine Trails — Middle Tennessee Wine Trail Guide",
    template: "%s — Tennessee Wine Trails",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Tennessee wine trail",
    "Middle Tennessee wineries",
    "Tennessee winery app",
    "wine trail app",
    "Tennessee wine country",
  ],
  applicationName: "Tennessee Wine Trails",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TN Wine Trails",
  },
  openGraph: {
    title: "Tennessee Wine Trails",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "Tennessee Wine Trails",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tennessee Wine Trails",
    description: SITE_DESCRIPTION,
  },
  verification: {
    google: "wBCXvQdGuAXI2eMBAgK6ZrfQlk9uEIRm9lZrliIjo3I",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#faf6ee",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable} ${cormorant.variable}`}>
      <body className="min-h-dvh antialiased">
        <div className="pb-24">{children}</div>
        <BottomNav />
        <GlobalTierCelebration />
      </body>
    </html>
  );
}
