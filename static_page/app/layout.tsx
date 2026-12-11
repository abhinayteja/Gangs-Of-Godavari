import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { PortalProvider } from "@/components/PortalProvider";
import { HeaderNav } from "@/components/HeaderNav";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});

const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "Pushkara Darshan VIP Portal | ICCC Rajahmundry Central Command",
  description:
    "Official VIP Darshan slot booking, live 373-ghat crowd status, traffic & parking, and wheelchair-friendly routing powered by ICCC Rajahmundry.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#2F6B6B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen bg-dawn-mist text-ink-text antialiased`}
      >
        <PortalProvider>
          <HeaderNav />
          <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
            {children}
          </main>
          <footer className="mt-12 border-t border-temple-border bg-temple-stone px-4 py-6 text-xs text-ink-muted">
            <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <p className="font-semibold text-ink-text">
                  Pushkara Darshan VIP Portal — Integrated Command &amp; Control Centre (ICCC), Rajahmundry
                </p>
                <p className="mt-0.5">
                  Single Source of Truth: 400 CCTV • 20 Drones • IoT Water Sensors • Traffic Police API • 3-Tier Medical
                </p>
              </div>
              <p className="font-mono">
                Emergency Helpline: 108 / 112 • Offline QR &amp; 2G Low-Data Ready
              </p>
            </div>
          </footer>
        </PortalProvider>
      </body>
    </html>
  );
}
