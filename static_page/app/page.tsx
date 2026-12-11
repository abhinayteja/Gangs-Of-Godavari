"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  Compass,
  Droplets,
  HeartPulse,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { usePortal } from "@/components/PortalProvider";
import { RiverStretchMap } from "@/components/RiverStretchMap";
import { StatusBadge } from "@/components/StatusBadge";
import { STATUS_COLORS } from "@/lib/iccc/constants";
import type { Ghat } from "@/lib/iccc/types";

function formatIndianLakhs(count: number): string {
  if (count >= 100_000) {
    return `${(count / 100_000).toFixed(2)}L`;
  }
  return count.toLocaleString("en-IN");
}

export default function HomePage() {
  const {
    t,
    language,
    summary,
    ghats,
    secondsAgo,
    lowDataMode,
    bigButtonMode,
    triggerICCCSync,
  } = usePortal();

  const [selectedGhatId, setSelectedGhatId] = useState<number>(12);
  const [syncing, setSyncing] = useState(false);

  const selectedGhat: Ghat | undefined = useMemo(
    () => ghats.find((g) => g.id === selectedGhatId) ?? ghats[11] ?? ghats[0],
    [ghats, selectedGhatId]
  );

  const handleManualSync = async () => {
    setSyncing(true);
    await triggerICCCSync();
    setSyncing(false);
  };

  return (
    <div className="space-y-6">
      {/* Documentary Hero Banner */}
      <section className="card-stone overflow-hidden rounded-lg">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="flex flex-col justify-between p-5 sm:p-7 lg:col-span-7">
            <div>
              <div className="inline-flex items-center gap-2 rounded border border-temple-border bg-dawn-mist px-3 py-1 text-xs font-semibold text-ink-text">
                <span
                  aria-hidden="true"
                  className="dot-iccc-live h-2.5 w-2.5 rounded-full bg-forest-green"
                />
                <span>{t.heroLabel}</span>
              </div>

              <h1
                tabIndex={-1}
                className="mt-4 font-serif text-3xl font-bold tracking-tight text-ink-text sm:text-4xl"
              >
                {summary
                  ? `${formatIndianLakhs(summary.total_pilgrims_at_ghats)} ${t.pilgrimsAtGhats}`
                  : "Loading live ICCC telemetry..."}
              </h1>

              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                <span>
                  {summary
                    ? `${summary.total_pilgrims_at_ghats.toLocaleString("en-IN")} exact across ${summary.total_ghats} ghats`
                    : ""}
                </span>
                <span>•</span>
                <span className="font-semibold text-forest-dark">
                  {t.updatedFromICCC}: {secondsAgo} {t.secAgo}
                </span>
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={syncing}
                  className="inline-flex items-center gap-1 rounded border border-temple-border bg-dawn-mist px-2.5 py-1 text-xs font-semibold text-ink-text hover:bg-sandstone-ghat/30"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{syncing ? "Syncing..." : "Sync ICCC Now"}</span>
                </button>
              </p>
            </div>

            {/* Primary Action Buttons (3 clear actions in Big Button Mode) */}
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/book"
                className="btn-river btn-primary inline-flex items-center gap-2 rounded px-5 py-3 text-sm font-bold"
              >
                <CalendarCheck className="h-5 w-5" aria-hidden="true" />
                <span>{t.bookVipSlot}</span>
              </Link>

              <Link
                href="/route?need=wheelchair"
                className="btn-sandstone btn-secondary inline-flex items-center gap-2 rounded border border-temple-border px-5 py-3 text-sm font-bold"
              >
                <Navigation className="h-5 w-5" aria-hidden="true" />
                <span>{t.planWheelchairRoute}</span>
              </Link>

              {!bigButtonMode && (
                <Link
                  href="/live"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded border border-temple-border bg-dawn-mist px-4 py-3 text-sm font-semibold text-ink-text hover:bg-sandstone-ghat/30"
                >
                  <Compass className="h-5 w-5 text-river-water" aria-hidden="true" />
                  <span>{t.viewLiveGhats}</span>
                </Link>
              )}

              <Link
                href="/my-bookings#sos"
                className="inline-flex min-h-[48px] items-center gap-2 rounded bg-earth-red px-4 py-3 text-sm font-bold text-white hover:opacity-95"
              >
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                <span>{t.sosEmergency}</span>
              </Link>
            </div>
          </div>

          {/* Documentary Godavari Photo (Hidden in Low-Data 2G Mode) */}
          <div className="relative border-t border-temple-border bg-river-water lg:col-span-5 lg:border-l lg:border-t-0">
            {lowDataMode ? (
              <div className="flex h-full min-h-[200px] flex-col justify-center p-6 text-dawn-mist">
                <p className="text-xs font-bold uppercase tracking-wider text-accent-gold">
                  Low-Data 2G Mode Active (80% Data Saved)
                </p>
                <p className="mt-2 font-serif text-lg font-semibold">
                  Godavari Riverfront • Rajahmundry &amp; Kovvuru
                </p>
                <p className="mt-1 text-sm text-dawn-mist/85">
                  {summary?.water_safety_status ?? "Water Safe (1.1m–1.55m)"}
                </p>
              </div>
            ) : (
              <div className="relative h-60 w-full lg:h-full lg:min-h-[260px]">
                <img
                  src="/images/godavari-dawn.jpg"
                  alt="Calm sandstone steps at Godavari river ghat in Rajahmundry at dawn"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-ink-text/75 px-4 py-2 text-xs text-dawn-mist">
                  Godavari Riverfront at Dawn • {summary?.water_safety_status}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Control Panel Pushed Advisories */}
      {summary?.advisories && summary.advisories.length > 0 && (
        <section aria-label="Control Panel Public Advisories" className="space-y-2">
          {summary.advisories.map((adv) => {
            const title =
              language === "te"
                ? adv.title_te
                : language === "hi"
                ? adv.title_hi
                : adv.title_en;
            const msg =
              language === "te"
                ? adv.message_te
                : language === "hi"
                ? adv.message_hi
                : adv.message_en;
            const isCrit = adv.severity === "critical";
            return (
              <div
                key={adv.alert_id}
                className={`rounded-lg border-2 p-4 ${
                  isCrit
                    ? "border-earth-red bg-[#FFF1F3] text-ink-text"
                    : "border-terracotta bg-dawn-mist text-ink-text"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-terracotta">
                    DRISHTI Control Panel Advisory · DEMO DATA
                  </span>
                  <span className="text-xs text-ink-muted">
                    {new Date(adv.updated_at).toLocaleTimeString()}
                  </span>
                </div>
                <p className="mt-1 text-base font-bold text-ink-text">{title}</p>
                <p className="mt-0.5 text-sm text-ink-muted">{msg}</p>
              </div>
            );
          })}
        </section>
      )}

      {/* ICCC Smart Crowd Re-Balancer Alert (Demo Step 2: Ghat 12 RED -> Suggest Ghat 13 GREEN) */}
      {summary?.featured_rebalance && (
        <section
          aria-label="ICCC crowd re-balance recommendation"
          className="rounded-lg border-2 border-earth-red bg-dawn-mist p-4 sm:p-5"
        >
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-6 w-6 shrink-0 text-earth-red"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-earth-red">
                  {t.rebalanceAlertTitle}
                </p>
                <p className="mt-1 text-base font-bold text-ink-text">
                  Ghat {summary.featured_rebalance.crowded_ghat_id} (
                  {summary.featured_rebalance.crowded_ghat_name}) is{" "}
                  {summary.featured_rebalance.crowded_pct}% FULL • Wait{" "}
                  {summary.featured_rebalance.crowded_wait_min} min
                </p>
                <p className="mt-1 text-sm text-ink-muted">
                  ICCC suggests{" "}
                  <strong className="text-forest-dark">
                    Ghat {summary.featured_rebalance.suggested_ghat_id} (
                    {summary.featured_rebalance.suggested_ghat_name})
                  </strong>{" "}
                  — only {summary.featured_rebalance.distance_m}m away, currently{" "}
                  <strong className="text-forest-dark">
                    {summary.featured_rebalance.suggested_pct}% GREEN
                  </strong>
                  .
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href={`/book?ghat=${summary.featured_rebalance.suggested_ghat_id}`}
                className="btn-river inline-flex items-center gap-2 rounded px-4 py-2.5 text-sm font-bold"
              >
                <span>
                  {t.switchToSuggested} (Ghat {summary.featured_rebalance.suggested_ghat_id})
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() =>
                  setSelectedGhatId(summary.featured_rebalance!.crowded_ghat_id)
                }
                className="rounded border border-temple-border bg-temple-stone px-3 py-2 text-xs font-semibold text-ink-text"
              >
                Inspect Ghat {summary.featured_rebalance.crowded_ghat_id}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 4 Natural Status Counters */}
      {summary && (
        <section aria-label="Ghat status summary" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              { key: "GREEN", label: t.greenLabel, count: summary.green_count },
              { key: "YELLOW", label: t.yellowLabel, count: summary.yellow_count },
              { key: "ORANGE", label: t.orangeLabel, count: summary.orange_count },
              { key: "RED", label: t.redLabel, count: summary.red_count },
            ] as const
          ).map((item) => (
            <Link
              key={item.key}
              href={`/live?status=${item.key}`}
              className="card-stone flex flex-col justify-between rounded-lg p-4 transition-colors hover:bg-sandstone-ghat/30"
              style={{ borderLeftWidth: "6px", borderLeftColor: STATUS_COLORS[item.key].hex }}
            >
              <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                {item.label}
              </span>
              <span className="mt-1 font-serif text-2xl font-bold text-ink-text">
                {item.count} <span className="text-sm font-normal">ghats</span>
              </span>
            </Link>
          ))}
        </section>
      )}

      {/* Live 9,918m Map + Selected Ghat Inspection Card */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <RiverStretchMap
            ghats={ghats}
            selectedGhatId={selectedGhatId}
            onSelectGhat={(g) => setSelectedGhatId(g.id)}
          />
        </div>

        <aside className="lg:col-span-4">
          {selectedGhat ? (
            <div className="card-stone flex h-full flex-col justify-between rounded-lg p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      Ghat #{selectedGhat.id} • {selectedGhat.sector}
                    </p>
                    <h2 className="mt-0.5 font-serif text-xl font-bold text-ink-text">
                      {selectedGhat.name}
                    </h2>
                  </div>
                  <StatusBadge
                    status={selectedGhat.status}
                    pct={selectedGhat.occupancy_pct}
                    closed={selectedGhat.is_closed}
                  />
                </div>

                <dl className="mt-4 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between border-b border-temple-border pb-2">
                    <dt className="flex items-center gap-2 text-ink-muted">
                      <Users className="h-4 w-4 text-river-water" aria-hidden="true" />
                      Crowd Count
                    </dt>
                    <dd className="font-mono font-bold text-ink-text">
                      {selectedGhat.current_count.toLocaleString("en-IN")} /{" "}
                      {selectedGhat.total_capacity.toLocaleString("en-IN")} (
                      {selectedGhat.occupancy_pct}%)
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-b border-temple-border pb-2">
                    <dt className="flex items-center gap-2 text-ink-muted">
                      <MapPin className="h-4 w-4 text-river-water" aria-hidden="true" />
                      Estimated Wait
                    </dt>
                    <dd className="font-bold text-ink-text">
                      {selectedGhat.wait_time_min} min
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-b border-temple-border pb-2">
                    <dt className="flex items-center gap-2 text-ink-muted">
                      <Droplets className="h-4 w-4 text-river-water" aria-hidden="true" />
                      Water Level (IoT)
                    </dt>
                    <dd className="font-semibold text-forest-dark">
                      Safe {selectedGhat.water_level}m
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-b border-temple-border pb-2">
                    <dt className="text-ink-muted">Toilet Facility</dt>
                    <dd className="font-medium text-ink-text">
                      {selectedGhat.toilet_distance_m}m • queue {selectedGhat.toilet_queue_min}m
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-ink-muted">
                      <HeartPulse className="h-4 w-4 text-earth-red" aria-hidden="true" />
                      Medical Post
                    </dt>
                    <dd className="font-medium text-ink-text">
                      {selectedGhat.medical_distance_m}m away
                    </dd>
                  </div>
                </dl>

                {selectedGhat.suggested_ghat_id && (
                  <div className="mt-4 rounded border border-forest-green bg-[#E6EFE8] p-3 text-xs text-forest-dark">
                    <strong>ICCC Re-balance:</strong> Ghat {selectedGhat.id} is{" "}
                    {selectedGhat.status}. Try nearby{" "}
                    <strong>
                      Ghat {selectedGhat.suggested_ghat_id} ({selectedGhat.suggested_ghat_name})
                    </strong>{" "}
                    for faster GREEN bathing.
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-col gap-2">
                <Link
                  href={`/book?ghat=${
                    selectedGhat.suggested_ghat_id || selectedGhat.id
                  }`}
                  className="btn-river flex items-center justify-center gap-2 rounded px-4 py-2.5 text-sm font-bold"
                >
                  <span>
                    {selectedGhat.suggested_ghat_id
                      ? `Book Suggested Ghat ${selectedGhat.suggested_ghat_id}`
                      : `Book VIP Slot at Ghat ${selectedGhat.id}`}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href={`/route?ghat=${selectedGhat.suggested_ghat_id || selectedGhat.id}`}
                  className="flex min-h-[44px] items-center justify-center rounded border border-temple-border bg-dawn-mist px-4 py-2 text-sm font-semibold text-ink-text hover:bg-sandstone-ghat/30"
                >
                  Open Personalized Route
                </Link>
              </div>
            </div>
          ) : (
            <div className="card-stone rounded-lg p-5 text-sm text-ink-muted">
              Loading ghat telemetry...
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
