"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Accessibility, Droplets, MapPin, TreePine, Volume2 } from "lucide-react";
import { usePortal } from "@/components/PortalProvider";
import { RiverStretchMap } from "@/components/RiverStretchMap";
import { StatusBadge } from "@/components/StatusBadge";
import type {
  Ghat,
  ParkingLot,
  PersonalizedRoute,
  RouteNeed,
} from "@/lib/iccc/types";

function RoutePlannerInner() {
  const searchParams = useSearchParams();
  const initialGhat = Number(searchParams.get("ghat") || "13");
  const initialNeed = (searchParams.get("need") as RouteNeed) || "wheelchair";

  const { t, ghats, language, speakText } = usePortal();
  const [parkingLots, setParkingLots] = useState<ParkingLot[]>([]);
  const [fromParkingId, setFromParkingId] = useState<number>(1);
  const [customGps, setCustomGps] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [toGhatId, setToGhatId] = useState<number>(
    initialGhat >= 1 && initialGhat <= 373 ? initialGhat : 13
  );
  const [need, setNeed] = useState<RouteNeed>(initialNeed);
  const [routes, setRoutes] = useState<PersonalizedRoute[]>([]);
  const [activeRouteId, setActiveRouteId] = useState<"A" | "B" | "C">("B");
  const [targetGhat, setTargetGhat] = useState<Ghat | null>(null);
  const [alternateGhat, setAlternateGhat] = useState<Ghat | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/parking/live")
      .then((r) => r.json())
      .then((d: { parking_lots: ParkingLot[] }) => setParkingLots(d.parking_lots))
      .catch(() => undefined);
  }, []);

  const calculateRoutes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/routes/personalized", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_parking_id: customGps ? undefined : fromParkingId,
          from_lat: customGps?.lat,
          from_lng: customGps?.lng,
          from_label: customGps ? "My Current GPS Location" : undefined,
          to_ghat_id: toGhatId,
          need,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        targetGhat: Ghat;
        alternateGhat: Ghat | null;
        routes: PersonalizedRoute[];
      };
      setTargetGhat(data.targetGhat);
      setAlternateGhat(data.alternateGhat);
      setRoutes(data.routes);
      const rec = data.routes.find((r) => r.recommended);
      if (rec) setActiveRouteId(rec.id);
    } finally {
      setLoading(false);
    }
  }, [customGps, fromParkingId, toGhatId, need]);

  useEffect(() => {
    calculateRoutes();
  }, [calculateRoutes]);

  const detectGPS = () => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCustomGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        },
        () => {
          setCustomGps({ lat: 17.0045, lng: 81.7782 });
        }
      );
    } else {
      setCustomGps({ lat: 17.0045, lng: 81.7782 });
    }
  };

  const activeRoute = routes.find((r) => r.id === activeRouteId) ?? routes[0];

  const getStepText = (step: PersonalizedRoute["steps"][number]) => {
    if (language === "te") return step.instruction_te;
    if (language === "hi") return step.instruction_hi;
    if (language === "ta") return step.instruction_ta;
    return step.instruction_en;
  };

  const handleVoiceReadout = () => {
    if (!activeRoute) return;
    const script = activeRoute.steps.map((s) => getStepText(s)).join(". ");
    speakText(script, language);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-ink-text">
          {t.routePlannerTitle}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          OSRM + ICCC Live Crowd Routing • Automatically avoids RED ghats &amp; selects ramps for
          elderly/wheelchair
        </p>
      </div>

      {/* Route Inputs Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          calculateRoutes();
        }}
        className="card-stone grid grid-cols-1 gap-4 rounded-lg p-5 md:grid-cols-12 md:items-end"
      >
        <div className="md:col-span-4">
          <label htmlFor="from-parking" className="block text-xs font-bold uppercase text-ink-muted">
            From (Parking Lot or GPS)
          </label>
          <div className="mt-1 flex gap-2">
            <select
              id="from-parking"
              value={fromParkingId}
              onChange={(e) => {
                setCustomGps(null);
                setFromParkingId(Number(e.target.value));
              }}
              className="min-h-[46px] flex-1 rounded border border-temple-border bg-dawn-mist px-3 text-sm"
            >
              {parkingLots.map((lot) => (
                <option key={lot.id} value={lot.id}>
                  {lot.name} ({lot.occupancy_pct}%)
                </option>
              ))}
              {parkingLots.length === 0 && (
                <option value={1}>Kovvuru Bridge West Lot</option>
              )}
            </select>
            <button
              type="button"
              onClick={detectGPS}
              className="inline-flex min-h-[46px] items-center gap-1 rounded border border-temple-border bg-dawn-mist px-3 text-xs font-bold text-river-water"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              GPS
            </button>
          </div>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="to-ghat" className="block text-xs font-bold uppercase text-ink-muted">
            To Ghat (#1–373)
          </label>
          <select
            id="to-ghat"
            value={toGhatId}
            onChange={(e) => setToGhatId(Number(e.target.value))}
            className="mt-1 min-h-[46px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
          >
            {ghats.slice(0, 40).map((g) => (
              <option key={g.id} value={g.id}>
                Ghat {g.id}: {g.name} ({g.status})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="route-need" className="block text-xs font-bold uppercase text-ink-muted">
            Pilgrim Need
          </label>
          <select
            id="route-need"
            value={need}
            onChange={(e) => setNeed(e.target.value as RouteNeed)}
            className="mt-1 min-h-[46px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
          >
            <option value="normal">Normal Pilgrim</option>
            <option value="wheelchair">Wheelchair (Ramps Only)</option>
            <option value="elderly">Elderly (60+ Shade &amp; E-Cart)</option>
            <option value="family">Family with Children</option>
            <option value="women">Women Priority Safe Corridor</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="btn-river w-full rounded px-4 py-3 text-sm font-bold"
          >
            {loading ? "Routing..." : "Find Routes"}
          </button>
        </div>
      </form>

      {/* Rebalance Note if user picked RED Ghat */}
      {targetGhat && alternateGhat && (
        <div
          role="status"
          className="rounded border-2 border-forest-green bg-[#E6EFE8] p-4 text-sm text-forest-dark"
        >
          <strong>ICCC Safety Diversion:</strong> Ghat {targetGhat.id} ({targetGhat.name}) is{" "}
          {targetGhat.status} ({targetGhat.occupancy_pct}%). Routes automatically guide you to nearby{" "}
          <strong>
            Ghat {alternateGhat.id} ({alternateGhat.name} • {alternateGhat.occupancy_pct}% GREEN)
          </strong>
          .
        </div>
      )}

      {/* 3 Route Options Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {routes.map((route) => {
          const active = route.id === activeRoute?.id;
          return (
            <button
              key={route.id}
              type="button"
              onClick={() => setActiveRouteId(route.id)}
              className={`card-stone flex flex-col justify-between rounded-lg p-4 text-left transition-colors ${
                active ? "ring-2 ring-river-water bg-dawn-mist" : ""
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold uppercase text-river-water">
                    {route.badge}
                  </span>
                  <StatusBadge status={route.crowd_status} />
                </div>
                <h2 className="mt-1 font-serif text-lg font-bold text-ink-text">
                  {route.title}
                </h2>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-ink-muted">
                <span className="text-base font-bold text-ink-text">
                  {route.duration_min} min
                </span>
                <span>{(route.distance_m / 1000).toFixed(2)} km</span>
                {route.wheelchair_friendly && (
                  <span className="inline-flex items-center gap-1 text-forest-dark">
                    <Accessibility className="h-3.5 w-3.5" aria-hidden="true" /> No Stairs
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Polyline Map + Turn-by-turn Steps + Voice */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <RiverStretchMap
            ghats={ghats}
            selectedGhatId={alternateGhat?.id ?? toGhatId}
            routePolyline={activeRoute?.polyline ?? []}
          />
        </div>

        {activeRoute && (
          <section className="card-stone rounded-lg p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-ink-text">
                Turn-by-Turn Steps ({activeRoute.duration_min} min)
              </h2>
              <button
                type="button"
                onClick={handleVoiceReadout}
                className="btn-river inline-flex items-center gap-1.5 rounded px-3 py-2 text-xs font-bold"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Speak Route ({language.toUpperCase()})</span>
              </button>
            </div>

            <ol className="mt-4 space-y-3">
              {activeRoute.steps.map((s, idx) => (
                <li
                  key={idx}
                  className="flex gap-3 rounded border border-temple-border bg-dawn-mist p-3 text-sm"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-river-water text-xs font-bold text-white">
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-medium text-ink-text">{getStepText(s)}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{s.distance_m} meters</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded border border-temple-border bg-dawn-mist p-3 text-xs">
                <p className="flex items-center gap-1.5 font-bold text-forest-dark">
                  <TreePine className="h-4 w-4" aria-hidden="true" />
                  Shade Points
                </p>
                <ul className="mt-1.5 space-y-1 text-ink-muted">
                  {activeRoute.shade_points.map((sp) => (
                    <li key={sp}>• {sp}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded border border-temple-border bg-dawn-mist p-3 text-xs">
                <p className="flex items-center gap-1.5 font-bold text-river-water">
                  <Droplets className="h-4 w-4" aria-hidden="true" />
                  RO Water &amp; Aid
                </p>
                <ul className="mt-1.5 space-y-1 text-ink-muted">
                  {activeRoute.water_points.map((wp) => (
                    <li key={wp}>• {wp}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default function RoutePage() {
  return (
    <Suspense
      fallback={
        <div className="card-stone rounded-lg p-6 text-sm text-ink-muted">
          Loading personalized route planner...
        </div>
      }
    >
      <RoutePlannerInner />
    </Suspense>
  );
}
