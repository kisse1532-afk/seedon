import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isAdmin } from "@/lib/admin-auth";

import { teacherSession } from "@/lib/pilot/server";

/** seatId: 학교 초대 코드로 들어온 선생님 자리(/teacher). 씨드온 계정이 없어 userId가 비어 있다 */
export type Uploader =
  | { role: "operator"; userId: null; seatId: null }
  | { role: "teacher"; userId: string; seatId: null }
  | { role: "teacher"; userId: null; seatId: string };

/** /teacher 안의 안내문 도구가 보내는 표시. 이게 있으면 같은 브라우저에 운영자로 로그인돼 있어도 선생님으로만 본다 */
export const SEAT_HEADER = "x-seedon-seat";

/**
 * 안내문을 올리고 게시할 수 있는 사람인지. 운영자이거나, 초대받은 선생님.
 *
 * 선생님 로그인은 브라우저에 있으므로 화면이 로그인 토큰을 함께 보내고,
 * 서버가 그 토큰을 Supabase에 확인한 뒤 teachers 표에서 초대 여부를 본다.
 */
export async function getUploader(request: Request): Promise<Uploader | null> {
  if (request.headers.get(SEAT_HEADER)) {
    const seat = await teacherSession();
    return seat?.mode === "live" ? { role: "teacher", userId: null, seatId: seat.id } : null;
  }
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (token && supabaseAdmin) {
    const { data } = await supabaseAdmin.auth.getUser(token);
    if (data.user) {
      const { data: teacher } = await supabaseAdmin
        .from("teachers")
        .select("user_id")
        .eq("user_id", data.user.id)
        .is("revoked_at", null)
        .maybeSingle();
      if (teacher) return { role: "teacher", userId: data.user.id, seatId: null };
    }
  }
  return (await isAdmin()) ? { role: "operator", userId: null, seatId: null } : null;
}
