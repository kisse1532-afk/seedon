// AI 초안 하루 한도: 확인하지 못했으면 AI를 부르지 않는다 (PR #133 검사 P1)
//   node --test scripts/test-ai-slot.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import "./lib/ts-alias.mjs";
const { claimAiSlot } = await import("@/lib/alerts/ai-slot");
const { DAILY_AI_DRAFT_LIMIT } = await import("@/lib/alerts/notice");

test("DB가 true를 줄 때만 AI를 부른다", async () => {
  assert.equal(await claimAiSlot(async () => ({ data: true, error: null }), 30), true);
});
test("한도를 다 썼다(false)면 부르지 않는다", async () => {
  assert.equal(await claimAiSlot(async () => ({ data: false, error: null }), 30), false);
});
test("함수가 없거나(마이그레이션 전) 오류면 부르지 않는다", async () => {
  assert.equal(await claimAiSlot(async () => ({ data: null, error: { message: "function not found" } }), 30), false);
});
test("애매한 응답(null·문자열·1)이면 부르지 않는다", async () => {
  for (const data of [null, undefined, "true", 1, {}]) {
    assert.equal(await claimAiSlot(async () => ({ data, error: null }), 30), false);
  }
});
test("연결이 끊겨 예외가 나도 부르지 않는다", async () => {
  assert.equal(await claimAiSlot(async () => { throw new Error("network"); }, 30), false);
});
test("한도 값(30)을 그대로 DB에 넘긴다", async () => {
  let seen;
  await claimAiSlot(async (n) => { seen = n; return { data: true, error: null }; }, DAILY_AI_DRAFT_LIMIT);
  assert.equal(seen, 30);
});
test("하루 한도는 30번이다", () => assert.equal(DAILY_AI_DRAFT_LIMIT, 30));
test("마이그레이션이 한 문장으로 세고 서비스 키에게만 연다", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../supabase/migrations/20261210_teacher_notices.sql", import.meta.url), "utf8");
  assert.match(sql, /on conflict \(day\) do update set used = u\.used \+ 1\s+where u\.used < p_limit/);
  assert.match(sql, /Asia\/Seoul/);
  assert.match(sql, /revoke all on function public\.claim_notice_ai_slot\(integer\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.claim_notice_ai_slot\(integer\) to service_role/);
});
