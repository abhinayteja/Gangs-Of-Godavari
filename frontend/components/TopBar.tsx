"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, Radio, Shield, Smartphone, Tv, Volume2 } from "lucide-react";
import { useDrishti } from "./AppContext";
import LanguageToggle from "./LanguageToggle";
import OfflineBanner from "./OfflineBanner";
import { UI_TEXT } from "@/lib/i18n";

const DEMO_ROLES = [
  { user: "central_command", label: "Central Command" },
  { user: "ghat_controller", label: "Ghat Controller" },
  { user: "zone_inspector", label: "Zone Inspector" },
  { user: "joint_control_room", label: "Joint Control Room" },
  { user: "field_officer", label: "Field Officer (A)" },
  { user: "steward", label: "Steward" },
  { user: "traffic_controller", label: "Traffic Controller" },
  { user: "medical_controller", label: "Medical Controller" },
  { user: "announcer", label: "PA Announcer 1" },
  { user: "announcer_2", label: "PA Announcer 2" },
  { user: "public_viewer", label: "Public Viewer" },
];

export default function TopBar() {
  const pathname = usePathname();
  const { lang, setLang, session, switchRole, toast } = useDrishti();
  const t = UI_TEXT[lang];

  const isSignboard = pathname?.startsWith("/signboard");

  return (
    <>
      {/* Simple Flat Saffron DEMO DATA Banner */}
      <div className="demo-banner-saffron px-4 py-1.5 text-center text-xs sm:text-sm font-semibold tracking-wide">
        {t.demoBanner}
      </div>

      {!isSignboard && (
        <header className="border-b border-sand bg-white sticky top-0 z-40 shadow-card">
          <div className="max-w-[1520px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Brand */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[10px] bg-terracotta text-white flex items-center justify-center">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-serif text-2xl leading-none text-ink">DRISHTI</span>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-sand text-ink font-semibold">
                    Godavari Pushkaralu 2027
                  </span>
                </div>
                <div className="text-[11px] text-stone hidden sm:block mt-0.5">{t.tagline}</div>
              </div>
            </div>

            {/* Navigation */}
            <nav className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
              <Link
                href="/"
                className={`px-3.5 py-2 rounded-[10px] inline-flex items-center gap-1.5 border transition-colors ${pathname === "/"
                  ? "bg-terracotta text-white border-terracotta"
                  : "bg-paper border-sand text-ink hover:bg-sand/60"
                  }`}
              >
                <Shield className="w-3.5 h-3.5" /> {t.centralCommand}
              </Link>
              <Link
                href="/field"
                className={`px-3.5 py-2 rounded-[10px] inline-flex items-center gap-1.5 border transition-colors ${pathname === "/field"
                  ? "bg-terracotta text-white border-terracotta"
                  : "bg-paper border-sand text-ink hover:bg-sand/60"
                  }`}
              >
                <Smartphone className="w-3.5 h-3.5" /> {t.fieldApp}
              </Link>
              <Link
                href="/announcer"
                className={`px-3.5 py-2 rounded-[10px] inline-flex items-center gap-1.5 border transition-colors ${pathname === "/announcer"
                  ? "bg-terracotta text-white border-terracotta"
                  : "bg-paper border-sand text-ink hover:bg-sand/60"
                  }`}
              >
                <Volume2 className="w-3.5 h-3.5" /> {t.paConsole}
              </Link>
              <Link
                href="/signboard/ghat3"
                className="px-3.5 py-2 rounded-[10px] inline-flex items-center gap-1.5 border bg-paper border-sand text-ink hover:bg-sand/60"
              >
                <Tv className="w-3.5 h-3.5" /> {t.signboard}
              </Link>
              <a
                href={process.env.NEXT_PUBLIC_USER_SITE_URL || "http://localhost:3001"}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-[10px] inline-flex items-center gap-1.5 border border-sage text-sage bg-white hover:bg-sage hover:text-white transition-colors"
              >
                <Globe className="w-3.5 h-3.5" /> {t.publicSite}
              </a>
            </nav>

            {/* Role Selector + Language Toggle */}
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-stone flex items-center gap-1.5">
                <span className="font-medium text-ink">Role:</span>
                <select
                  value={session?.username || "central_command"}
                  onChange={(e) => switchRole(e.target.value)}
                  className="bg-paper border border-sand rounded-[10px] px-2.5 py-1.5 text-xs font-semibold text-ink"
                >
                  {DEMO_ROLES.map((r) => (
                    <option key={r.user} value={r.user}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>

              <LanguageToggle lang={lang} onChange={setLang} />
            </div>
          </div>
          <OfflineBanner />
        </header>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 z-50 max-w-sm px-4 py-3 rounded-[12px] border text-xs font-semibold shadow-card ${toast.tone === "error"
            ? "bg-alert border-alert text-white"
            : toast.tone === "warn"
              ? "bg-marigold text-ink border-[#D99B00]"
              : toast.tone === "success"
                ? "bg-sage text-white border-sage"
                : "bg-white border-sand text-ink"
            }`}
        >
          {toast.message}
        </div>
      )}
    </>
  );
}

