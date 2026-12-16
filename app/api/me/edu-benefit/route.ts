import { NextResponse } from "next/server";
import { fieldCryptoReady, openEdu, sealEdu } from "@/lib/field-crypto";
import { pilotDb, readJson, sameOrigin, studentFrom } from "@/lib/pilot/server";

/**
 * 교육급여 칸(본인 선택)을 잠가서 넣고, 본인에게만 열어 준다.
 * 열쇠·DB 칸이 준비되기 전에는 501 — 화면은 예전 방식(본인만 읽는 칸, RLS)을 그대로 쓴다.
 * 값을 로그에 남기지 않는다.
 */
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

async function ready(request: Request) {
  const db = pilotDb();
  if (!db || !fieldCryptoReady()) return { res: reply({}, 501) };
  const userId = await studentFrom(request);
  return userId ? { db, userId } : { res: reply({}, 401) };
}

export async function GET(request: Request) {
  const r = await ready(request);
  if ("res" in r) return r.res;
  const { data, error } = await r.db
    .from("alert_settings")
    .select("edu_benefit, edu_benefit_consented_at, edu_benefit_enc")
    .eq("user_id", r.userId)
    .maybeSingle();
  if (error) return reply({}, 503);
  // 예전 방식으로 켜 둔 값이 있으면 잠근 칸으로 옮기고 원래 칸을 비운다
  if (data?.edu_benefit) {
    const sealed = sealEdu(r.userId, { on: true, at: data.edu_benefit_consented_at });
    await r.db.from("alert_settings").update({ edu_benefit_enc: sealed, edu_benefit: false }).eq("user_id", r.userId);
    return reply({ on: true });
  }
  return reply({ on: openEdu(r.userId, data?.edu_benefit_enc ?? null).on });
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return reply({}, 403);
  const r = await ready(request);
  if ("res" in r) return r.res;
  const body = await readJson(request, 100);
  if (typeof body?.on !== "boolean") return reply({}, 400);
  const sealed = sealEdu(r.userId, { on: body.on, at: new Date().toISOString() });
  const { error } = await r.db
    .from("alert_settings")
    .upsert({ user_id: r.userId, edu_benefit: false, edu_benefit_enc: sealed }, { onConflict: "user_id" });
  return error ? reply({}, 503) : reply({ on: body.on });
}
