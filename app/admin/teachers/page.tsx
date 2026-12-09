import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAdmin } from "@/lib/admin-auth";
import { inviteTeacher, revokeTeacher } from "./actions";

const MESSAGES: Record<string, string> = {
  ok: "초대했어요. 선생님이 로그인한 뒤 seedon.vercel.app/notices 를 열면 돼요.",
  none: "그 아이디로 가입한 계정이 없어요. 선생님이 먼저 가입해야 해요.",
  fail: "저장하지 못했어요. 서버 키와 DB 설정(마이그레이션)을 확인해주세요.",
};

export default async function TeachersPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  await requireAdmin();
  const { msg } = await searchParams;

  const { data: teachers, error } =
    supabaseAdmin
      ? await supabaseAdmin
          .from("teachers")
          .select("user_id, login_id, invited_at")
          .is("revoked_at", null)
          .order("invited_at", { ascending: false })
      : { data: null, error: null };

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Link href="/admin" className="text-sm text-neutral-400 hover:text-neutral-600">
        ← 관리자 홈
      </Link>
      <h1 className="text-lg font-bold">선생님 초대</h1>
      <p className="text-xs leading-relaxed text-neutral-500">
        초대한 선생님은 안내문을 올려 <b>씨드온에 보낼 수 있어요</b>. 보낸 안내는 관리자 첫 화면에서 운영자가 원문과 맞춰 본 뒤
        「게시」를 눌러야 학생에게 보여요. 실제로 아는 선생님의 아이디만 넣어주세요.
      </p>

      {msg && MESSAGES[msg] && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{MESSAGES[msg]}</p>
      )}

      {!supabaseAdmin ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
          서버 키(<code>SUPABASE_SERVICE_ROLE_KEY</code>)가 없어서 선생님을 초대할 수 없어요.
        </p>
      ) : (
        <>
          <form action={inviteTeacher} className="flex gap-2">
            <input
              name="login_id"
              required
              placeholder="선생님 아이디 또는 이메일"
              className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm"
            />
            <button className="rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white">초대</button>
          </form>

          <div className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white">
            {error && <p className="p-4 text-sm text-neutral-500">{MESSAGES.fail}</p>}
            {!error && !teachers?.length && <p className="p-4 text-sm text-neutral-400">아직 초대한 선생님이 없어요.</p>}
            {teachers?.map((t) => (
              <div key={t.user_id} className="flex items-center justify-between gap-3 p-4">
                <span className="truncate text-sm">{t.login_id}</span>
                <form action={revokeTeacher}>
                  <input type="hidden" name="user_id" value={t.user_id} />
                  <button className="text-xs text-neutral-400 hover:text-red-500">초대 거두기</button>
                </form>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
