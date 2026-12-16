"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/admin-db";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin-auth";
import { ADMIN_COOKIE } from "@/lib/admin-session";
import { kstToday } from "@/lib/alerts/options";
import { EDIT_PUBLISH_FROM, PLACEHOLDER_MARK, draftProgramRow, publishProblems, runDraftFlow } from "@/lib/collector/draft";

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
  // 자동 수집 카드는 고치기 화면에서 게시할 때도 「게시」 버튼과 같은 검사를 한다(공백·금지어)
  if (status === "published" && id.startsWith("auto-")) {
    const problems = publishProblems({ title, org, description, who_text, apply_method });
    if (problems.length) throw new Error(problems.join(" "));
  }
  if (reverify) {
    update.last_verified_at = new Date().toISOString().slice(0, 10);
  }

  const db = await adminDb();
  const autoPublish = status === "published" && id.startsWith("auto-");
  let query = db.from("programs").update(update).eq("id", id);
  // 자동 카드를 게시로 저장할 때는 pending(또는 이미 게시)일 때만 — 다른 탭에서 버린(rejected) 카드가 다시 공개되지 않게
  if (autoPublish) query = query.in("status", [...EDIT_PUBLISH_FROM]);
  const { data: changed, error } = await query.select("id");
  if (error) throw new Error(error.message);
  if (autoPublish) {
    if (!changed?.length) {
      revalidatePath("/admin");
      throw new Error("다른 곳에서 이미 버린 카드라 게시하지 않았어요. 새로고침해 주세요.");
    }
    const now = new Date().toISOString();
    await db
      .from("collected_notices")
      .update({ status: "published", reviewed_at: now, updated_at: now })
      .eq("program_id", id)
      .eq("status", "drafted");
  } else if (status === "rejected" && id.startsWith("auto-")) {
    // 고치기 화면에서 반려로 저장하면 모은 줄도 버린 것으로 맞춘다(지우지 않음)
    const now = new Date().toISOString();
    await db
      .from("collected_notices")
      .update({ status: "discarded", reviewed_at: now, updated_at: now })
      .eq("program_id", id)
      .eq("status", "drafted");
  }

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
    .select("id, source, external_id, title, org, url, period_end, program_id, status")
    .eq("id", id)
    .maybeSingle();
  if (error || !c) throw new Error(error?.message ?? "모은 공고를 찾지 못했어요.");
  // 다른 탭에서 이미 버렸거나 게시했으면 새 카드를 만들지 않는다
  if (c.status === "discarded" || c.status === "published") {
    revalidatePath("/admin");
    throw new Error("다른 곳에서 이미 처리한 공고예요. 새로고침해 주세요.");
  }
  if (c.program_id) {
    redirect(`/admin/programs/${c.program_id}/edit`);
  }
  const row = draftProgramRow(c, kstToday());
  const now = () => new Date().toISOString();
  // 순서는 runDraftFlow가 정한다(외래키 때문에 카드를 먼저 만들고 그다음 연결한다)
  const result = await runDraftFlow({
    async claim() {
      const { data, error } = await db
        .from("collected_notices")
        .update({ status: "drafted", updated_at: now() })
        .eq("id", id)
        .eq("status", "new")
        .is("program_id", null)
        .select("id");
      if (error) throw new Error(error.message);
      return Boolean(data?.length);
    },
    async insertCard() {
      // 같은 아이디가 이미 있으면(예전에 만들다 만 것) 새로 만들지 않는다
      const { error } = await db.from("programs").upsert(row, { onConflict: "id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
    async unclaim() {
      await db
        .from("collected_notices")
        .update({ status: "new", updated_at: now() })
        .eq("id", id)
        .eq("status", "drafted")
        .is("program_id", null);
    },
    async link() {
      const { data, error } = await db
        .from("collected_notices")
        .update({ program_id: row.id, updated_at: now() })
        .eq("id", id)
        .eq("status", "drafted")
        .select("id");
      if (error) throw new Error(error.message);
      return Boolean(data?.length);
    },
    async rejectCard() {
      await db.from("programs").update({ status: "rejected" }).eq("id", row.id).eq("status", "pending");
    },
  });
  revalidatePath("/admin");
  if (result === "taken") throw new Error("다른 곳에서 이미 처리한 공고예요. 새로고침해 주세요.");
  if (result === "discarded-meanwhile") throw new Error("다른 곳에서 이미 버린 공고예요. 만든 초안은 반려로 돌려 뒀어요.");
  redirect(`/admin/programs/${row.id}/edit`);
}

export async function publishCollectedCard(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const db = await adminDb();
  const { data: c } = await db.from("collected_notices").select("program_id, status").eq("id", id).maybeSingle();
  const programId = c?.program_id as string | undefined;
  if (!c || c.status !== "drafted" || !programId?.startsWith("auto-")) {
    revalidatePath("/admin");
    throw new Error("다른 곳에서 이미 처리했거나 아직 카드가 없는 공고예요. 새로고침해 주세요.");
  }
  const { data: p } = await db
    .from("programs")
    .select("title, org, description, who_text, apply_method, status")
    .eq("id", programId)
    .maybeSingle();
  if (!p) throw new Error("카드를 찾지 못했어요.");
  const problems = publishProblems(p);
  if (problems.length) throw new Error(problems.join(" "));
  const now = new Date().toISOString();
  // pending일 때만 게시한다. 바뀐 줄이 없으면 다른 탭이 먼저 버렸거나 게시한 것이다.
  const { data: done, error } = await db
    .from("programs")
    .update({ status: "published", last_verified_at: kstToday() })
    .eq("id", programId)
    .eq("status", "pending")
    .select("id");
  if (error) throw new Error(error.message);
  if (!done?.length) {
    revalidatePath("/admin");
    throw new Error("다른 곳에서 이미 처리한 카드예요. 새로고침해 주세요.");
  }
  await db
    .from("collected_notices")
    .update({ status: "published", reviewed_at: now, updated_at: now })
    .eq("id", id)
    .eq("status", "drafted");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
}

export async function discardCollected(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const db = await adminDb();
  const { data: cur } = await db.from("collected_notices").select("program_id, status").eq("id", id).maybeSingle();
  const programId = cur?.program_id as string | undefined;
  // 카드가 있으면 그 카드를 먼저 내린다(pending일 때만). 이미 게시된 카드는 여기서 버리지 않는다.
  // 한 문장으로 바꾸고 바뀐 줄 수를 본다 — 다른 탭의 「게시」와 동시에 눌려도 둘 중 하나만 이긴다.
  if (programId?.startsWith("auto-")) {
    const { data: rejected, error } = await db
      .from("programs")
      .update({ status: "rejected" })
      .eq("id", programId)
      .eq("status", "pending")
      .select("id");
    if (error) throw new Error(error.message);
    if (!rejected?.length) {
      const { data: p } = await db.from("programs").select("status").eq("id", programId).maybeSingle();
      if (p?.status === "published") {
        revalidatePath("/admin");
        throw new Error("이미 게시된 카드예요. 내리려면 공고 목록에서 상태를 바꿔주세요.");
      }
    }
  }
  // 만들다 만 카드는 지우지 않고 'rejected'로 둔다(학생에게 안 보임). 모은 줄도 지우지 않는다.
  const now = new Date().toISOString();
  await db
    .from("collected_notices")
    .update({ status: "discarded", reviewed_at: now, updated_at: now })
    .eq("id", id)
    .in("status", ["new", "drafted"]);
  revalidatePath("/admin");
}
