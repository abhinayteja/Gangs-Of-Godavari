import crypto from "crypto";
import type { BookingType } from "@/lib/iccc/types";

const getSecret = () =>
  process.env.QR_HMAC_SECRET || "pushkara-godavari-iccc-2026-hmac-secret-dev";

/**
 * Masks and hashes Aadhaar using SHA-256 + server salt.
 * Raw Aadhaar is never persisted anywhere (Phase 2 & 7 privacy rule).
 */
export function hashAadhaar(aadhaarNumber: string): string {
  const digits = aadhaarNumber.replace(/\D/g, "");
  if (digits.length !== 12) {
    throw new Error("Aadhaar must be exactly 12 digits");
  }
  return crypto
    .createHmac("sha256", getSecret())
    .update(`aadhaar:${digits}`)
    .digest("hex");
}

export interface QRPassPayload {
  v: 1;
  ref: string;
  ghat_id: number;
  ghat_name: string;
  date: string;
  start_time: string;
  end_time: string;
  type: BookingType;
  persons: number;
  expires_at: string;
  issued_at: string;
}

/**
 * Generates an offline-capable, HMAC-SHA256 signed QR token.
 * Format: <base64url-payload>.<hex-signature>
 */
export function signQRPayload(payload: QRPassPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("hex");
  return `${encoded}.${sig}`;
}

export interface QRVerificationResult {
  valid: boolean;
  reason?: string;
  expired?: boolean;
  payload?: QRPassPayload;
}

export function verifyQRToken(token: string, now = new Date()): QRVerificationResult {
  try {
    const parts = token.trim().split(".");
    if (parts.length !== 2) {
      return { valid: false, reason: "Malformed QR token format" };
    }
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", getSecret())
      .update(encoded)
      .digest("hex");

    const bufA = Buffer.from(providedSig, "utf8");
    const bufB = Buffer.from(expectedSig, "utf8");
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return { valid: false, reason: "Invalid HMAC signature (tampered or counterfeit pass)" };
    }

    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as QRPassPayload;

    const expiresAt = new Date(payload.expires_at);
    if (Number.isNaN(expiresAt.getTime()) || now.getTime() > expiresAt.getTime()) {
      return {
        valid: false,
        expired: true,
        reason: `Pass expired at ${payload.expires_at}`,
        payload,
      };
    }

    return { valid: true, expired: false, payload };
  } catch {
    return { valid: false, reason: "Unable to decode QR payload" };
  }
}

/**
 * Computes exact slot expiry: booking date + slot end_time + 1 hour (IST +05:30).
 */
export function computeSlotExpiryISO(date: string, endTime: string): string {
  const base = new Date(`${date}T${endTime}:00+05:30`);
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  }
  return new Date(base.getTime() + 60 * 60 * 1000).toISOString();
}
