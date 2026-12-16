import { NextResponse } from "next/server";
import { getUploader } from "@/lib/alerts/uploader";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { draftFromNotice } from "@/lib/alerts/notice-ai";
import { DAILY_AI_DRAFT_LIMIT, MAX_FILE_BYTES, MAX_SOURCE_CHARS, sniffNoticeFile } from "@/lib/alerts/notice";
import { kstToday } from "@/lib/alerts/options";
import { claimAiSlot } from "@/lib/alerts/ai-slot";
import { notAllowedSource } from "@/lib/pilot/notice-rules";

// AI가 PDF·사진을 읽는 데 시간이 걸린다.
export const maxDuration = 60;

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/**
 * 붙여넣은 글이나 PDF·사진을 받아 원문을 보관하고, AI 초안을 돌려준다.
 * 여기서는 아무것도 게시하지 않는다.
 */
export async function POST(request: Request) {
  const uploader = await getUploader(request);
  if (!uploader) return fail("안내문을 올릴 수 있는 계정이 아니에요. 다시 로그인해보세요.", 401);

  const form = await request.formData().catch(() => null);
  if (!form) return fail("파일이 너무 크거나 보내는 중에 끊겼어요.", 400);

  const text = String(form.get("text") ?? "").trim();
  const file = form.get("file");
  if (text.length > MAX_SOURCE_CHARS) return fail("글이 너무 길어요. 3만 자까지 넣을 수 있어요.", 400);

  const blocked = notAllowedSource(text);
  if (blocked) return fail(blocked, 400);

  let upload: { bytes: Buffer; mime: string; ext: string } | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) return fail("파일은 4MB까지 올릴 수 있어요.", 400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const kind = sniffNoticeFile(bytes);
    if (!kind) return fail("PDF나 사진(JPG·PNG)만 올릴 수 있어요.", 400);
    upload = { bytes, mime: kind.mime, ext: kind.ext };
  }
  if (!text && !upload) return fail("글을 붙여넣거나 PDF·사진을 골라주세요.", 400);

  // 날짜는 한 번만 정한다(파일 경로·AI에게 알려 줄 오늘). 하루 한도는 DB가 따로 센다.
  const today = kstToday();

  // 원문부터 남긴다. 글만 올렸을 때는 보관에 실패해도(마이그레이션 전 등) 직접 쓰기로 이어진다.
  // 파일을 올렸는데 보관하지 못하면 여기서 멈춘다 — 운영자가 맞춰 볼 원본이 없는 채로 보내지 않게.
  let noticeId: string | null = null;
  const warnings: string[] = [];
  if (supabaseAdmin) {
    let filePath: string | null = null;
    if (upload) {
      const path = `${today}/${crypto.randomUUID()}.${upload.ext}`;
      const { error } = await supabaseAdmin.storage
        .from("notice-files")
        .upload(path, upload.bytes, { contentType: upload.mime });
      if (error) return fail("올린 파일을 보관하지 못했어요. 잠시 뒤 다시 올리거나, 안내문 글을 붙여넣어 주세요.", 503);
      filePath = path;
    }
    const { data, error } = await supabaseAdmin
      .from("notices")
      .insert({
        created_by: uploader.userId,
        uploader_role: uploader.role,
        ...(uploader.seatId ? { school_teacher_id: uploader.seatId } : {}),
        source_text: text || null,
        file_path: filePath,
      })
      .select("id")
      .single();
    if (error) {
      // 기록이 없는 파일은 30일 삭제 작업이 못 찾는다. 바로 치운다.
      if (filePath) {
        await supabaseAdmin.storage.from("notice-files").remove([filePath]);
        return fail("올린 파일을 보관하지 못했어요. 잠시 뒤 다시 올려 주세요.", 503);
      }
      warnings.push("원문을 보관하지 못했어요. 게시가 안 되면 씨드온에 알려주세요.");
    } else noticeId = data.id;
  } else {
    warnings.push("서버 설정이 덜 돼서 지금은 보낼 수 없어요.");
  }

  // AI는 유료다. 하루(한국 시간) 한도의 한 번을 DB에서 얻은 경우에만 부른다.
  // 키가 없거나, DB를 못 읽거나, 한도를 다 썼거나, 확인이 안 되면 전부 AI 없이 직접 쓰기다.
  let ai: Awaited<ReturnType<typeof draftFromNotice>> = null;
  if (process.env.ANTHROPIC_API_KEY && supabaseAdmin) {
    const db = supabaseAdmin;
    const allowed = await claimAiSlot((limit) => db.rpc("claim_notice_ai_slot", { p_limit: limit }), DAILY_AI_DRAFT_LIMIT);
    if (allowed) {
      ai = await draftFromNotice({
        text,
        file: upload ? { base64: upload.bytes.toString("base64"), mime: upload.mime } : null,
        today,
      });
    } else {
      warnings.push("오늘 AI 초안을 쓸 수 없어요(횟수를 다 썼거나 확인하지 못했어요). 아래 칸을 직접 채우면 똑같이 보낼 수 있어요.");
    }
  }

  if (ai && noticeId && supabaseAdmin) {
    await supabaseAdmin.from("notices").update({ draft: ai.draft }).eq("id", noticeId);
  }

  return NextResponse.json({
    noticeId,
    draft: ai?.draft ?? null,
    notes: [...(ai?.notes ?? []), ...warnings],
  });
}
