"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/admin-db";
import { requireAdmin } from "@/lib/admin-auth";
import { SCHOOL_STATUSES, schoolAliasProblem, type SchoolStatus } from "@/lib/metrics";

/* 지표 ③ 「계속 쓰겠다는 학교 수」 — 로드가 직접 적는 칸.
   학교 이름은 받지 않는다. 별칭(「학교 A」)과 상태만. */

function back(msg?: string): never {
  revalidatePath("/admin/metrics");
  redirect(msg ? `/admin/metrics?msg=${encodeURIComponent(msg)}#schools` : "/admin/metrics#schools");
}

function parseStatus(raw: FormDataEntryValue | null): SchoolStatus {
  const s = String(raw ?? "");
  return (SCHOOL_STATUSES as readonly string[]).includes(s) ? (s as SchoolStatus) : "trying";
}

export async function addPilotSchool(formData: FormData) {
  await requireAdmin();
  const alias = String(formData.get("alias") ?? "").trim();
  const problem = schoolAliasProblem(alias);
  if (problem) back(problem);
  const db = await adminDb();
  const { error } = await db.from("pilot_schools").insert({ alias, status: parseStatus(formData.get("status")) });
  if (error) back(error.code === "23505" ? "같은 별칭이 이미 있어요." : "저장이 안 됐어요. 표(SQL)가 아직 없을 수 있어요.");
  back();
}

export async function setPilotSchoolStatus(id: string, formData: FormData) {
  await requireAdmin();
  const db = await adminDb();
  await db
    .from("pilot_schools")
    .update({ status: parseStatus(formData.get("status")), updated_at: new Date().toISOString() })
    .eq("id", id);
  back();
}

export async function deletePilotSchool(id: string) {
  await requireAdmin();
  const db = await adminDb();
  await db.from("pilot_schools").delete().eq("id", id);
  back();
}
