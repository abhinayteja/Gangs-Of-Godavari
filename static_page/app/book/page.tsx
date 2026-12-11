"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  MessageCircle,
  Navigation,
  ShieldCheck,
} from "lucide-react";
import { usePortal } from "@/components/PortalProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { BOOKING_TYPE_CONFIG } from "@/lib/iccc/constants";
import type { BookingRecord, BookingType, TimeSlot } from "@/lib/iccc/types";

const STEP_LABELS = [
  "1. Date & Type",
  "2. Select Ghat",
  "3. Time Slot",
  "4. Pilgrim ID",
  "5. UPI Payment",
  "6. Offline QR",
];

function BookingWizardInner() {
  const searchParams = useSearchParams();
  const initialGhat = Number(searchParams.get("ghat") || "0");

  const { ghats, saveBookingOffline, refreshLiveData } = usePortal();
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);

  const todayISO = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [step, setStep] = useState(1);
  const [bookingDate, setBookingDate] = useState(todayISO);
  const [bookingType, setBookingType] = useState<BookingType>("SINGLE");
  const [selectedGhatId, setSelectedGhatId] = useState<number>(
    initialGhat >= 1 && initialGhat <= 373 ? initialGhat : 13
  );
  const [ghatSearch, setGhatSearch] = useState("");
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlotTime, setSelectedSlotTime] = useState<string>("04:30");

  const [phone, setPhone] = useState("9876543210");
  const [aadhaar, setAadhaar] = useState("412356789012");
  const [upiId, setUpiId] = useState("pilgrim@upi");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestedFallbackGhat, setSuggestedFallbackGhat] = useState<{
    id: number;
    name: string;
    occupancy_pct: number;
  } | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(
    null
  );

  useEffect(() => {
    if (initialGhat >= 1 && initialGhat <= 373) {
      setSelectedGhatId(initialGhat);
    }
  }, [initialGhat]);

  // Sort ghats GREEN first using live ICCC data
  const sortedGhats = useMemo(() => {
    const rank = { GREEN: 0, YELLOW: 1, ORANGE: 2, RED: 3 } as const;
    const q = ghatSearch.trim().toLowerCase();
    return [...ghats]
      .filter((g) => {
        if (!q) return true;
        return (
          g.name.toLowerCase().includes(q) ||
          g.sector.toLowerCase().includes(q) ||
          String(g.id) === q
        );
      })
      .sort(
        (a, b) =>
          rank[a.status] - rank[b.status] || a.occupancy_pct - b.occupancy_pct
      )
      .slice(0, 30);
  }, [ghats, ghatSearch]);

  const selectedGhat = useMemo(
    () => ghats.find((g) => g.id === selectedGhatId) ?? ghats[12],
    [ghats, selectedGhatId]
  );

  // Fetch live 33 slots whenever entering step 3 or changing ghat/date
  useEffect(() => {
    let active = true;
    const loadSlots = async () => {
      setLoadingSlots(true);
      try {
        const res = await fetch(
          `/api/slots?ghat_id=${selectedGhatId}&date=${bookingDate}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { slots: TimeSlot[] };
        if (active) {
          setSlots(data.slots);
          if (
            data.slots.length > 0 &&
            !data.slots.some((s) => s.start_time === selectedSlotTime && s.available > 0)
          ) {
            const firstOpen = data.slots.find((s) => s.available > 0);
            if (firstOpen) setSelectedSlotTime(firstOpen.start_time);
          }
        }
      } finally {
        if (active) setLoadingSlots(false);
      }
    };
    loadSlots();
    return () => {
      active = false;
    };
  }, [selectedGhatId, bookingDate, selectedSlotTime]);

  const moveStep = (nextStep: number) => {
    setErrorMsg(null);
    setSuggestedFallbackGhat(null);
    setStep(nextStep);
    setTimeout(() => stepHeadingRef.current?.focus(), 40);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuggestedFallbackGhat(null);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_phone: phone,
          ghat_id: selectedGhatId,
          booking_date: bookingDate,
          start_time: selectedSlotTime,
          booking_type: bookingType,
          aadhaar_number: aadhaar,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        booking?: BookingRecord;
        error?: string;
        suggestedGhat?: { id: number; name: string; occupancy_pct: number };
      };

      if (!res.ok || !data.booking) {
        setErrorMsg(data.error || "Unable to complete VIP booking.");
        if (data.suggestedGhat) {
          setSuggestedFallbackGhat(data.suggestedGhat);
        }
        return;
      }

      setConfirmedBooking(data.booking);
      saveBookingOffline(data.booking);
      await refreshLiveData();
      moveStep(6);
    } catch {
      setErrorMsg("Network error while contacting booking server.");
    } finally {
      setSubmitting(false);
    }
  };

  const passInfo = BOOKING_TYPE_CONFIG[bookingType];
  const selectedSlotObj = slots.find((s) => s.start_time === selectedSlotTime);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-ink-text">
          VIP Darshan Slot Booking
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          6-Step Central Command Load-Balanced Reservation • 33 Daily Slots (3:30 AM – 8:00 PM)
        </p>
      </div>

      {/* Multi-step Accessible Progress Tracker */}
      <nav aria-label="Booking progress">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {STEP_LABELS.map((label, idx) => {
            const num = idx + 1;
            const isActive = step === num;
            const isDone = step > num;
            return (
              <li
                key={label}
                aria-current={isActive ? "step" : undefined}
                className={`rounded border px-3 py-2 text-xs font-bold ${
                  isActive
                    ? "border-river-water bg-river-water text-white"
                    : isDone
                    ? "border-forest-green bg-[#E6EFE8] text-forest-dark"
                    : "border-temple-border bg-temple-stone text-ink-muted"
                }`}
              >
                {label}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Error Summary */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border-2 border-earth-red bg-[#F2E3E3] p-4 text-sm text-[#642424]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">{errorMsg}</p>
              {suggestedFallbackGhat && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGhatId(suggestedFallbackGhat.id);
                    moveStep(3);
                  }}
                  className="mt-2 rounded bg-forest-green px-3 py-1.5 text-xs font-bold text-white"
                >
                  Switch to Ghat {suggestedFallbackGhat.id} ({suggestedFallbackGhat.name} •{" "}
                  {suggestedFallbackGhat.occupancy_pct}% GREEN)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 1: Date & Pass Type */}
      {step === 1 && (
        <section className="card-stone rounded-lg p-6">
          <h2
            ref={stepHeadingRef}
            tabIndex={-1}
            className="font-serif text-xl font-bold text-ink-text"
          >
            Step 1: Choose Bathing Date &amp; Pass Category
          </h2>

          <div className="mt-4 max-w-xs">
            <label htmlFor="booking-date" className="block text-sm font-semibold text-ink-text">
              Pushkara Bathing Date
            </label>
            <input
              id="booking-date"
              type="date"
              value={bookingDate}
              min={todayISO}
              onChange={(e) => setBookingDate(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-ink-text"
            />
          </div>

          <fieldset className="mt-6">
            <legend className="text-sm font-semibold text-ink-text">
              Select VIP Pass Category
            </legend>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(Object.keys(BOOKING_TYPE_CONFIG) as BookingType[]).map((typeKey) => {
                const cfg = BOOKING_TYPE_CONFIG[typeKey];
                const checked = bookingType === typeKey;
                return (
                  <label
                    key={typeKey}
                    htmlFor={`type-${typeKey}`}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                      checked
                        ? "border-river-water bg-dawn-mist ring-2 ring-river-water"
                        : "border-temple-border bg-dawn-mist/70 hover:bg-dawn-mist"
                    }`}
                  >
                    <input
                      id={`type-${typeKey}`}
                      type="radio"
                      name="bookingType"
                      value={typeKey}
                      checked={checked}
                      onChange={() => setBookingType(typeKey)}
                      className="mt-1 h-5 w-5 accent-river-water"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink-text">{cfg.title}</span>
                        <span className="rounded bg-temple-stone px-2 py-0.5 font-mono text-xs font-bold text-river-water">
                          {cfg.priceInr === 0 ? "FREE" : `₹${cfg.priceInr}`}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">{cfg.subtitle}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => moveStep(2)}
              className="btn-river rounded px-6 py-3 text-sm font-bold"
            >
              Next: Select Live Ghat
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Ghat Selector (Sorted GREEN First) */}
      {step === 2 && (
        <section className="card-stone rounded-lg p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2
                ref={stepHeadingRef}
                tabIndex={-1}
                className="font-serif text-xl font-bold text-ink-text"
              >
                Step 2: Select Ghat (Sorted GREEN First from ICCC)
              </h2>
              <p className="text-xs text-ink-muted">
                Least crowded ghats appear at the top to balance riverfront safety
              </p>
            </div>
            <div className="w-full sm:w-64">
              <label htmlFor="step2-search" className="visually-hidden">
                Filter ghats
              </label>
              <input
                id="step2-search"
                type="search"
                value={ghatSearch}
                onChange={(e) => setGhatSearch(e.target.value)}
                placeholder="Search ghat # or name..."
                className="min-h-[44px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-sm"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {sortedGhats.map((g) => {
              const selected = g.id === selectedGhatId;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGhatId(g.id)}
                  className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors ${
                    selected
                      ? "border-river-water bg-dawn-mist ring-2 ring-river-water"
                      : "border-temple-border bg-dawn-mist/70 hover:bg-dawn-mist"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-ink-muted">
                        Ghat #{g.id} • {g.sector}
                      </span>
                      <p className="font-bold text-ink-text">{g.name}</p>
                    </div>
                    <StatusBadge status={g.status} pct={g.occupancy_pct} closed={g.is_closed} />
                  </div>
                  <p className="mt-2 text-xs text-ink-muted">
                    Wait: <strong>{g.wait_time_min} min</strong> • Water {g.water_level}m
                    {g.wheelchair_accessible ? " • Ramp OK" : ""}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex justify-between gap-3">
            <button
              type="button"
              onClick={() => moveStep(1)}
              className="rounded border border-temple-border bg-dawn-mist px-5 py-3 text-sm font-semibold"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => moveStep(3)}
              className="btn-river rounded px-6 py-3 text-sm font-bold"
            >
              Next: Choose 30-Min Slot (Ghat {selectedGhatId})
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: 33 Time Slots Grid */}
      {step === 3 && (
        <section className="card-stone rounded-lg p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                ref={stepHeadingRef}
                tabIndex={-1}
                className="font-serif text-xl font-bold text-ink-text"
              >
                Step 3: Select 30-Minute Bathing Slot
              </h2>
              <p className="text-xs text-ink-muted">
                Ghat #{selectedGhatId} ({selectedGhat?.name}) • {bookingDate} • 33 daily slots
              </p>
            </div>
            {selectedGhat && (
              <StatusBadge
                status={selectedGhat.status}
                pct={selectedGhat.occupancy_pct}
                closed={selectedGhat.is_closed}
              />
            )}
          </div>

          {loadingSlots ? (
            <p className="mt-6 text-sm text-ink-muted">Loading live slot availability...</p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {slots.map((slot) => {
                const isSelected = slot.start_time === selectedSlotTime;
                const isFull = slot.available < passInfo.persons || slot.is_closed;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={isFull}
                    onClick={() => setSelectedSlotTime(slot.start_time)}
                    className={`rounded border p-2.5 text-left text-xs transition-colors ${
                      isFull
                        ? "cursor-not-allowed border-temple-border bg-temple-stone/50 opacity-50"
                        : isSelected
                        ? "border-river-water bg-river-water text-white"
                        : "border-temple-border bg-dawn-mist text-ink-text hover:bg-sandstone-ghat/30"
                    }`}
                  >
                    <div className="flex items-center gap-1 font-bold">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{slot.start_time}</span>
                    </div>
                    <div className="mt-1 text-[11px] opacity-90">{slot.label}</div>
                    <div className="mt-1 font-mono text-[11px] font-semibold">
                      {isFull ? "FULL" : `${slot.available} left`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-6 flex justify-between gap-3">
            <button
              type="button"
              onClick={() => moveStep(2)}
              className="rounded border border-temple-border bg-dawn-mist px-5 py-3 text-sm font-semibold"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => moveStep(4)}
              className="btn-river rounded px-6 py-3 text-sm font-bold"
            >
              Next: Pilgrim Identity
            </button>
          </div>
        </section>
      )}

      {/* STEP 4: Aadhaar Hash + Phone */}
      {step === 4 && (
        <section className="card-stone rounded-lg p-6">
          <h2
            ref={stepHeadingRef}
            tabIndex={-1}
            className="font-serif text-xl font-bold text-ink-text"
          >
            Step 4: Pilgrim Mobile &amp; Aadhaar Verification
          </h2>

          <div className="mt-3 flex items-start gap-2 rounded border border-forest-green bg-[#E6EFE8] p-3 text-xs text-forest-dark">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Privacy Guarantee:</strong> Your 12-digit Aadhaar is salted and hashed with
              SHA-256 on the server. Raw Aadhaar numbers are never stored in the database. Limit: 1
              VIP booking per Aadhaar per day.
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              moveStep(5);
            }}
            className="mt-5 max-w-md space-y-4"
          >
            <div>
              <label htmlFor="pilgrim-phone" className="block text-sm font-semibold text-ink-text">
                Mobile Number (for SMS &amp; WhatsApp Pass) <span aria-hidden="true">*</span>
              </label>
              <span id="phone-help" className="text-xs text-ink-muted">
                10-digit Indian mobile number
              </span>
              <input
                id="pilgrim-phone"
                name="user_phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                aria-describedby="phone-help"
                pattern="[0-9]{10,13}"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-ink-text"
              />
            </div>

            <div>
              <label htmlFor="pilgrim-aadhaar" className="block text-sm font-semibold text-ink-text">
                Aadhaar Number (12 digits) <span aria-hidden="true">*</span>
              </label>
              <span id="aadhaar-help" className="text-xs text-ink-muted">
                Used only for 1-booking-per-day anti-fraud SHA-256 hash
              </span>
              <input
                id="pilgrim-aadhaar"
                name="aadhaar_number"
                type="text"
                inputMode="numeric"
                aria-describedby="aadhaar-help"
                pattern="[0-9]{12}"
                maxLength={12}
                required
                value={aadhaar}
                onChange={(e) => setAadhaar(e.target.value.replace(/\D/g, "").slice(0, 12))}
                className="mt-1 min-h-[48px] w-full rounded border border-temple-border bg-dawn-mist px-3 font-mono text-ink-text"
              />
            </div>

            <div className="flex justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => moveStep(3)}
                className="rounded border border-temple-border bg-dawn-mist px-5 py-3 text-sm font-semibold"
              >
                Previous
              </button>
              <button type="submit" className="btn-river rounded px-6 py-3 text-sm font-bold">
                Next: Review &amp; UPI Payment
              </button>
            </div>
          </form>
        </section>
      )}

      {/* STEP 5: UPI Payment Mock & Atomic Lock */}
      {step === 5 && (
        <section className="card-stone rounded-lg p-6">
          <h2
            ref={stepHeadingRef}
            tabIndex={-1}
            className="font-serif text-xl font-bold text-ink-text"
          >
            Step 5: Confirm Summary &amp; UPI Payment
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded border border-temple-border bg-dawn-mist p-4 text-sm">
              <h3 className="font-bold text-ink-text">Reservation Summary</h3>
              <dl className="mt-3 space-y-2">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Ghat</dt>
                  <dd className="font-bold">
                    Ghat #{selectedGhatId} — {selectedGhat?.name}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Date &amp; Slot</dt>
                  <dd className="font-bold">
                    {bookingDate} • {selectedSlotObj?.label || selectedSlotTime}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Pass Category</dt>
                  <dd className="font-bold">
                    {passInfo.title} ({passInfo.persons} person{passInfo.persons > 1 ? "s" : ""})
                  </dd>
                </div>
                <div className="flex justify-between border-t border-temple-border pt-2 text-base">
                  <dt className="font-bold">Total Payable</dt>
                  <dd className="font-mono font-bold text-river-water">
                    {passInfo.priceInr === 0 ? "₹0 (FREE)" : `₹${passInfo.priceInr}`}
                  </dd>
                </div>
              </dl>
            </div>

            <form onSubmit={handleConfirmBooking} className="space-y-4">
              {passInfo.priceInr > 0 && (
                <div>
                  <label htmlFor="upi-vpa" className="block text-sm font-semibold text-ink-text">
                    UPI ID (GPay / PhonePe / BHIM)
                  </label>
                  <input
                    id="upi-vpa"
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded border border-temple-border bg-dawn-mist px-3 text-ink-text"
                  />
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3">
                <button
                  type="button"
                  onClick={() => moveStep(4)}
                  className="rounded border border-temple-border bg-dawn-mist px-5 py-3 text-sm font-semibold"
                >
                  Previous
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-river inline-flex items-center gap-2 rounded px-6 py-3 text-sm font-bold disabled:opacity-60"
                >
                  <IndianRupee className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? "Locking Slot & Generating QR..."
                      : passInfo.priceInr === 0
                      ? "Confirm FREE Wheelchair Pass"
                      : `Pay ₹${passInfo.priceInr} & Generate QR`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {/* STEP 6: HMAC-Signed Offline QR Pass */}
      {step === 6 && confirmedBooking && (
        <section className="card-stone rounded-lg p-6">
          <div className="flex items-center gap-2 text-forest-dark">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            <h2
              ref={stepHeadingRef}
              tabIndex={-1}
              className="font-serif text-2xl font-bold"
            >
              VIP Pass Confirmed &amp; Cached Offline
            </h2>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="flex flex-col items-center justify-center rounded-lg border border-temple-border bg-white p-6 md:col-span-5">
              <QRCodeSVG
                value={confirmedBooking.qr_code}
                size={210}
                bgColor="#FFFFFF"
                fgColor="#23241F"
                level="M"
              />
              <p className="mt-3 font-mono text-xs font-bold text-ink-text">
                REF: {confirmedBooking.booking_ref}
              </p>
              <span className="mt-1 inline-flex items-center gap-1 text-xs text-forest-dark">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                HMAC-SHA256 Signed • Valid without internet
              </span>
            </div>

            <div className="flex flex-col justify-between space-y-4 md:col-span-7">
              <dl className="space-y-2 rounded border border-temple-border bg-dawn-mist p-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Ghat</dt>
                  <dd className="font-bold">
                    Ghat #{confirmedBooking.ghat_id} — {confirmedBooking.ghat_name}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Date &amp; Slot</dt>
                  <dd className="font-bold">
                    {confirmedBooking.booking_date} ({confirmedBooking.start_time} –{" "}
                    {confirmedBooking.end_time})
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Gate Expiry</dt>
                  <dd className="font-mono text-xs">
                    Slot end + 1 hr ({new Date(confirmedBooking.expires_at).toLocaleTimeString()})
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Pilgrims</dt>
                  <dd className="font-bold">
                    {confirmedBooking.persons} ({BOOKING_TYPE_CONFIG[confirmedBooking.booking_type].title})
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-3">
                <Link
                  href={`/route?ghat=${confirmedBooking.ghat_id}`}
                  className="btn-river inline-flex items-center gap-2 rounded px-4 py-2.5 text-sm font-bold"
                >
                  <Navigation className="h-4 w-4" aria-hidden="true" />
                  <span>Open Safe Route to Ghat {confirmedBooking.ghat_id}</span>
                </Link>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Pushkara VIP Pass Confirmed! Ref: ${confirmedBooking.booking_ref}, Ghat #${confirmedBooking.ghat_id} (${confirmedBooking.ghat_name}), ${confirmedBooking.booking_date} ${confirmedBooking.start_time}-${confirmedBooking.end_time}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-sandstone inline-flex items-center gap-2 rounded px-4 py-2.5 text-sm font-bold"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Share on WhatsApp</span>
                </a>

                <Link
                  href="/my-bookings"
                  className="inline-flex min-h-[44px] items-center rounded border border-temple-border bg-dawn-mist px-4 py-2 text-sm font-semibold"
                >
                  View in My Passes
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default function BookPage() {
  return (
    <Suspense
      fallback={
        <div className="card-stone rounded-lg p-6 text-sm text-ink-muted">
          Loading VIP booking portal...
        </div>
      }
    >
      <BookingWizardInner />
    </Suspense>
  );
}
