import type { Metadata, Viewport } from "next";
import { Courier_Prime, Libre_Caslon_Display, Libre_Caslon_Text, UnifrakturMaguntia } from "next/font/google";
import site from "@/lib/site.json";
import "./globals.css";

// Absolute URLs for the link-preview image: production, each Vercel preview, and locally.
const host =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const origin = host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;

// Type (D-009, all OFL via Google Fonts, self-hosted by next/font): a legal Caslon for display and
// text, blackletter only for the wordmark and "Quietus est", typewriter figures only for values.
const display = Libre_Caslon_Display({ weight: "400", subsets: ["latin"], variable: "--font-display", display: "swap" });
const text = Libre_Caslon_Text({ weight: ["400", "700"], style: ["normal", "italic"], subsets: ["latin"], variable: "--font-text", display: "swap" });
const black = UnifrakturMaguntia({ weight: "400", subsets: ["latin"], variable: "--font-black", display: "swap" });
const typed = Courier_Prime({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-typed", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: `${site.name} · ${site.thesis}`,
  description: `${site.thesis} ${site.lede}`,
  openGraph: { title: site.name, description: site.thesis, type: "website" },
  twitter: { card: "summary_large_image", title: site.name, description: site.thesis },
};

export const viewport: Viewport = { themeColor: site.themeColor, colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${black.variable} ${typed.variable}`}>
      <body>{children}</body>
    </html>
  );
}
