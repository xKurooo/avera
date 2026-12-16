import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Manrope } from "next/font/google";
import { copy } from "@/lib/copy";
import "./globals.css";

// Dua font dari Google, dimuat lewat fitur bawaan Next.js.
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: copy.brand,
  description: copy.metaDescription,
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: copy.brand,
  },
  icons: {
    apple: "/pwa/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${instrumentSerif.variable} ${manrope.variable} antialiased`}>
      <body className="min-h-dvh">
        {/* Latar ruang hangat bercahaya matahari + bola kaca bening (orb) di belakang panel liquid glass. */}
        <div className="dune" aria-hidden="true">
          <div className="dune-veil" />
          <div className="glass-orb orb-top" />
          <div className="glass-orb orb-bottom" />
        </div>
        {children}
      </body>
    </html>
  );
}
