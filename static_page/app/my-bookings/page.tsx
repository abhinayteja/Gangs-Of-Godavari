"use client";

import React, { useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  Accessibility,
  Camera,
  Download,
  MessageCircle,
  Search,
  Share2,
  ShieldAlert,
  Users,
} from "lucide-react";
import { usePortal } from "@/components/PortalProvider";
import type {
  BookingRecord,
  LostFoundResult,
  SOSAlert,
} from "@/lib/iccc/types";

interface FamilyMember {
  id: string;
  name: string;
  phone: string;
  lastLocation: string;
}

export default function MyBookingsPage() {
  const {
    t,
    savedBookings,
    saveBookingOffline,
    bigButtonMode,
    toggleBigButtonMode,
  } = usePortal();

  const [phoneQuery, setPhoneQuery] = useState("");
  const [serverBookings, setServerBookings] = useState<BookingRecord[]>([]);
  const [sosLoading, setSosLoading] = useState(false);
  const [sosAlert, setSosAlert] = useState<SOSAlert | null>(null);

  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([
    {
      id: "fm-1",
      name: "Lakshmi Devi (Mother, 68)",
      phone: "+91 98765 11223",
      lastLocation: "Padmavathi Ghat (Ghat 13) • GREEN",
    },
    {
      id: "fm-2",
      name: "Rama Rao (Father, 71)",
      phone: "+91 98765 44556",
      lastLocation: "Shaded Pavilion #2 • 120m from Ghat 13",
    },
  ]);
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberPhone, setNewMemberPhone] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  const [lostName, setLostName] = useState("");
  const [lostAge, setLostAge] = useState("65");
  const [lostClothing, setLostClothing] = useState("Yellow cotton saree, blue bag");
  const [lostPhotoName, setLostPhotoName] = useState<string | null>(null);
  const [lostResult, setLostResult] = useState<LostFoundResult | null>(null);
  const [lostLoading, setLostLoading] = useState(false);

  const allPasses = [
    ...savedBookings,
    ...serverBookings.filter((sb) => !savedBookings.some((b) => b.id === sb.id)),
  ];

  const handleLookupPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(
      `/api/bookings?phone=${encodeURIComponent(phoneQuery.trim())}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = (await res.json()) as { bookings: BookingRecord[] };
      setServerBookings(data.bookings);
      data.bookings.forEach(saveBookingOffline);
    }
  };

  const downloadOfflinePass = (booking: BookingRecord) => {
    const content = [
      "PUSHKARA DARSHAN — OFFLINE VIP PASS",
      `Reference: ${booking.booking_ref}`,
      `Ghat: #${booking.ghat_id} (${booking.ghat_name})`,
      `Date: ${booking.booking_date}`,
      `Slot: ${booking.start_time} - ${booking.end_time}`,
      `Persons: ${booking.persons} (${booking.booking_type})`,
      `Gate Expiry: ${booking.expires_at}`,
      `HMAC QR Token: ${booking.qr_code}`,
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${booking.booking_ref}-offline-pass.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTriggerSOS = async () => {
    setSosLoading(true);
    const sendSos = async (lat: number, lng: number) => {
      try {
        const res = await fetch("/api/sos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_phone: allPasses[0]?.user_phone || "+91-9876543210",
            lat,
            lng,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { alert: SOSAlert };
          setSosAlert(data.alert);
        }
      } finally {
        setSosLoading(false);
      }
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendSos(pos.coords.latitude, pos.coords.longitude),
        () => sendSos(17.0021, 81.7712),
        { timeout: 2500 }
      );
    } else {
      await sendSos(17.0021, 81.7712);
    }
  };

  const addFamilyMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (familyMembers.length >= 6 || !newMemberName.trim()) return;
    setFamilyMembers((prev) => [
      ...prev,
      {
        id: `fm-${Date.now()}`,
        name: newMemberName.trim(),
        phone: newMemberPhone.trim() || "+91 90000 00000",
        lastLocation: "Synced with Group Beacon • Active",
      },
    ]);
    setNewMemberName("");
    setNewMemberPhone("");
  };

  const handleLostFoundSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lostName.trim()) return;
    setLostLoading(true);
    try {
      const res = await fetch("/api/lost-found", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          person_name: lostName,
          age_approx: lostAge,
          clothing_note: lostClothing,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { result: LostFoundResult };
        setLostResult(data.result);
      }
    } finally {
      setLostLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif text-3xl font-bold text-ink-text">
            {t.myPassesTitle}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Offline PWA QR passes, Family group tracking (up to 6 members), 1-Tap SOS &amp; CCTV
            Lost &amp; Found
          </p>
        </div>

        <button
          type="button"
          onClick={toggleBigButtonMode}
          aria-pressed={bigButtonMode}
          className="btn-sandstone inline-flex items-center gap-2 rounded border border-temple-border px-4 py-2.5 text-sm font-bold"
        >
          <Accessibility className="h-5 w-5" aria-hidden="true" />
          <span>{bigButtonMode ? "Big Button Mode: ON" : "Enable Big Button Mode (60+)"}</span>
        </button>
      </div>

      {/* 1-Tap SOS Medical Dispatch */}
      <section
        id="sos"
        aria-label="Emergency SOS Medical Dispatch"
        className="rounded-lg border-2 border-earth-red bg-[#F2E3E3] p-5"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#642424]">
              1-Tap Medical SOS (ICCC 3-Tier Bike Ambulance)
            </h2>
            <p className="mt-1 text-sm text-[#642424]/90">
              Sends your live GPS directly to Central Command Medical Desk &amp; dispatches the
              nearest Tier-1 bike ambulance.
            </p>
          </div>
          <button
            type="button"
            onClick={handleTriggerSOS}
            disabled={sosLoading}
            className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded bg-earth-red px-6 py-3 text-base font-bold text-white hover:opacity-95"
          >
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <span>{sosLoading ? "Sending GPS to ICCC..." : t.sosEmergency}</span>
          </button>
        </div>

        {sosAlert && (
          <div
            role="alert"
            className="mt-4 rounded border border-earth-red bg-dawn-mist p-4 text-sm text-ink-text"
          >
            <p className="font-bold text-earth-red">
              SOS DISPATCHED • ID {sosAlert.id}
            </p>
            <p className="mt-1">
              <strong>Assigned Unit:</strong> {sosAlert.assigned_unit}
            </p>
            <p>
              <strong>Nearest Ghat:</strong> Ghat #{sosAlert.nearest_ghat_id} (
              {sosAlert.nearest_ghat_name}) • <strong>ETA: {sosAlert.eta_min} min</strong>
            </p>
          </div>
        )}
      </section>

      {/* Offline VIP Passes */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <h2 className="font-serif text-2xl font-bold text-ink-text">
            My VIP Passes (Cached Offline)
          </h2>

          <form onSubmit={handleLookupPhone} className="flex gap-2">
            <label htmlFor="lookup-phone" className="visually-hidden">
              Lookup booking by phone number
            </label>
            <input
              id="lookup-phone"
              type="tel"
              value={phoneQuery}
              onChange={(e) => setPhoneQuery(e.target.value)}
              placeholder="Lookup by mobile..."
              className="min-h-[44px] rounded border border-temple-border bg-dawn-mist px-3 text-sm"
            />
            <button type="submit" className="btn-river rounded px-4 py-2 text-xs font-bold">
              Find
            </button>
          </form>
        </div>

        {allPasses.length === 0 ? (
          <div className="card-stone rounded-lg p-6 text-center">
            <p className="text-sm text-ink-muted">
              No VIP passes cached on this device yet.
            </p>
            <Link
              href="/book"
              className="btn-river mt-4 inline-flex items-center rounded px-5 py-2.5 text-sm font-bold"
            >
              Book a VIP Slot Now
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {allPasses.map((pass) => (
              <article
                key={pass.id}
                className="card-stone flex flex-col justify-between gap-4 rounded-lg p-5 sm:flex-row"
              >
                <div className="flex flex-col items-center justify-center rounded border border-temple-border bg-white p-3">
                  <QRCodeSVG
                    value={pass.qr_code}
                    size={140}
                    bgColor="#FFFFFF"
                    fgColor="#23241F"
                  />
                  <span className="mt-2 font-mono text-[11px] font-bold">
                    {pass.booking_ref}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <span className="rounded bg-[#E6EFE8] px-2 py-0.5 text-xs font-bold text-forest-dark">
                      {pass.status} • OFFLINE READY
                    </span>
                    <h3 className="mt-2 font-serif text-lg font-bold text-ink-text">
                      Ghat #{pass.ghat_id}: {pass.ghat_name}
                    </h3>
                    <p className="mt-1 text-sm text-ink-muted">
                      {pass.booking_date} • {pass.start_time} – {pass.end_time}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {pass.persons} person(s) • {pass.booking_type}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => downloadOfflinePass(pass)}
                      className="btn-river inline-flex items-center gap-1.5 rounded px-3 py-2 text-xs font-bold"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download Offline Pass</span>
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `My Pushkara VIP Pass ${pass.booking_ref} at Ghat #${pass.ghat_id} (${pass.ghat_name}) on ${pass.booking_date} ${pass.start_time}.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-sandstone inline-flex items-center gap-1.5 rounded px-3 py-2 text-xs font-bold"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Family Tracking (6 Members) + Lost & Found 400-CCTV */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Family Tracking */}
        <section className="card-stone rounded-lg p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-ink-text">
              <Users className="h-5 w-5 text-river-water" aria-hidden="true" />
              <span>Family Tracking ({familyMembers.length}/6 Members)</span>
            </h2>
            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== "undefined" && navigator.clipboard) {
                  navigator.clipboard.writeText(window.location.href).catch(() => undefined);
                }
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 2500);
              }}
              className="btn-river inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{shareCopied ? "Beacon Link Copied" : "Share Live GPS"}</span>
            </button>
          </div>

          <ul className="mt-4 space-y-2.5">
            {familyMembers.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between rounded border border-temple-border bg-dawn-mist p-3 text-sm"
              >
                <div>
                  <p className="font-bold text-ink-text">{m.name}</p>
                  <p className="text-xs text-forest-dark">{m.lastLocation}</p>
                </div>
                <span className="font-mono text-xs text-ink-muted">{m.phone}</span>
              </li>
            ))}
          </ul>

          {familyMembers.length < 6 && (
            <form onSubmit={addFamilyMember} className="mt-4 flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Member name"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                className="min-h-[42px] flex-1 rounded border border-temple-border bg-dawn-mist px-3 text-sm"
              />
              <input
                type="tel"
                placeholder="Phone"
                value={newMemberPhone}
                onChange={(e) => setNewMemberPhone(e.target.value)}
                className="min-h-[42px] w-36 rounded border border-temple-border bg-dawn-mist px-3 text-sm"
              />
              <button type="submit" className="btn-sandstone rounded px-4 py-2 text-xs font-bold">
                Add Member
              </button>
            </form>
          )}
        </section>

        {/* Lost & Found AI 400-CCTV Search */}
        <section className="card-stone rounded-lg p-5">
          <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-ink-text">
            <Camera className="h-5 w-5 text-river-water" aria-hidden="true" />
            <span>Lost &amp; Found (ICCC 400-CCTV AI Match)</span>
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Upload a recent photo and description to scan Central Command&apos;s 400 ghat cameras.
          </p>

          <form onSubmit={handleLostFoundSearch} className="mt-4 space-y-3">
            <div>
              <label htmlFor="lost-photo" className="block text-xs font-semibold text-ink-text">
                Reference Photo (Optional for Demo)
              </label>
              <input
                id="lost-photo"
                type="file"
                accept="image/*"
                onChange={(e) => setLostPhotoName(e.target.files?.[0]?.name || null)}
                className="mt-1 block w-full text-xs text-ink-muted"
              />
              {lostPhotoName && (
                <span className="text-xs font-medium text-forest-dark">
                  Attached: {lostPhotoName}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="lost-name" className="block text-xs font-semibold">
                  Person Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="lost-name"
                  type="text"
                  required
                  value={lostName}
                  onChange={(e) => setLostName(e.target.value)}
                  placeholder="e.g. Venkataiah"
                  className="mt-1 min-h-[42px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="lost-age" className="block text-xs font-semibold">
                  Approx Age
                </label>
                <input
                  id="lost-age"
                  type="text"
                  value={lostAge}
                  onChange={(e) => setLostAge(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="lost-clothing" className="block text-xs font-semibold">
                Clothing / Identifying Notes
              </label>
              <input
                id="lost-clothing"
                type="text"
                value={lostClothing}
                onChange={(e) => setLostClothing(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={lostLoading}
              className="btn-river inline-flex items-center gap-2 rounded px-4 py-2.5 text-sm font-bold"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{lostLoading ? "Scanning 400 CCTV Feeds..." : "Search ICCC CCTV Network"}</span>
            </button>
          </form>

          {lostResult && (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 rounded border border-forest-green bg-[#E6EFE8] p-3.5 text-sm text-forest-dark"
            >
              <p className="font-bold">
                CCTV MATCH FOUND ({lostResult.confidence_pct}% confidence)
              </p>
              <p className="mt-1">
                <strong>Last Seen:</strong> Ghat #{lostResult.last_seen_ghat_id} (
                {lostResult.last_seen_ghat_name})
              </p>
              <p className="text-xs">
                Camera: {lostResult.matched_camera_id} •{" "}
                {new Date(lostResult.last_seen_at).toLocaleTimeString()}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
