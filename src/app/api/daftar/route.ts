import { NextResponse } from "next/server";
import {
  extractClientIp,
  hashIpAddress,
  validatePublicRegistration,
} from "@/features/admissions/rules";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const salt = process.env.REGISTRATION_IP_SALT;
  if (!salt || !salt.trim()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Konfigurasi keamanan pendaftaran belum lengkap di server. Hubungi pengelola kursus.",
      },
      { status: 500 }
    );
  }

  let rawText = "";
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Data formulir tidak dapat dibaca." },
      { status: 400 }
    );
  }

  if (rawText.length > 16_000) {
    return NextResponse.json(
      { ok: false, error: "Ukuran data formulir terlalu besar." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const validation = validatePublicRegistration(body);
  if (!validation.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: validation.error,
        fieldErrors: validation.fieldErrors,
      },
      { status: 400 }
    );
  }

  // Hash client IP immediately with REGISTRATION_IP_SALT; never store or log raw IP.
  const ipHash = hashIpAddress(extractClientIp(request.headers), salt);
  const input = validation.data;

  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.rpc("submit_public_registration", {
      p_ip_hash: ipHash,
      p_dedupe_key: input.dedupeKey,
      p_student_name: input.studentName,
      p_guardian_name: input.guardianName,
      p_phone: input.phone,
      p_program_name: input.program,
      p_grade: input.grade,
      p_mode: input.mode,
      p_email: input.email,
      p_reason: input.reason,
      p_consent_given: input.consentGiven,
    });

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Pendaftaran belum dapat disimpan saat ini. Silakan coba beberapa saat lagi.",
        },
        { status: 500 }
      );
    }

    const result = (data ?? {}) as { status?: string };

    if (result.status === "rate_limited") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Batas pengiriman tercapai (maksimal 10 pendaftaran per jam dari jaringan yang sama). Silakan coba lagi nanti.",
        },
        { status: 429 }
      );
    }

    // Both 'created' and 'duplicate' return { ok: true } without exposing internal IDs.
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Terjadi kendala pada server. Silakan coba beberapa saat lagi.",
      },
      { status: 500 }
    );
  }
}
