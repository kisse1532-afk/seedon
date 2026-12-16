/**
 * 학생 본인의 맞춤 설정 읽기·쓰기·지우기 (브라우저에서, 본인 것만 — RLS).
 *
 * 저장하는 것: 학년, 시·도, 관심 분야, 그리고 선택 칸 하나 — '교육급여 받고 있어요'(기본 꺼짐,
 * 켤 때 따로 동의, 2026.11.28·12.06 로드 결정). 소득 금액·증명서·학교 이름은 담지 않는다(절대규칙 2).
 * 표는 supabase/migrations/20261206_student_settings.sql.
 *
 * 기기 거르기(/programs, lib/program-filter.ts)와의 관계
 * - 로그인 안 했으면: 기기에만 기억한다(지금 그대로).
 * - 로그인했고 계정 설정이 없는데 기기에 고른 게 있으면: 공고 목록에서 "계정에 저장할까요?"라고
 *   물어본다. 누르면 설정 화면에 기기 값이 미리 채워지고, 「저장」을 눌러야 저장된다. 저절로 옮기지 않는다.
 * - 계정에 저장하면: 이 폰의 공고 목록 거르기도 같은 조건으로 맞춘다(화면에 그렇게 적는다).
 * - 계정 설정이 있는데 기기 값이 다르면(새 폰 등): 공고 목록에서 "저장한 조건으로 볼까요?"라고 묻는다.
 * - 로그아웃해도 기기 거르기는 그대로 둔다. 계정 설정을 지워도 기기 거르기는 건드리지 않는다.
 */
import { supabase } from "@/lib/supabase";
import { loadMyProfile } from "@/lib/consent";
import { needsOnboarding } from "@/lib/role";
import { checkAge } from "@/lib/age";
import { REGIONS } from "@/lib/regions";
import { categories } from "@/lib/data";
import {
  FILTER_EVENT,
  FILTER_STORAGE_KEY,
  accountToDevice,
  parseAccountRow,
  type AccountSettings,
} from "@/lib/program-filter";

export const VALID = { regions: REGIONS as readonly string[], categories: categories.map((c) => c.slug) as string[] };

export type Student =
  | { state: "ok"; userId: string; region: string | null }
  | { state: "onboarding" | "adult" | "young" };

/** 맞춤 설정은 회원 정보를 채운 만 14세 이상 청소년 계정만 쓴다. */
export async function loadStudent(): Promise<Student> {
  const { data } = await supabase.auth.getUser();
  const profile = await loadMyProfile();
  if (!data.user || !profile || needsOnboarding(profile)) return { state: "onboarding" };
  if (profile.role === "adult") return { state: "adult" };
  if (!checkAge(profile.birth_year, profile.birthday_passed).ok) return { state: "young" };
  return { state: "ok", userId: data.user.id, region: profile.region };
}

/**
 * 교육급여 칸(선택, 기본 꺼짐)은 학년·지역과 따로 읽고 쓴다. 별도 선택 동의라서 「계정에 저장」과
 * 묶어 보내지 않고, 끄면 그 자리에서 지운다(동의 시각은 DB가 찍고 지운다).
 * 이 값은 브라우저 저장소(localStorage)에 남기지 않는다 — 폰을 같이 쓰는 사람이 볼 수 있다.
 */
export type SavedSettings = AccountSettings & { eduBenefit: boolean };

/**
 * 교육급여 칸은 서버가 잠가서 넣는다(app/api/me/edu-benefit, lib/field-crypto.ts).
 * 서버에 열쇠·칸이 아직 준비 안 됐으면(501) 예전 방식 — 본인만 읽는 칸(RLS) — 을 그대로 쓴다.
 */
async function eduApi(method: "GET" | "PUT", on?: boolean): Promise<boolean | "not-ready" | "failed"> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return "failed";
    const res = await fetch("/api/me/edu-benefit", {
      method,
      headers: { authorization: `Bearer ${token}`, ...(method === "PUT" ? { "content-type": "application/json" } : {}) },
      body: method === "PUT" ? JSON.stringify({ on }) : undefined,
    });
    if (res.status === 501) return "not-ready";
    if (!res.ok) return "failed";
    return (await res.json()).on === true;
  } catch {
    return "failed";
  }
}

/** 저장한 적 없으면 null. 못 읽으면(표가 아직 없을 때 포함) 에러를 던진다. */
export async function loadSettings(userId: string): Promise<SavedSettings | null> {
  const { data, error } = await supabase
    .from("alert_settings")
    .select("grade, sido, interests, edu_benefit")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const s = parseAccountRow(data, VALID);
  if (!s) return null;
  const sealed = await eduApi("GET");
  if (sealed === "failed") throw new Error("edu-benefit");
  return { ...s, eduBenefit: sealed === "not-ready" ? data?.edu_benefit === true : sealed };
}

export async function saveSettings(userId: string, s: AccountSettings): Promise<boolean> {
  const { error } = await supabase
    .from("alert_settings")
    .upsert({ user_id: userId, grade: s.grade, sido: s.sido, interests: s.interests }, { onConflict: "user_id" });
  return !error;
}

/** 교육급여 칸 켜기·끄기. 끄면 값과 동의 시각이 바로 지워진다. */
export async function setEduBenefit(userId: string, on: boolean): Promise<boolean> {
  const sealed = await eduApi("PUT", on);
  if (sealed !== "not-ready") return sealed === on;
  const { error } = await supabase
    .from("alert_settings")
    .upsert({ user_id: userId, edu_benefit: on }, { onConflict: "user_id" });
  return !error;
}

/** 내 맞춤 설정을 지운다(본인 것만). 이 폰의 공고 목록 거르기는 건드리지 않는다. */
export async function deleteSettings(userId: string): Promise<boolean> {
  const { error } = await supabase.from("alert_settings").delete().eq("user_id", userId);
  return !error;
}

/** 계정 설정을 이 폰의 공고 목록 거르기에도 적어 둔다. 저장소를 못 쓰면 조용히 넘어간다. */
export function copyToDevice(s: AccountSettings): void {
  try {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(accountToDevice(s)));
  } catch {
    /* 기억만 포기한다 */
  }
  window.dispatchEvent(new Event(FILTER_EVENT));
}

export function readDeviceFiltersRaw(): string | null {
  try {
    return localStorage.getItem(FILTER_STORAGE_KEY);
  } catch {
    return null;
  }
}
