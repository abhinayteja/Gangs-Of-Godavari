"use client";

import React, { useState } from "react";
import { CheckCircle2, Lock, QrCode, Shield, Sliders, XCircle } from "lucide-react";
import { usePortal } from "@/components/PortalProvider";
import { StatusBadge } from "@/components/StatusBadge";

export default function AdminPage() {
  const { ghats, refreshLiveData, savedBookings } = usePortal();

  const [pin, setPin] = useState("1947");
  const [selectedGhatId, setSelectedGhatId] = useState<number>(12);
  const [occupancyPct, setOccupancyPct] = useState<number>(96);
  const [vipCapacity, setVipCapacity] = useState<number>(500);
  const [isClosed, setIsClosed] = useState<boolean>(false);
  const [adminStatus, setAdminStatus] = useState<string | null>(null);

  const [qrInput, setQrInput] = useState(savedBookings[0]?.qr_code || "");
  const [qrResult, setQrResult] = useState<{
    valid: boolean;
    reason?: string;
    payload?: {
      ref: string;
      ghat_id: number;
      ghat_name: string;
      date: string;
      start_time: string;
      end_time: string;
      persons: number;
      type: string;
    };
  } | null>(null);

  const selectedGhat = ghats.find((g) => g.id === selectedGhatId);

  const handleApplyOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminStatus(null);
    const res = await fetch("/api/admin/ghat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin,
        ghat_id: selectedGhatId,
        occupancy_pct: occupancyPct,
        vip_capacity: vipCapacity,
        is_closed: isClosed,
      }),
    });

    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setAdminStatus(`Error: ${data.error || "Unauthorized"}`);
      return;
    }

    await refreshLiveData();
    setAdminStatus(
      `Applied Central Command override to Ghat #${selectedGhatId} — pushed live to all clients.`
    );
  };

  const handleVerifyQR = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/bookings/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ qr_code: qrInput }),
    });
    const data = await res.json();
    setQrResult(data);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-ink-text">
          ICCC Central Command Admin &amp; Gate QR Scanner
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Role-protected ghat capacity overrides, emergency closures &amp; offline HMAC QR gate
          verification
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Ghat Override Controls */}
        <section className="card-stone rounded-lg p-5">
          <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-ink-text">
            <Sliders className="h-5 w-5 text-river-water" aria-hidden="true" />
            <span>Central Command Ghat Override</span>
          </h2>

          <form onSubmit={handleApplyOverride} className="mt-4 space-y-4">
            <div>
              <label htmlFor="admin-pin" className="block text-xs font-bold uppercase text-ink-muted">
                Command PIN (Demo default: 1947)
              </label>
              <div className="relative mt-1">
                <Lock
                  className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="admin-pin"
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="min-h-[44px] w-full rounded border border-temple-border bg-dawn-mist pl-9 pr-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-ghat" className="block text-xs font-bold uppercase text-ink-muted">
                Target Ghat
              </label>
              <select
                id="admin-ghat"
                value={selectedGhatId}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setSelectedGhatId(nextId);
                  const found = ghats.find((g) => g.id === nextId);
                  if (found) {
                    setOccupancyPct(found.occupancy_pct);
                    setIsClosed(found.is_closed);
                  }
                }}
                className="mt-1 min-h-[44px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
              >
                {ghats.slice(0, 40).map((g) => (
                  <option key={g.id} value={g.id}>
                    Ghat #{g.id} — {g.name} ({g.status} • {g.occupancy_pct}%)
                  </option>
                ))}
              </select>
            </div>

            {selectedGhat && (
              <div className="flex items-center justify-between rounded border border-temple-border bg-dawn-mist px-3 py-2 text-xs">
                <span>Current Live Status:</span>
                <StatusBadge
                  status={selectedGhat.status}
                  pct={selectedGhat.occupancy_pct}
                  closed={selectedGhat.is_closed}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="admin-occ" className="block text-xs font-bold uppercase text-ink-muted">
                  Crowd Occupancy % (0–100)
                </label>
                <input
                  id="admin-occ"
                  type="number"
                  min={0}
                  max={100}
                  value={occupancyPct}
                  onChange={(e) => setOccupancyPct(Number(e.target.value))}
                  className="mt-1 min-h-[44px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="admin-cap" className="block text-xs font-bold uppercase text-ink-muted">
                  VIP Slot Capacity
                </label>
                <input
                  id="admin-cap"
                  type="number"
                  min={50}
                  max={2000}
                  value={vipCapacity}
                  onChange={(e) => setVipCapacity(Number(e.target.value))}
                  className="mt-1 min-h-[44px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="admin-close"
                type="checkbox"
                checked={isClosed}
                onChange={(e) => setIsClosed(e.target.checked)}
                className="h-5 w-5 accent-earth-red"
              />
              <label htmlFor="admin-close" className="text-sm font-semibold text-ink-text">
                Emergency Close Ghat (Blocks new VIP bookings)
              </label>
            </div>

            <button type="submit" className="btn-river inline-flex items-center gap-2 rounded px-5 py-2.5 text-sm font-bold">
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>Push Override to Live Network</span>
            </button>

            {adminStatus && (
              <p
                role="status"
                aria-live="polite"
                className="rounded border border-temple-border bg-dawn-mist p-3 text-xs font-semibold text-ink-text"
              >
                {adminStatus}
              </p>
            )}
          </form>
        </section>

        {/* Gate Offline QR Verifier */}
        <section className="card-stone rounded-lg p-5">
          <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-ink-text">
            <QrCode className="h-5 w-5 text-river-water" aria-hidden="true" />
            <span>Gate Scanner — HMAC-SHA256 QR Verifier</span>
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Verifies cryptographic signature and slot+1hr expiry without requiring pilgrim internet.
          </p>

          <form onSubmit={handleVerifyQR} className="mt-4 space-y-3">
            <div>
              <label htmlFor="qr-token-input" className="block text-xs font-bold uppercase text-ink-muted">
                Scanned QR Token
              </label>
              <textarea
                id="qr-token-input"
                rows={4}
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="Paste HMAC-signed QR token..."
                className="mt-1 w-full rounded border border-temple-border bg-dawn-mist p-3 font-mono text-xs text-ink-text"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-river rounded px-5 py-2.5 text-sm font-bold">
                Verify Pass Signature
              </button>
              {savedBookings[0] && (
                <button
                  type="button"
                  onClick={() => setQrInput(savedBookings[0].qr_code)}
                  className="btn-sandstone rounded px-4 py-2 text-xs font-bold"
                >
                  Load Latest Local Pass
                </button>
              )}
            </div>
          </form>

          {qrResult && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-4 rounded border p-4 text-sm ${
                qrResult.valid
                  ? "border-forest-green bg-[#E6EFE8] text-forest-dark"
                  : "border-earth-red bg-[#F2E3E3] text-[#642424]"
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {qrResult.valid ? (
                  <>
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    <span>VALID VIP PASS — ALLOW ENTRY</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5" aria-hidden="true" />
                    <span>INVALID / REJECTED: {qrResult.reason}</span>
                  </>
                )}
              </div>

              {qrResult.payload && (
                <p className="mt-2 text-xs">
                  Ref: <strong>{qrResult.payload.ref}</strong> • Ghat #{qrResult.payload.ghat_id} (
                  {qrResult.payload.ghat_name}) • {qrResult.payload.date}{" "}
                  {qrResult.payload.start_time}–{qrResult.payload.end_time} •{" "}
                  {qrResult.payload.persons} pilgrim(s)
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
