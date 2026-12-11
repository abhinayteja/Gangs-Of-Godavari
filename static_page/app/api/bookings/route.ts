import { NextRequest, NextResponse } from "next/server";
import {
  BookingError,
  createBookingAtomic,
  getBookingsByPhone,
} from "@/lib/iccc/store";
import type { BookingType } from "@/lib/iccc/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const phone = searchParams.get("phone") || undefined;
  const bookings = getBookingsByPhone(phone);
  return NextResponse.json({ bookings });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      user_phone?: string;
      ghat_id?: number;
      booking_date?: string;
      start_time?: string;
      booking_type?: BookingType;
      aadhaar_number?: string;
      bypass_aadhaar_uniqueness?: boolean;
    };

    if (
      !body.user_phone ||
      !body.ghat_id ||
      !body.booking_date ||
      !body.start_time ||
      !body.booking_type ||
      !body.aadhaar_number
    ) {
      return NextResponse.json(
        {
          error: "Missing required booking fields",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const booking = createBookingAtomic({
      user_phone: body.user_phone,
      ghat_id: Number(body.ghat_id),
      booking_date: body.booking_date,
      start_time: body.start_time,
      booking_type: body.booking_type,
      aadhaar_number: body.aadhaar_number,
      bypass_aadhaar_uniqueness: Boolean(body.bypass_aadhaar_uniqueness),
    });

    return NextResponse.json({ ok: true, booking }, { status: 201 });
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          suggestedGhat: err.suggestedGhat,
        },
        { status: err.statusCode }
      );
    }
    const message = err instanceof Error ? err.message : "Booking failed";
    return NextResponse.json(
      { error: message, code: "BOOKING_ERROR" },
      { status: 400 }
    );
  }
}
