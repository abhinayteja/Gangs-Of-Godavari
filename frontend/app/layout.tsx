import type { Metadata } from "next";
import { Instrument_Serif, Inter } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { DrishtiProvider } from "@/components/AppContext";
import TopBar from "@/components/TopBar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DRISHTI — Godavari Pushkaralu 2027 Crowd Safety Command",
  description: "SEE THE CITY. READ THE CROWD. PROTECT THE PEOPLE. (DEMO DATA - SIMULATION ONLY)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${instrumentSerif.variable}`}>
      <body className="bg-paper text-ink font-sans min-h-[100dvh] antialiased">
        <DrishtiProvider>
          <TopBar />
          <main>{children}</main>
        </DrishtiProvider>
      </body>
    </html>
  );
}
