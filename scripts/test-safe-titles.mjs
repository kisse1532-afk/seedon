// 공고 이름 가리기 시험 — `node --test scripts/test-safe-titles.mjs` (lib/safe-titles.ts)
//  알림함(#122)·「내 신청」 진행판(#124)이 같이 쓰는 허용 목록
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  HIDDEN_BY_DECISION,
  SAFE_TITLES,
  displayTitle,
  neutralTitle,
  safeTitle,
} from "../lib/safe-titles.ts";

test("허용 목록의 공고는 id와 이름이 둘 다 같을 때만 이름이 보인다", () => {
  assert.equal(safeTitle({ id: "career-01", title: "꿈길 진로체험" }), "꿈길 진로체험");
  assert.equal(safeTitle({ id: "career-01", title: "꿈길 진로체험 (바뀐 이름)" }), null);
  assert.equal(safeTitle({ id: "career-99", title: "꿈길 진로체험" }), null);
});

test("목록에 없는 공고는 숨긴다 — 새 공고도 안전한 쪽", () => {
  assert.equal(safeTitle({ id: "housing-01", title: "청소년쉼터" }), null);
  assert.equal(safeTitle({ id: "new-01", title: "아무 공고" }), null);
});

test("판단이 갈린 3개는 숨김(12/07 결정)", () => {
  for (const id of HIDDEN_BY_DECISION) assert.ok(!(id in SAFE_TITLES), id);
  assert.equal(safeTitle({ id: "living-01", title: "청소년 방과후아카데미" }), null);
  assert.equal(safeTitle({ id: "samsung-dreamclass-01", title: "삼성드림클래스" }), null);
  assert.equal(safeTitle({ id: "edu-mentor-01", title: "대학생청소년교육지원사업" }), null);
});

test("허용 목록 이름에 사정이 드러나는 말이 없다", () => {
  for (const [id, title] of Object.entries(SAFE_TITLES)) {
    assert.equal(safeTitle({ id, title }), title, `${id}: ${title}`);
  }
});

test("중립 문구: 주거·생활비·상담 분류는 안 붙인다", () => {
  assert.equal(neutralTitle("applied"), "신청한 공고");
  assert.equal(neutralTitle("saved", "contest"), "저장한 공모전·대회 공고");
  assert.equal(neutralTitle("saved", "housing"), "저장한 공고");
  assert.equal(neutralTitle("tracking", "living"), "챙기는 공고");
  assert.equal(displayTitle({ id: "edu-01", title: "교육급여", category: "education" }, "saved"), "저장한 교육 공고");
});

test("「내 신청」 진행판은 공고 이름을 바로 그리지 않는다", () => {
  const src = readFileSync(new URL("../app/mypage/applications/page.tsx", import.meta.url), "utf8");
  assert.ok(!/\{p\.title\}/.test(src), "p.title을 그대로 그림");
  assert.ok(src.includes("displayTitle("));
});

test("알림함(lib/deadline-alerts.ts)과 「내 신청」이 같은 허용 목록을 쓴다", async () => {
  const alerts = await import("../lib/deadline-alerts.ts");
  assert.deepEqual({ ...alerts.SAFE_TITLES }, { ...SAFE_TITLES });
  for (const id of HIDDEN_BY_DECISION) assert.ok(!(id in alerts.SAFE_TITLES), id);
});
