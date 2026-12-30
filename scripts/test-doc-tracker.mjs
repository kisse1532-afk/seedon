// 서류 체크리스트·「내 신청」 진행판 시험 — `node --test scripts/test-doc-tracker.mjs`
//  (lib/program-docs.ts, lib/tracker-local.ts)
//  - 서류 문구가 규칙을 지키는지: 금지어 0, 「~해요」 말투, 링크는 https, 키가 겹치지 않음
//  - 진행 기록이 이상한 값에도 깨지지 않는지, 단계 짐작이 맞는지, 지우기가 되는지
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PROGRAM_DOCS, WHO_LABEL, countChecked, docsFor } from "../lib/program-docs.ts";
import {
  STAGES,
  STAGE_LABEL,
  effectiveStage,
  parseTracker,
  removeEntry,
  setStage,
  toggleDoc,
  trackerProgramIds,
} from "../lib/tracker-local.ts";

// 집안 사정이 드러나는 말·낙인 문구 (CLAUDE.md 절대규칙 1·3, 작업 지시 「금지어 0」)
const BANNED = [
  "저소득", "지원대상자", "취약계층", "결손", "차상위", "수급", "교육급여", "소득", "기초생활",
  "한부모", "중위", "가구원", "산정", "선정", "합니다", "됩니다", "업로드",
];

const allDocText = () => {
  const out = [...Object.values(STAGE_LABEL), ...Object.values(WHO_LABEL)];
  for (const d of Object.values(PROGRAM_DOCS)) {
    if (d.note) out.push(d.note);
    for (const i of d.items) out.push(i.name, i.how, i.when ?? "", ...(i.links ?? []).map((l) => l.label));
  }
  return out;
};

test("서류 문구에 금지어가 없다", () => {
  for (const s of allDocText()) for (const w of BANNED) assert.ok(!s.includes(w), `「${w}」: ${s}`);
});

test("새 화면 문구에도 금지어가 없다", () => {
  for (const f of [
    "app/apply/[programId]/DocChecklist.tsx",
    "app/apply/[programId]/EcertSources.tsx",
    "app/mypage/applications/page.tsx",
  ]) {
    // 주석은 빼고 화면에 나가는 글만 본다
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "")
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    for (const w of BANNED) assert.ok(!src.includes(w), `${f}에 「${w}」`);
    assert.ok(!/type=["']file["']/.test(src), `${f}에 파일 올리기 칸이 있으면 안 돼요`);
  }
});

test("안내 문장은 「~요」로 끝난다", () => {
  for (const d of Object.values(PROGRAM_DOCS)) {
    for (const i of d.items) assert.match(i.how.trim(), /요[.!]?$/, i.how);
    if (d.note) assert.match(d.note.trim(), /요[.!]?$/);
  }
});

test("공고마다 서류 키가 겹치지 않고, 누가 준비하는지가 있고, 링크는 https", () => {
  for (const [id, d] of Object.entries(PROGRAM_DOCS)) {
    assert.ok(d.items.length > 0, id);
    const keys = d.items.map((i) => i.key);
    assert.equal(new Set(keys).size, keys.length, `${id} 키 겹침`);
    for (const i of d.items) {
      assert.ok(i.who.length > 0, `${id}/${i.key} 누가`);
      for (const l of i.links ?? []) assert.match(l.href, /^https:\/\//, `${id}/${i.key} ${l.href}`);
    }
  }
});

test("근거 없는 공고는 서류 칸이 없다", () => {
  assert.equal(docsFor("없는-공고"), undefined);
  assert.equal(docsFor("edu-01"), undefined); // 공고 문구에 서류 이름이 없어 넣지 않았다
  assert.ok(docsFor("gg-youth-scholar-01"));
});

test("서류 수 세기: 표에 없는 키·겹친 키는 세지 않는다", () => {
  assert.deepEqual(countChecked("gg-youth-scholar-01", ["form", "form", "old-key"]), { done: 1, total: 5 });
  assert.deepEqual(countChecked("없는-공고", ["form"]), { done: 0, total: 0 });
});

test("저장된 기록이 이상해도 깨지지 않는다", () => {
  assert.deepEqual(parseTracker(null), {});
  assert.deepEqual(parseTracker("{망가진"), {});
  assert.deepEqual(parseTracker("[1,2]"), {});
  const t = parseTracker(
    JSON.stringify({
      a: { stage: "sent", docs: ["x", "x", 3, ""], at: "2026-12-06T00:00:00.000Z" },
      b: { stage: "날아감", docs: "x" },
      "": { docs: [] },
      c: null,
    })
  );
  assert.deepEqual(Object.keys(t).sort(), ["a", "b"]);
  assert.equal(t.a.stage, "sent");
  assert.deepEqual(t.a.docs, ["x"]);
  assert.equal(t.b.stage, undefined);
  assert.deepEqual(t.b.docs, []);
});

test("단계 짐작: 고른 게 먼저, 그다음 신청했어요, 서류 체크", () => {
  assert.equal(effectiveStage(undefined, false), "prep");
  assert.equal(effectiveStage(undefined, true), "sent");
  assert.equal(effectiveStage({ docs: ["a"], at: "" }, false), "docs");
  assert.equal(effectiveStage({ docs: ["a"], at: "" }, true), "sent");
  assert.equal(effectiveStage({ stage: "missed", docs: [], at: "" }, true), "missed");
});

test("서류 체크 켜고 끄기·단계 고르기·지우기", () => {
  const now = "2026-12-06T12:00:00.000Z";
  let t = toggleDoc({}, "p", "form", now);
  assert.deepEqual(t.p.docs, ["form"]);
  t = setStage(t, "p", "waiting", now);
  assert.equal(t.p.stage, "waiting");
  assert.deepEqual(t.p.docs, ["form"]);
  t = toggleDoc(t, "p", "form", now);
  assert.deepEqual(t.p.docs, []);
  assert.deepEqual(removeEntry(t, "p"), {});
  assert.equal(removeEntry(t, "없음"), t);
});

test("진행판 공고 목록: 신청했어요 → 저장 → 기록 순, 겹치면 한 번", () => {
  const t = { c: { docs: [], at: "" }, a: { docs: [], at: "" } };
  assert.deepEqual(trackerProgramIds(["a"], ["b", "a"], t), ["a", "b", "c"]);
  assert.deepEqual(trackerProgramIds([], [], {}), []);
});

test("단계는 여섯 가지이고 이름이 다 있다", () => {
  assert.equal(STAGES.length, 6);
  for (const s of STAGES) assert.ok(STAGE_LABEL[s]);
});

test("상상장학 서류가 재단 2026년 공고의 필수 서류와 맞다", () => {
  const d = docsFor("ktng-sangsang-01");
  assert.deepEqual(
    d.items.map((i) => i.name),
    ["학생 지원서", "멘토교사 추천서", "재학증명서", "가족관계증명서(상세)", "복지자격 증빙"]
  );
  // 해마다 같다고 단정하지 않는다
  assert.match(d.note, /2026년 공고/);
  assert.match(d.note, /새 공고를 꼭 확인해요/);
});
