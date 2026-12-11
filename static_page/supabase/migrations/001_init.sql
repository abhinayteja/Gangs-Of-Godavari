-- Pushkara Darshan VIP Booking Portal — Phase 2 Database Schema
-- Central Command (ICCC Rajahmundry) Single Source of Truth + Supabase Realtime

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Live Ghats (373 ghats across 9,918m Godavari stretch)
CREATE TABLE IF NOT EXISTS ghats (
  id INT PRIMARY KEY,
  name TEXT NOT NULL,
  sector TEXT NOT NULL DEFAULT 'Rajahmundry Central',
  stretch_meter INT NOT NULL DEFAULT 0,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  total_capacity INT NOT NULL DEFAULT 5000,
  current_count INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'GREEN' CHECK (status IN ('GREEN', 'YELLOW', 'ORANGE', 'RED')),
  water_level DOUBLE PRECISION NOT NULL DEFAULT 1.2,
  wait_time_min INT NOT NULL DEFAULT 5,
  toilet_distance_m INT NOT NULL DEFAULT 45,
  toilet_queue_min INT NOT NULL DEFAULT 2,
  medical_distance_m INT NOT NULL DEFAULT 100,
  wheelchair_accessible BOOLEAN NOT NULL DEFAULT TRUE,
  shade_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. VIP Time Slots (33 slots/day, 30 min each, 03:30 to 20:00, 500 capacity)
CREATE TABLE IF NOT EXISTS slots (
  id SERIAL PRIMARY KEY,
  ghat_id INT NOT NULL REFERENCES ghats(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  vip_capacity INT NOT NULL DEFAULT 500,
  vip_booked INT NOT NULL DEFAULT 0,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (ghat_id, date, start_time)
);

-- 3. VIP Bookings (Anti-fraud: 1 booking per Aadhaar hash per day)
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_ref TEXT UNIQUE NOT NULL,
  user_phone TEXT NOT NULL,
  ghat_id INT NOT NULL REFERENCES ghats(id),
  slot_id INT NOT NULL REFERENCES slots(id),
  booking_date DATE NOT NULL,
  booking_type TEXT NOT NULL CHECK (booking_type IN ('SINGLE', 'FAMILY_4', 'ELDERLY_WHEELCHAIR', 'NRI')),
  persons INT NOT NULL DEFAULT 1,
  amount_inr INT NOT NULL DEFAULT 500,
  qr_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'EXPIRED')),
  aadhaar_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_booking_per_aadhaar_day
  ON bookings (aadhaar_hash, booking_date)
  WHERE status <> 'CANCELLED';

CREATE INDEX IF NOT EXISTS idx_bookings_phone_day
  ON bookings (user_phone, booking_date);

-- 4. Parking Lots (5 major lots around Rajahmundry & Kovvuru)
CREATE TABLE IF NOT EXISTS parking_lots (
  id INT PRIMARY KEY,
  name TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  total_capacity INT NOT NULL,
  occupied INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'GREEN' CHECK (status IN ('GREEN', 'YELLOW', 'ORANGE', 'RED')),
  shuttle_eta_min INT NOT NULL DEFAULT 4,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Traffic Updates (Live from Traffic Police API / ICCC)
CREATE TABLE IF NOT EXISTS traffic_updates (
  id SERIAL PRIMARY KEY,
  road_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'SLOW', 'CLOSED')),
  message TEXT NOT NULL,
  divert_to TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. SOS & Lost-and-Found logs (Phase 4 & 5)
CREATE TABLE IF NOT EXISTS sos_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_phone TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  nearest_ghat_id INT,
  status TEXT NOT NULL DEFAULT 'DISPATCHED',
  assigned_unit TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Atomic VIP Slot Booking RPC with SELECT FOR UPDATE row lock (Phase 3 & 8 race-condition safe)
CREATE OR REPLACE FUNCTION book_vip_slot(
  p_booking_ref TEXT,
  p_user_phone TEXT,
  p_ghat_id INT,
  p_booking_date DATE,
  p_start_time TIME,
  p_end_time TIME,
  p_booking_type TEXT,
  p_persons INT,
  p_amount_inr INT,
  p_qr_code TEXT,
  p_aadhaar_hash TEXT
)
RETURNS TABLE (
  booking_id UUID,
  slot_id INT,
  remaining_capacity INT
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_slot_id INT;
  v_capacity INT;
  v_booked INT;
  v_closed BOOLEAN;
  v_phone_count INT;
  v_booking_id UUID;
BEGIN
  -- Ensure slot exists for ghat/date/time
  INSERT INTO slots (ghat_id, date, start_time, end_time)
  VALUES (p_ghat_id, p_booking_date, p_start_time, p_end_time)
  ON CONFLICT (ghat_id, date, start_time) DO NOTHING;

  -- Lock the slot row to prevent overbooking under concurrent load
  SELECT s.id, s.vip_capacity, s.vip_booked, s.is_closed
    INTO v_slot_id, v_capacity, v_booked, v_closed
  FROM slots s
  WHERE s.ghat_id = p_ghat_id
    AND s.date = p_booking_date
    AND s.start_time = p_start_time
  FOR UPDATE;

  IF v_closed THEN
    RAISE EXCEPTION 'SLOT_CLOSED';
  END IF;

  IF (v_booked + p_persons) > v_capacity THEN
    RAISE EXCEPTION 'SLOT_FULL';
  END IF;

  -- Rate limit: max 10 bookings per phone per day
  SELECT COUNT(*) INTO v_phone_count
  FROM bookings
  WHERE user_phone = p_user_phone AND booking_date = p_booking_date AND status <> 'CANCELLED';

  IF v_phone_count >= 10 THEN
    RAISE EXCEPTION 'PHONE_RATE_LIMIT';
  END IF;

  -- Insert booking (unique index enforces 1 booking per Aadhaar hash per day)
  INSERT INTO bookings (
    booking_ref, user_phone, ghat_id, slot_id, booking_date,
    booking_type, persons, amount_inr, qr_code, aadhaar_hash
  )
  VALUES (
    p_booking_ref, p_user_phone, p_ghat_id, v_slot_id, p_booking_date,
    p_booking_type, p_persons, p_amount_inr, p_qr_code, p_aadhaar_hash
  )
  RETURNING id INTO v_booking_id;

  UPDATE slots
  SET vip_booked = vip_booked + p_persons
  WHERE id = v_slot_id;

  RETURN QUERY SELECT v_booking_id, v_slot_id, (v_capacity - (v_booked + p_persons));
END;
$$;

-- Enable Supabase Realtime for all live tables (Phase 2 & 6)
ALTER PUBLICATION supabase_realtime ADD TABLE ghats;
ALTER PUBLICATION supabase_realtime ADD TABLE slots;
ALTER PUBLICATION supabase_realtime ADD TABLE parking_lots;
ALTER PUBLICATION supabase_realtime ADD TABLE traffic_updates;
ALTER PUBLICATION supabase_realtime ADD TABLE bookings;
