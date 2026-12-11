"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bus, Car, Navigation } from "lucide-react";
import { usePortal } from "@/components/PortalProvider";
import { RiverStretchMap } from "@/components/RiverStretchMap";
import { StatusBadge } from "@/components/StatusBadge";
import { STATUS_COLORS } from "@/lib/iccc/constants";
import type { EBus, ParkingLot, TrafficUpdate } from "@/lib/iccc/types";

export default function TrafficPage() {
  const { t, ghats, secondsAgo } = usePortal();
  const [lots, setLots] = useState<ParkingLot[]>([]);
  const [recommendedLot, setRecommendedLot] = useState<ParkingLot | null>(null);
  const [buses, setBuses] = useState<EBus[]>([]);
  const [busTotal, setBusTotal] = useState(200);
  const [traffic, setTraffic] = useState<TrafficUpdate[]>([]);
  const [plate, setPlate] = useState("AP39GH1234");
  const [plateResult, setPlateResult] = useState<{
    plate: string;
    tow_warning: boolean;
    message: string;
    zone?: string;
  } | null>(null);

  const loadTrafficAndParking = useCallback(async () => {
    try {
      const [pRes, tRes] = await Promise.all([
        fetch("/api/parking/live", { cache: "no-store" }),
        fetch("/api/traffic/live", { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const pData = (await pRes.json()) as {
          parking_lots: ParkingLot[];
          recommended_lot: ParkingLot | null;
          ebuses_total: number;
          ebuses: EBus[];
        };
        setLots(pData.parking_lots);
        setRecommendedLot(pData.recommended_lot);
        setBusTotal(pData.ebuses_total);
        setBuses(pData.ebuses);
      }
      if (tRes.ok) {
        const tData = (await tRes.json()) as {
          traffic_updates: TrafficUpdate[];
        };
        setTraffic(tData.traffic_updates);
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    loadTrafficAndParking();
    const timer = setInterval(loadTrafficAndParking, 30_000);
    return () => clearInterval(timer);
  }, [loadTrafficAndParking]);

  const checkPlate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plate.trim()) return;
    const res = await fetch(`/api/traffic/live?plate=${encodeURIComponent(plate)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        vehicle_status: {
          plate: string;
          tow_warning: boolean;
          message: string;
          zone?: string;
        } | null;
      };
      setPlateResult(data.vehicle_status);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-ink-text">
          {t.parkingTitle}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Drone parking counts, Traffic Police road closures, and {busTotal} live E-Buses • Updated{" "}
          {secondsAgo} sec ago
        </p>
      </div>

      {/* Parking Capacity Bars */}
      <section aria-label="Parking lots" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {lots.map((lot) => {
          const palette = STATUS_COLORS[lot.status];
          return (
            <article key={lot.id} className="card-stone rounded-lg p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-ink-muted">{lot.zone}</p>
                  <h2 className="font-serif text-lg font-bold text-ink-text">{lot.name}</h2>
                </div>
                <StatusBadge status={lot.status} pct={lot.occupancy_pct} />
              </div>

              <div className="mt-3">
                <div className="flex justify-between text-xs font-medium">
                  <span>
                    {lot.occupied.toLocaleString("en-IN")} /{" "}
                    {lot.total_capacity.toLocaleString("en-IN")} vehicles
                  </span>
                  <span className="font-bold">{lot.occupancy_pct}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={lot.occupancy_pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${lot.name} occupancy`}
                  className="mt-1.5 h-3 w-full overflow-hidden rounded bg-dawn-mist"
                >
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${lot.occupancy_pct}%`,
                      backgroundColor: palette.hex,
                    }}
                  />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1 font-semibold text-river-water">
                  <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                  E-Bus ETA: {lot.shuttle_eta_min} min
                </span>
                <span>Drops at Ghat #{lot.nearest_ghat_id}</span>
              </div>

              {(lot.status === "ORANGE" || lot.status === "RED") && recommendedLot && (
                <p className="mt-2 rounded bg-[#E6EFE8] px-2.5 py-1.5 text-xs font-medium text-forest-dark">
                  ICCC Alternate: <strong>{recommendedLot.name}</strong> ({recommendedLot.occupancy_pct}%{" "}
                  {recommendedLot.status})
                </p>
              )}
            </article>
          );
        })}
      </section>

      {/* Road Closures + Vehicle Tow Warning */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="card-stone rounded-lg p-5 lg:col-span-7">
          <h2 className="font-serif text-xl font-bold text-ink-text">
            {t.roadClosuresTitle}
          </h2>
          <ul className="mt-4 space-y-3">
            {traffic.map((item) => (
              <li
                key={item.id}
                className="rounded border border-temple-border bg-dawn-mist p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-ink-text">{item.road_name}</span>
                  <span
                    className="rounded px-2 py-0.5 text-xs font-bold text-white"
                    style={{
                      backgroundColor:
                        item.status === "CLOSED"
                          ? "#8B3A3A"
                          : item.status === "SLOW"
                          ? "#B87A4A"
                          : "#3A6B4A",
                    }}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-ink-text">{item.message}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-river-water">
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                  Divert: {item.divert_to}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="card-stone rounded-lg p-5 lg:col-span-5">
          <h2 className="font-serif text-xl font-bold text-ink-text">
            Vehicle Tow Warning Lookup
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Check if your parked vehicle is flagged by ICCC Traffic Cameras or crane patrol.
          </p>

          <form onSubmit={checkPlate} className="mt-4 space-y-3">
            <div>
              <label htmlFor="plate-input" className="block text-sm font-semibold">
                Vehicle Registration Plate
              </label>
              <input
                id="plate-input"
                type="text"
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder="e.g. AP39GH1234"
                className="mt-1 min-h-[48px] w-full rounded border border-temple-border bg-dawn-mist px-3 font-mono uppercase text-ink-text"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-river inline-flex items-center gap-2 rounded px-4 py-2 text-sm font-bold">
                <Car className="h-4 w-4" aria-hidden="true" />
                <span>Check Tow Status</span>
              </button>
              <button
                type="button"
                onClick={() => setPlate("AP05CD8821")}
                className="rounded border border-temple-border bg-dawn-mist px-3 py-2 text-xs font-semibold"
              >
                Try Clear Plate
              </button>
            </div>
          </form>

          {plateResult && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-4 rounded border p-3.5 text-sm ${
                plateResult.tow_warning
                  ? "border-earth-red bg-[#F2E3E3] text-[#642424]"
                  : "border-forest-green bg-[#E6EFE8] text-forest-dark"
              }`}
            >
              <div className="flex items-start gap-2">
                {plateResult.tow_warning && (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <p className="font-mono font-bold">{plateResult.plate}</p>
                  {plateResult.zone && (
                    <p className="text-xs font-semibold">{plateResult.zone}</p>
                  )}
                  <p className="mt-1">{plateResult.message}</p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Live Parking + 200 E-Bus GIS Map */}
      <RiverStretchMap ghats={ghats} parkingLots={lots} ebuses={buses} />
    </div>
  );
}
