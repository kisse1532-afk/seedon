/**
 * 공고(programs)를 DB 밖 파일로 복사한다. 읽기만 하고 DB는 바꾸지 않는다.
 *
 *   node scripts/backup-programs.mjs <저장소 밖 폴더> [--expect=47]
 *
 * 게시 중인 공고(status = published)만 받는다. 건수가 --expect(기본 47)와 다르면 저장은 하되 경고한다. 저장·신청 기록은 10_backup.sql이 DB 안에 복사한다.
 * 자세한 순서: supabase/manual/20261216_demo_reset/README.md
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { requireSupabase } from "./lib/env.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
if (!process.argv[2] || process.argv[2].startsWith("--")) {
  console.error("저장할 폴더를 적어 주세요: node scripts/backup-programs.mjs <저장소 밖 폴더>");
  process.exit(1);
}
const expected = Number(process.argv.find((a) => a.startsWith("--expect="))?.slice(9) ?? 47);
if (!Number.isInteger(expected) || expected < 1) {
  console.error("--expect에는 1 이상의 숫자를 적어 주세요. 예: --expect=47");
  process.exit(1);
}
const dir = resolve(process.argv[2]);
const rel = relative(root, dir);
if (!rel.startsWith("..") && !isAbsolute(rel)) {
  console.error("저장소 안에는 저장하지 않아요. 실수로 커밋될 수 있어요. 저장소 밖 폴더를 적어 주세요.");
  process.exit(1);
}

const { url, key } = requireSupabase();
const res = await fetch(`${url}/rest/v1/programs?select=*&status=eq.published&order=id`, { headers: { apikey: key, Prefer: "count=exact" } });
if (!res.ok) {
  console.error(`공고를 받지 못했어요 (HTTP ${res.status})`);
  process.exit(1);
}
const rows = await res.json();
const total = Number(res.headers.get("content-range")?.split("/")[1]);
if (!Array.isArray(rows) || rows.length === 0 || rows.length !== total) {
  console.error(`건수가 안 맞아요 (받음 ${rows.length}, 전체 ${total}). 저장하지 않았어요.`);
  process.exit(1);
}

const body = JSON.stringify(rows, null, 2);
const hash = createHash("sha256").update(body).digest("hex");
const file = join(dir, `programs-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
mkdirSync(dir, { recursive: true });
writeFileSync(file, body, { flag: "wx" });
writeFileSync(`${file}.sha256`, hash, { flag: "wx" });
console.log(`${rows.length}건 저장했어요\n파일: ${file}\nSHA-256: ${hash}`);
if (rows.length !== expected) {
  console.error(`\n[경고] 게시 중인 공고가 ${expected}건이 아니라 ${rows.length}건이에요. 정리 키트의 다음 단계로 가지 말고 이유부터 확인해 주세요.`);
}
