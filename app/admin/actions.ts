"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/admin-db";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin-auth";
import { ADMIN_COOKIE } from "@/lib/admin-session";
import { kstToday } from "@/lib/alerts/options";
import { PLACEHOLDER_MARK, draftProgramRow, isPlaceholderCard } from "@/lib/collector/draft";

function parseTags(raw: FormDataEntryValue | null) {
  return String(raw || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export async function createProgram(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id")).trim();
  const title = String(formData.get("title"));
  const org = String(formData.get("org"));
  const description = String(formData.get("description"));
  const category = String(formData.get("category"));
  const link = String(formData.get("link") || "");
  const org_type = String(formData.get("org_type") || "public");
  const apply_method = String(formData.get("apply_method") || "");
  const phone = String(formData.get("phone") || "");
  const apply_deadline = String(formData.get("apply_deadline") || "");
  const enrollment_status = String(formData.get("enrollment_status") || "");
  const reopen_note = String(formData.get("reopen_note") || "");
  const review_note = String(formData.get("review_note") || "");
  const tags = parseTags(formData.get("tags"));

  const db = await adminDb();
  const { error } = await db.from("programs").insert({
    id,
    title,
    org,
    description,
    category,
    tags,
    link,
    org_type,
    apply_method,
    phone: phone || null,
    apply_deadline: apply_deadline || null,
    enrollment_status: enrollment_status || null,
    reopen_note: reopen_note || null,
    review_note: review_note || null,
    status: "published",
    last_verified_at: new Date().toISOString().slice(0, 10),
  });
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
  redirect("/admin");
}

export async function updateProgram(id: string, formData: FormData) {
  await requireAdmin();
  const title = String(formData.get("title"));
  const org = String(formData.get("org"));
  const description = String(formData.get("description"));
  const category = String(formData.get("category"));
  const link = String(formData.get("link") || "");
  const status = String(formData.get("status"));
  const org_type = String(formData.get("org_type") || "public");
  const apply_method = String(formData.get("apply_method") || "");
  const phone = String(formData.get("phone") || "");
  const apply_deadline = String(formData.get("apply_deadline") || "");
  const enrollment_status = String(formData.get("enrollment_status") || "");
  const reopen_note = String(formData.get("reopen_note") || "");
  const review_note = String(formData.get("review_note") || "");
  // 선생님이 보낸 안내문 확인 때 고칠 수 있게: 폼에 칸이 있을 때만 바꾼다(없으면 기존 값 유지).
  const who_text = formData.has("who_text") ? String(formData.get("who_text") || "").trim() : undefined;
  const tags = parseTags(formData.get("tags"));
  const reverify = formData.get("reverify") === "on";

  const update: Record<string, unknown> = {
    title, org, description, category, tags, link, status, org_type, apply_method,
    phone: phone || null,
    apply_deadline: apply_deadline || null,
    enrollment_status: enrollment_status || null,
    reopen_note: reopen_note || null,
    review_note: review_note || null,
  };
  if (who_text !== undefined) update.who_text = who_text || null;
  // 자동 수집 초안은 기본 설명 그대로 게시하지 못하게 한다
  if (status === "published" && description.includes(PLACEHOLDER_MARK)) {
    throw new Error("설명이 아직 자동 수집 기본 문구예요. 쉬운 설명으로 바꾼 뒤 게시해주세요.");
  }
  // 결과 발표일: 폼에 칸이 있을 때만(= DB에 칸이 있을 때만) 바꾼다. 모양이 날짜가 아니면 비운다.
  if (formData.has("result_date")) {
    const rd = String(formData.get("result_date") || "").trim();
    update.result_date = /^\d{4}-\d{2}-\d{2}$/.test(rd) ? rd : null;
  }
  if (reverify) {
    update.last_verified_at = new Date().toISOString().slice(0, 10);
  }

  const db = await adminDb();
  const { error } = await db.from("programs").update(update).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
  redirect("/admin");
}

export async function deleteProgram(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const db = await adminDb();
  const { error } = await db.from("programs").delete().eq("id", id);
  if (error) console.error("[deleteProgram] failed", error.message);
  revalidatePath("/admin");
}

export async function dismissReport(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const db = await adminDb();
  const { error } = await db.from("reports").delete().eq("id", id);
  if (error) console.error("[dismissReport] failed", error.message);
  revalidatePath("/admin");
}

export async function logout() {
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE);
  redirect("/admin/login");
}

/* 이름·연락처가 든 표는 서버 전용 키로만 다룬다. 공개 키로 쓰기가 열려 있으면
   읽기도 같이 열어야 해서, 결국 누구나 명단을 볼 수 있게 된다. */
async function setStatus(table: "help_requests" | "applications", id: string, status: string) {
  if (!supabaseAdmin) return;
  await supabaseAdmin.from(table).update({ status }).eq("id", id);
  revalidatePath("/admin");
}

export async function markHelpRequestContacted(formData: FormData) {
  await requireAdmin();
  await setStatus("help_requests", String(formData.get("id")), "contacted");
}

export async function markHelpRequestCompleted(formData: FormData) {
  await requireAdmin();
  await setStatus("help_requests", String(formData.get("id")), "completed");
}

/* 후기 승인/반려.
   status를 바꿀 수 있는 건 서버 전용 키뿐이다 — program_reviews에 UPDATE 정책을
   아예 만들지 않아서, 공개 키로는 자기 글도 승인 상태로 못 바꾼다. */
export async function publishReview(formData: FormData) {
  await requireAdmin();
  if (!supabaseAdmin) return;
  await supabaseAdmin
    .from("program_reviews")
    .update({ status: "published" })
    .eq("id", String(formData.get("id")));
  revalidatePath("/admin");
  revalidatePath("/community");
}

export async function rejectReview(formData: FormData) {
  await requireAdmin();
  if (!supabaseAdmin) return;
  // 지우지 않고 상태만 바꾼다. 왜 안 올렸는지 나중에 확인할 수 있어야 한다.
  await supabaseAdmin
    .from("program_reviews")
    .update({ status: "rejected" })
    .eq("id", String(formData.get("id")));
  revalidatePath("/admin");
}

export async function markApplicationContacted(formData: FormData) {
  await requireAdmin();
  await setStatus("applications", String(formData.get("id")), "contacted");
}

export async function markApplicationCompleted(formData: FormData) {
  await requireAdmin();
  await setStatus("applications", String(formData.get("id")), "completed");
}

/* 선생님이 보낸 공고를 운영자가 원문과 맞춰 본 뒤 게시하거나 돌려보낸다.
   선생님이 만든 카드('alert-'로 시작, 'pending')만 바꾼다. 지우지 않는다. */
async function reviewNoticeCard(formData: FormData, status: "published" | "rejected") {
  await requireAdmin();
  const id = String(formData.get("id"));
  if (!id.startsWith("alert-")) return;
  const db = await adminDb();
  const update: Record<string, unknown> = { status };
  if (status === "published") update.last_verified_at = new Date().toISOString().slice(0, 10);
  const { error } = await db.from("programs").update(update).eq("id", id).eq("status", "pending");
  if (error) console.error("[reviewNoticeCard] failed", error.message);
  revalidatePath("/admin");
  if (status === "published") revalidatePath("/", "layout");
}

export async function approveNoticeCard(formData: FormData) {
  await requireAdmin();
  await reviewNoticeCard(formData, "published");
}

export async function rejectNoticeCard(formData: FormData) {
  await requireAdmin();
  await reviewNoticeCard(formData, "rejected");
}

/* ── 자동으로 모은 공고 (lib/collector, 2026.12.10) ─────────────────────
   모은 줄 → 「카드로 만들기」: programs에 'auto-…' 카드를 'pending'으로 만들고 고치기 화면으로.
   → 「게시」: 기본 설명이 그대로면 막는다. → 「버리기」: 지우지 않고 status만 바꾼다. */
export async function draftCollectedCard(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const db = await adminDb();
  const { data: c, error } = await db
    .from("collected_notices")
    .select("id, source, external_id, title, org, url, period_end, program_id")
    .eq("id", id)
    .maybeSingle();
  if (error || !c) throw new Error(error?.message ?? "모은 공고를 찾지 못했어요.");
  const today = kstToday();
  const row = draftProgramRow(c, today);
  if (!c.program_id) {
    // 같은 아이디가 이미 있으면(다시 누름) 새로 만들지 않는다
    const { error: insErr } = await db.from("programs").upsert(row, { onConflict: "id", ignoreDuplicates: true });
    if (insErr) throw new Error(insErr.message);
    await db
      .from("collected_notices")
      .update({ status: "drafted", program_id: row.id, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "new");
  }
  revalidatePath("/admin");
  redirect(`/admin/programs/${c.program_id ?? row.id}/edit`);
}

export async function publishCollectedCard(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const db = await adminDb();
  const { data: c } = await db.from("collected_notices").select("program_id").eq("id", id).maybeSingle();
  const programId = c?.program_id as string | undefined;
  if (!programId?.startsWith("auto-")) return;
  const { data: p } = await db.from("programs").select("description").eq("id", programId).maybeSingle();
  if (!p || isPlaceholderCard(p)) {
    throw new Error("아직 기본 설명이에요. 「고치기」에서 쉬운 설명을 쓴 뒤 게시해주세요.");
  }
  const now = new Date().toISOString();
  const { error } = await db
    .from("programs")
    .update({ status: "published", last_verified_at: kstToday() })
    .eq("id", programId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  await db.from("collected_notices").update({ status: "published", reviewed_at: now, updated_at: now }).eq("id", id);
  revalidatePath("/admin");
  revalidatePath("/", "layout");
}

export async function discardCollected(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const db = await adminDb();
  const now = new Date().toISOString();
  const { data: c } = await db
    .from("collected_notices")
    .update({ status: "discarded", reviewed_at: now, updated_at: now })
    .eq("id", id)
    .in("status", ["new", "drafted"])
    .select("program_id")
    .maybeSingle();
  // 만들다 만 카드는 지우지 않고 'rejected'로 둔다(학생에게 안 보임)
  const programId = c?.program_id as string | undefined;
  if (programId?.startsWith("auto-")) {
    await db.from("programs").update({ status: "rejected" }).eq("id", programId).eq("status", "pending");
  }
  revalidatePath("/admin");
}
