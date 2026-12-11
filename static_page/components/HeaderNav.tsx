"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Accessibility,
  Mic,
  Radio,
  ShieldAlert,
  WifiOff,
  X,
} from "lucide-react";
import { LANGUAGE_LABELS } from "@/lib/i18n/translations";
import type { LanguageCode } from "@/lib/iccc/types";
import { usePortal } from "./PortalProvider";

export function HeaderNav() {
  const pathname = usePathname();
  const {
    language,
    setLanguage,
    t,
    bigButtonMode,
    toggleBigButtonMode,
    lowDataMode,
    toggleLowDataMode,
    summary,
    secondsAgo,
    ghats,
    speakText,
  } = usePortal();

  const voiceDialogRef = useRef<HTMLDialogElement>(null);
  const [voiceQuery, setVoiceQuery] = useState("Ghat 12 how crowded?");
  const [voiceAnswer, setVoiceAnswer] = useState<string>("");

  const handleVoiceCheck = (queryText: string) => {
    const numMatch = queryText.match(/\d+/);
    const ghatId = numMatch ? Number(numMatch[0]) : 12;
    const g = ghats.find((item) => item.id === ghatId) || ghats[11];
    if (!g) return;

    const suggestionPart = g.suggested_ghat_id
      ? ` Central Command recommends Ghat ${g.suggested_ghat_id} (${g.suggested_ghat_name}) which is GREEN.`
      : "";
    const msg = `Ghat ${g.id}, ${g.name}, is ${g.status} at ${g.occupancy_pct}% capacity with a ${g.wait_time_min} minute wait.${suggestionPart}`;
    setVoiceAnswer(msg);
    speakText(msg);
  };

  const navItems = [
    { href: "/", label: t.navHome },
    { href: "/book", label: t.navBook },
    { href: "/live", label: t.navLive },
    { href: "/traffic", label: t.navTraffic },
    { href: "/route", label: t.navRoute },
    { href: "/my-bookings", label: t.navMyBookings },
    { href: "/admin", label: t.navAdmin },
  ];

  // In Big Button Mode, keep navigation focused on top 3 core actions (Phase 2E.2)
  const visibleNav = bigButtonMode
    ? [navItems[0], navItems[1], navItems[4], navItems[5]]
    : navItems;

  return (
    <header className="border-b border-temple-border bg-temple-stone text-ink-text">
      <a
        href="#main-content"
        className="visually-hidden inline-block bg-river-water px-4 py-2 text-sm font-semibold text-white focus:static focus:m-2"
      >
        Skip to main content
      </a>

      {/* Central Command Live Ribbon */}
      <div className="border-b border-temple-border bg-dawn-mist px-4 py-2 text-xs sm:text-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium text-ink-text">
            <span
              aria-hidden="true"
              className="dot-iccc-live inline-block h-2.5 w-2.5 rounded-full bg-forest-green"
            />
            <span>{t.updatedFromICCC}:</span>
            <span className="font-mono font-semibold text-forest-dark">
              {secondsAgo} {t.secAgo}
            </span>
            {summary && (
              <span className="hidden text-ink-muted md:inline">
                • {summary.green_count} GREEN / {summary.red_count} RED
              </span>
            )}
          </div>

          {/* Accessibility & Language Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="lang-select" className="visually-hidden">
              Select language
            </label>
            <select
              id="lang-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="min-h-[38px] rounded border border-temple-border bg-dawn-mist px-2.5 py-1 text-xs font-semibold text-ink-text"
            >
              {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleBigButtonMode}
              aria-pressed={bigButtonMode}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold ${bigButtonMode
                ? "border-river-water bg-river-water text-white"
                : "border-temple-border bg-dawn-mist text-ink-text"
                }`}
            >
              <Accessibility className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.bigButtonMode}</span>
            </button>

            <button
              type="button"
              onClick={toggleLowDataMode}
              aria-pressed={lowDataMode}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold ${lowDataMode
                ? "border-forest-green bg-forest-green text-white"
                : "border-temple-border bg-dawn-mist text-ink-text"
                }`}
            >
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.lowDataMode}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                voiceDialogRef.current?.showModal();
                handleVoiceCheck(voiceQuery);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded border border-temple-border bg-dawn-mist px-2.5 py-1 text-xs font-semibold text-ink-text hover:bg-temple-stone"
            >
              <Mic className="h-3.5 w-3.5 text-river-water" aria-hidden="true" />
              <span>{t.voiceAsk}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Brand + Primary Navigation */}
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 items-center justify-center rounded-md bg-river-water text-accent-gold"
            >
              <Radio className="h-6 w-6" />
            </div>
            <div>
              <div className="font-serif text-xl font-bold leading-tight text-ink-text">
                {t.brandTitle}
              </div>
              <div className="text-xs font-medium text-ink-muted">
                {t.brandSubtitle}
              </div>
            </div>
          </Link>

          <Link
            href="/my-bookings#sos"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded bg-earth-red px-3 py-2 text-xs font-bold text-white md:hidden"
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            SOS
          </Link>
        </div>

        <nav aria-label="Primary">
          <ul className="flex flex-wrap items-center gap-1.5">
            {visibleNav.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex min-h-[44px] items-center rounded px-3 py-2 text-sm font-semibold transition-colors ${active
                      ? "bg-river-water text-white"
                      : "bg-dawn-mist/70 text-ink-text hover:bg-sandstone-ghat/40"
                      }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Native Accessible Voice Query Dialog */}
      <dialog
        ref={voiceDialogRef}
        aria-labelledby="voice-dialog-title"
        className="w-full max-w-md rounded-lg border border-temple-border bg-dawn-mist p-6 text-ink-text shadow-lg backdrop:bg-ink-text/50"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="voice-dialog-title" className="font-serif text-lg font-bold">
            ICCC Voice Status Assistant
          </h2>
          <button
            type="button"
            onClick={() => voiceDialogRef.current?.close()}
            aria-label="Close voice assistant"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded border border-temple-border bg-temple-stone"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm text-ink-muted">
          Ask about any ghat number (1–373), e.g. &ldquo;Ghat 12 how crowded?&rdquo;
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleVoiceCheck(voiceQuery);
          }}
          className="mt-4 space-y-3"
        >
          <div>
            <label htmlFor="voice-query-input" className="block text-sm font-semibold">
              Ghat Question
            </label>
            <input
              id="voice-query-input"
              type="text"
              value={voiceQuery}
              onChange={(e) => setVoiceQuery(e.target.value)}
              className="mt-1 w-full rounded border border-temple-border bg-white px-3 py-2 text-ink-text"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-river rounded px-4 py-2 text-sm font-semibold">
              Ask &amp; Speak Reply
            </button>
            <button
              type="button"
              onClick={() => {
                setVoiceQuery("Ghat 13 how crowded?");
                handleVoiceCheck("Ghat 13 how crowded?");
              }}
              className="btn-sandstone rounded px-4 py-2 text-sm font-semibold"
            >
              Try Ghat 13
            </button>
          </div>
        </form>

        {voiceAnswer && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded border border-temple-border bg-temple-stone p-3 text-sm font-medium"
          >
            {voiceAnswer}
          </div>
        )}
      </dialog>
    </header>
  );
}
