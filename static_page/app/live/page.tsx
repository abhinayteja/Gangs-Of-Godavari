"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Accessibility, Droplets, HeartPulse, Search, Users } from "lucide-react";
import { usePortal } from "@/components/PortalProvider";
import { StatusBadge } from "@/components/StatusBadge";
import type { CrowdStatus } from "@/lib/iccc/types";

export default function LiveGhatsPage() {
  const { ghats, secondsAgo } = usePortal();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CrowdStatus>("ALL");
  const [wheelchairOnly, setWheelchairOnly] = useState(false);
  const [sortMode, setSortMode] = useState<"green_first" | "id">("green_first");
  const [visibleCount, setVisibleCount] = useState(36);

  const filtered = useMemo(() => {
    const rank: Record<CrowdStatus, number> = {
      GREEN: 0,
      YELLOW: 1,
      ORANGE: 2,
      RED: 3,
    };

    const q = search.trim().toLowerCase();
    const list = ghats.filter((g) => {
      if (statusFilter !== "ALL" && g.status !== statusFilter) return false;
      if (wheelchairOnly && !g.wheelchair_accessible) return false;
      if (q) {
        return (
          g.name.toLowerCase().includes(q) ||
          g.sector.toLowerCase().includes(q) ||
          String(g.id) === q
        );
      }
      return true;
    });

    if (sortMode === "green_first") {
      return [...list].sort(
        (a, b) =>
          rank[a.status] - rank[b.status] || a.occupancy_pct - b.occupancy_pct
      );
    }
    return [...list].sort((a, b) => a.id - b.id);
  }, [ghats, search, statusFilter, wheelchairOnly, sortMode]);

  const shown = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-bold text-ink-text">
            373 Live Ghats — Central Command Feed
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Sorted GREEN first by default • Updated {secondsAgo} sec ago from ICCC
          </p>
        </div>
        <Link
          href="/book"
          className="btn-river inline-flex items-center justify-center rounded px-5 py-2.5 text-sm font-bold"
        >
          Book VIP Slot
        </Link>
      </div>

      {/* Filters inside semantic <search> landmark */}
      <search>
        <form
          onSubmit={(e) => e.preventDefault()}
          className="card-stone grid grid-cols-1 gap-3 rounded-lg p-4 md:grid-cols-12 md:items-end"
        >
          <div className="md:col-span-5">
            <label htmlFor="ghat-search" className="block text-xs font-bold uppercase text-ink-muted">
              Search by Ghat Name, Sector, or Number (1–373)
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="ghat-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. Padmavathi, 12, Kovvuru..."
                className="min-h-[46px] w-full rounded border border-temple-border bg-dawn-mist pl-9 pr-3 text-sm text-ink-text"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="status-filter" className="block text-xs font-bold uppercase text-ink-muted">
              Crowd Status
            </label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "ALL" | CrowdStatus)}
              className="mt-1 min-h-[46px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm font-medium text-ink-text"
            >
              <option value="ALL">All Statuses ({ghats.length})</option>
              <option value="GREEN">GREEN Only (Safe)</option>
              <option value="YELLOW">YELLOW (Moderate)</option>
              <option value="ORANGE">ORANGE (Heavy)</option>
              <option value="RED">RED (Full)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="sort-mode" className="block text-xs font-bold uppercase text-ink-muted">
              Sort By
            </label>
            <select
              id="sort-mode"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as "green_first" | "id")}
              className="mt-1 min-h-[46px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm font-medium text-ink-text"
            >
              <option value="green_first">GREEN First</option>
              <option value="id">Ghat # (1–373)</option>
            </select>
          </div>

          <div className="flex items-center gap-2 md:col-span-2">
            <input
              id="wheelchair-filter"
              type="checkbox"
              checked={wheelchairOnly}
              onChange={(e) => setWheelchairOnly(e.target.checked)}
              className="h-5 w-5 accent-river-water"
            />
            <label htmlFor="wheelchair-filter" className="text-sm font-semibold text-ink-text">
              Wheelchair Ramps
            </label>
          </div>
        </form>
      </search>

      <p className="text-sm font-medium text-ink-muted" role="status" aria-live="polite">
        Showing {shown.length} of {filtered.length} matching ghats
      </p>

      {/* Live Ghat Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((g) => (
          <article key={g.id} className="card-stone flex flex-col justify-between rounded-lg p-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-ink-muted">
                    Ghat #{g.id} • {g.sector} ({g.stretch_meter}m)
                  </p>
                  <h2 className="mt-0.5 font-serif text-lg font-bold text-ink-text">
                    {g.name}
                  </h2>
                </div>
                <StatusBadge status={g.status} pct={g.occupancy_pct} closed={g.is_closed} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded border border-temple-border bg-dawn-mist p-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-river-water" aria-hidden="true" />
                  <span>
                    <strong>{g.current_count.toLocaleString("en-IN")}</strong>/{g.total_capacity}
                  </span>
                </div>
                <div>
                  Wait: <strong>{g.wait_time_min} min</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <Droplets className="h-3.5 w-3.5 text-river-water" aria-hidden="true" />
                  <span>Water Safe {g.water_level}m</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <HeartPulse className="h-3.5 w-3.5 text-earth-red" aria-hidden="true" />
                  <span>Medical {g.medical_distance_m}m</span>
                </div>
                <div className="col-span-2 text-ink-muted">
                  Toilet {g.toilet_distance_m}m (queue {g.toilet_queue_min}m)
                  {g.wheelchair_accessible && (
                    <span className="ml-2 inline-flex items-center gap-1 font-semibold text-forest-dark">
                      <Accessibility className="h-3 w-3" aria-hidden="true" /> Ramp OK
                    </span>
                  )}
                </div>
              </div>

              {g.suggested_ghat_id && (
                <p className="mt-2 rounded bg-[#E6EFE8] px-2.5 py-1.5 text-xs font-medium text-forest-dark">
                  ICCC Tip: Switch to Ghat {g.suggested_ghat_id} ({g.suggested_ghat_name})
                </p>
              )}
            </div>

            <div className="mt-4 flex gap-2">
              <Link
                href={`/book?ghat=${g.suggested_ghat_id || g.id}`}
                className="btn-river flex-1 rounded px-3 py-2 text-center text-xs font-bold"
              >
                {g.suggested_ghat_id ? `Book Ghat ${g.suggested_ghat_id}` : "Book VIP Slot"}
              </Link>
              <Link
                href={`/route?ghat=${g.id}`}
                className="rounded border border-temple-border bg-dawn-mist px-3 py-2 text-xs font-semibold text-ink-text hover:bg-sandstone-ghat/30"
              >
                Route
              </Link>
            </div>
          </article>
        ))}
      </div>

      {visibleCount < filtered.length && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 48)}
            className="btn-sandstone rounded px-6 py-3 text-sm font-bold"
          >
            Load More Ghats ({filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
