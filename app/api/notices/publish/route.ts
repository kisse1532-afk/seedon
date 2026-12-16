import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getUploader } from "@/lib/alerts/uploader";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkDraft, cleanDraft, initialProgramStatus, toProgramRow, MAX_SOURCE_CHARS } from "@/lib/alerts/notice";
import { kstToday } from "@/lib/alerts/options";
import { notAllowedSource } from "@/lib/pilot/notice-rules";

const fail = (message: string, status: number, errors: string[] = []) =>
  NextResponse.json({ error: message, errors }, { status });

/**
 * 사람이 「게시」(선생님은 「씨드온에 보내기」)를 눌렀을 때만 불린다. 여기서만 카드가 생긴다.
 * 운영자가 누르면 바로 게시되고, 선생님이 누르면 '대기중' 카드가 생겨
 * 운영자가 관리자 화면에서 한 번 보고 게시한다(시범 동안, 2026.12.06 대표 결정).
 */
export async function POST(request: Request) {
  const uploader = await getUploader(request);
  if (!uploader) return fail("안내문을 올릴 수 있는 계정이 아니에요. 다시 로그인해보세요.", 401);
  if (!supabaseAdmin) return fail("서버 설정이 덜 돼서 게시할 수 없어요.", 503);

  const body = (await request.json().catch(() => null)) as {
    noticeId?: unknown;
    draft?: unknown;
    sourceText?: unknown;
    confirmed?: unknown;
  } | null;
  if (!body) return fail("보낸 내용을 못 읽었어요.", 400);
  if (body.confirmed !== true) return fail("원문과 맞춰 봤는지 체크해주세요.", 400);

  const today = kstToday();
  const draft = cleanDraft(body.draft);
  const errors = checkDraft(draft, today);
  if (errors.length) return fail("고칠 곳이 있어요.", 400, errors);

  const blocked = notAllowedSource(String(body.sourceText ?? ""));
  if (blocked) return fail(blocked, 400);

  const notReady = "게시하지 못했어요. DB 설정(마이그레이션)이 아직이면 씨드온에 알려주세요.";
  let noticeId = typeof body.noticeId === "string" ? body.noticeId : null;

  // AI 없이 직접 쓴 경우에는 원문 기록이 아직 없다.
  if (!noticeId) {
    const { data, error } = await supabaseAdmin
      .from("notices")
      .insert({
        created_by: uploader.userId,
        uploader_role: uploader.role,
        ...(uploader.seatId ? { school_teacher_id: uploader.seatId } : {}),
        source_text: String(body.sourceText ?? "").slice(0, MAX_SOURCE_CHARS) || null,
      })
      .select("id")
      .single();
    if (error) return fail(notReady, 503);
    noticeId = data.id as string;
  }

  // 먼저 "게시"로 바꾼 쪽만 카드를 만든다. 두 번 눌러도 카드는 하나다.
  // 선생님은 자기가 올린 것만 게시할 수 있다.
  let claim = supabaseAdmin
    .from("notices")
    .update({ status: "published", draft, published_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", noticeId)
    .eq("status", "draft");
  if (uploader.userId) claim = claim.eq("created_by", uploader.userId);
  if (uploader.seatId) claim = claim.eq("school_teacher_id", uploader.seatId);
  const { data: claimed, error: claimError } = await claim.select("id");
  if (claimError) return fail(notReady, 503);
  if (!claimed?.length) return fail("이미 게시했거나 찾을 수 없는 안내문이에요.", 409);

  // 30일이 지나 이미 비운 초안을 뒤늦게 게시하면 방금 넣은 draft가 남는다.
  // 표시를 되돌려서 게시 30일 뒤에 다시 비우게 한다.
  await supabaseAdmin.from("notices").update({ source_purged_at: null }).eq("id", noticeId);

  const programId = `alert-${today.replaceAll("-", "")}-${crypto.randomUUID().slice(0, 8)}`;
  const { error } = await supabaseAdmin
    .from("programs")
    .insert(toProgramRow(draft, { id: programId, today, uploader: uploader.role }));
  if (error) {
    await supabaseAdmin.from("notices").update({ status: "draft", published_at: null }).eq("id", noticeId);
    return fail(notReady, 503);
  }
  await supabaseAdmin.from("notices").update({ program_id: programId }).eq("id", noticeId);

  const status = initialProgramStatus(uploader.role);
  if (status === "published") revalidatePath("/", "layout");
  else revalidatePath("/admin");
  return NextResponse.json({ programId, status });
}
