/**
 * 학생 본인의 맞춤 설정 읽기·쓰기·지우기 (브라우저에서, 본인 것만 — RLS).
 *
 * 저장하는 것: 학년, 시·도, 관심 분야. 그뿐이다.
 * 소득·지원 받는 여부·학교 이름은 담지 않는다(절대규칙 2).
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

/** 저장한 적 없으면 null. 못 읽으면(표가 아직 없을 때 포함) 에러를 던진다. */
export async function loadSettings(userId: string): Promise<AccountSettings | null> {
  const { data, error } = await supabase
    .from("alert_settings")
    .select("grade, sido, interests")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return parseAccountRow(data, VALID);
}

export async function saveSettings(userId: string, s: AccountSettings): Promise<boolean> {
  const { error } = await supabase
    .from("alert_settings")
    .upsert({ user_id: userId, grade: s.grade, sido: s.sido, interests: s.interests }, { onConflict: "user_id" });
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
