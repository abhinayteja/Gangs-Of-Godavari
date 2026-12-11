/**
 * Phase 8 Automated Verification Suite
 * Tests ICCC data integrity, 373 ghats, 33 slots, atomic booking race protection,
 * Aadhaar anti-fraud, HMAC-SHA256 QR verification, routing, SOS, and Admin overrides.
 */

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function run() {
  console.log(`Running Pushkara VIP Portal verification against ${BASE}...`);

  // 1. Situation summary
  const sumRes = await fetch(`${BASE}/api/situation/summary`);
  assert(sumRes.ok, "GET /api/situation/summary failed");
  const summary = await sumRes.json();
  assert(summary.total_ghats === 373, `Expected 373 ghats, got ${summary.total_ghats}`);
  assert(summary.featured_rebalance?.crowded_ghat_id === 12, "Expected Ghat 12 featured rebalance");
  assert(summary.featured_rebalance?.suggested_ghat_id === 13, "Expected Ghat 13 suggestion");
  console.log("✓ Situation Summary: 373 ghats, Ghat 12 RED -> Ghat 13 GREEN rebalance verified");

  // 2. Live ghats
  const ghatsRes = await fetch(`${BASE}/api/ghats/live`);
  assert(ghatsRes.ok, "GET /api/ghats/live failed");
  const ghatsData = await ghatsRes.json();
  assert(ghatsData.ghats.length === 373, "Expected 373 live ghats");
  assert(ghatsData.ghats[0].status === "GREEN", "Expected GREEN-first sort");
  console.log("✓ Live Ghats: 373 ghats returned & sorted GREEN first");

  // 3. 33 slots check
  const date = "2026-12-15";
  const slotsRes = await fetch(`${BASE}/api/slots?ghat_id=13&date=${date}`);
  assert(slotsRes.ok, "GET /api/slots failed");
  const slotsData = await slotsRes.json();
  assert(slotsData.slots.length === 33, `Expected 33 daily slots, got ${slotsData.slots.length}`);
  assert(slotsData.slots[0].start_time === "03:30", "First slot must start at 03:30");
  assert(slotsData.slots[32].end_time === "20:00", "Last slot must end at 20:00");
  console.log("✓ Slots API: 33 daily slots (03:30 – 20:00) verified");

  // 4. Atomic booking + Aadhaar uniqueness + HMAC QR verification
  const bookRes = await fetch(`${BASE}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_phone: "9876543210",
      ghat_id: 13,
      booking_date: date,
      start_time: "04:30",
      booking_type: "SINGLE",
      aadhaar_number: "412356789012",
    }),
  });
  assert(bookRes.status === 201, `Booking failed with ${bookRes.status}`);
  const { booking } = await bookRes.json();
  assert(booking.qr_code && booking.qr_code.includes("."), "Expected HMAC-signed QR token");
  assert(!booking.aadhaar_hash.includes("412356789012"), "Raw Aadhaar must never appear in hash");

  // Duplicate Aadhaar same day must fail
  const dupRes = await fetch(`${BASE}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_phone: "9876543211",
      ghat_id: 13,
      booking_date: date,
      start_time: "05:00",
      booking_type: "SINGLE",
      aadhaar_number: "412356789012",
    }),
  });
  assert(dupRes.status === 409, `Duplicate Aadhaar expected 409, got ${dupRes.status}`);
  console.log("✓ Booking & Anti-Fraud: Atomic booking + Aadhaar 1/day lock verified");

  // 5. QR Verification + Tamper Test
  const verifyOk = await fetch(`${BASE}/api/bookings/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ qr_code: booking.qr_code }),
  });
  assert(verifyOk.ok, "Valid QR verification failed");
  const verifyTampered = await fetch(`${BASE}/api/bookings/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ qr_code: booking.qr_code + "tamper" }),
  });
  assert(verifyTampered.status === 422, "Tampered QR must be rejected with 422");
  console.log("✓ QR Security: HMAC-SHA256 verification & tamper rejection verified");

  // 6. Race-condition test: 100 parallel requests on a 100-capacity slot at Ghat 25
  await fetch(`${BASE}/api/admin/ghat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin: "1947", ghat_id: 25, vip_capacity: 100 }),
  });
  const g25Slots = await (await fetch(`${BASE}/api/slots?ghat_id=25&date=${date}`)).json();
  const targetSlot = g25Slots.slots.find((s) => s.start_time === "19:30");
  const expectedSuccesses = targetSlot.available;

  const racePromises = Array.from({ length: expectedSuccesses + 25 }, (_, i) =>
    fetch(`${BASE}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_phone: `99000${String(10000 + Math.floor(i / 5))}`,
        ghat_id: 25,
        booking_date: date,
        start_time: "19:30",
        booking_type: "SINGLE",
        aadhaar_number: `50000000${String(1000 + i)}`,
      }),
    })
  );
  const raceResults = await Promise.all(racePromises);
  const succeeded = raceResults.filter((r) => r.status === 201).length;
  const rejectedFull = raceResults.filter((r) => r.status === 409).length;
  assert(
    succeeded === expectedSuccesses,
    `Race condition overbooking check failed: expected ${expectedSuccesses}, got ${succeeded}`
  );
  assert(rejectedFull === 25, `Expected 25 SLOT_FULL rejections, got ${rejectedFull}`);
  console.log(`✓ Concurrency Race Test: ${succeeded}/${expectedSuccesses} succeeded, ${rejectedFull} rejected cleanly`);

  // 7. Parking, Traffic, Routes, SOS, Lost & Found
  const parkData = await (await fetch(`${BASE}/api/parking/live`)).json();
  assert(parkData.parking_lots.length === 5, "Expected 5 parking lots");
  assert(parkData.ebuses_total === 200, "Expected 200 e-buses");

  const trafData = await (await fetch(`${BASE}/api/traffic/live?plate=AP39GH1234`)).json();
  assert(trafData.vehicle_status?.tow_warning === true, "Expected tow warning for AP39GH1234");

  const routeData = await (
    await fetch(`${BASE}/api/routes/personalized`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from_parking_id: 1, to_ghat_id: 12, need: "wheelchair" }),
    })
  ).json();
  assert(routeData.routes.length === 3, "Expected 3 personalized routes");
  assert(routeData.alternateGhat?.id === 13, "Expected wheelchair route from RED Ghat 12 to divert to Ghat 13");

  const sosRes = await fetch(`${BASE}/api/sos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_phone: "9876543210", lat: 17.0021, lng: 81.7712 }),
  });
  assert(sosRes.status === 201, "SOS dispatch failed");

  const lfRes = await fetch(`${BASE}/api/lost-found`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ person_name: "Venkataiah", age_approx: "68", clothing_note: "White dhoti" }),
  });
  assert(lfRes.ok, "Lost & found CCTV query failed");

  console.log("✓ Traffic, Parking, Personalized Routing, SOS & Lost-Found verified");
  console.log("\nALL PHASE 8 CHECKS PASSED!");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
