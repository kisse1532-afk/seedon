import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { checkAge } from "@/lib/age";
import { RateWindow, isCountableStudent, parseBearer } from "@/lib/metrics";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isTeacherRole, type TeacherRole } from "@/lib/pilot/rules";

/**
 * 시범 흐름의 서버 쪽 공통 부품.
 *
 * 실제로 주고받는 것은 **PILOT_LIVE=1 이고 서버 키가 있을 때만** 켜진다. 그 전에는 시연 모드다 —
 * DB를 읽지도 쓰지도 않는다. (supabase/migrations/20261216_pilot_flow.sql 적용 → 환경변수 → 재배포 순서)
 */
export const pilotDb = () => (process.env.PILOT_LIVE === "1" ? supabaseAdmin : null);
export const pilotLive = () => pilotDb() !== null;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newSecret = () => randomBytes(32).toString("base64url");
/** 선생님 번호: 헷갈리는 글자(0·O·1·I·L)를 뺀 8자 */
export function newTeacherNo(): string {
  const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const c = [...randomBytes(8)].map((b) => abc[b % abc.length]).join("");
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

export function sameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/** 작은 JSON만 읽는다. 크거나 이상하면 null */
export async function readJson(req: Request, max = 4000): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max * 4) return null;
  const text = await req.text().catch(() => "");
  if (!text || text.length > max) return null;
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const SALT = randomBytes(16).toString("hex");
/** 짧은 시간에 너무 많이 부르는 것을 멈춘다(서버 메모리, 1분). key는 섞어서만 담는다. */
export function limiter(perKey: number, total: number) {
  const w = new RateWindow(perKey, total);
  return (key: string) => w.allow(sha256(SALT + key).slice(0, 16), Date.now());
}

/* ── 선생님 자리 ─────────────────────────────────── */
export const TEACHER_COOKIE = "seedon_teacher";
export const TEACHER_DAYS = 180;

export type TeacherSession =
  | { mode: "demo"; role: TeacherRole }
  | { mode: "live"; id: string; role: TeacherRole; teacherNo: string };

/**
 * 지금 이 브라우저의 선생님 자리. 시연 자리는 예시 자료만 볼 수 있어 서명이 필요 없다.
 * 실제 자리는 무작위 열쇠(쿠키)의 해시를 DB에서 찾는다 — 학교 코드를 알아도 다른 선생님 자리는 못 연다.
 */
export async function teacherSession(): Promise<TeacherSession | null> {
  const raw = (await cookies()).get(TEACHER_COOKIE)?.value;
  if (!raw) return null;
  if (raw.startsWith("demo.")) {
    const role = raw.slice(5);
    return isTeacherRole(role) ? { mode: "demo", role } : null;
  }
  const db = pilotDb();
  if (!db) return null;
  const { data } = await db
    .from("school_teachers")
    .select("id, role, teacher_no")
    .eq("token_hash", sha256(raw))
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return data && isTeacherRole(data.role) ? { mode: "live", id: data.id, role: data.role, teacherNo: data.teacher_no } : null;
}

/* ── 학생 ───────────────────────────────────────── */

/** 로그인한 만 14세 이상 학생 계정인지. 아니면 null */
export async function studentFrom(req: Request): Promise<string | null> {
  const db = supabaseAdmin;
  const token = parseBearer(req.headers.get("authorization"));
  if (!db || !token) return null;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: profile } = await db
    .from("user_profiles")
    .select("role, birth_year, birthday_passed, is_internal")
    .eq("user_id", data.user.id)
    .maybeSingle();
  // 운영자 계정은 숫자에서만 빠지고(DB 함수) 기능은 쓸 수 있어야 시험해 볼 수 있다
  const ok = profile && isCountableStudent({ ...profile, is_internal: false }, checkAge(profile.birth_year, profile.birthday_passed).ok);
  return ok ? data.user.id : null;
}
