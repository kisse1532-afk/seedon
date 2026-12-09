import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { docsFor } from "@/lib/program-docs";
import { expiresAtFrom, isToken, linkState, parentDocKeys, setDone, type LinkState } from "@/lib/parent-request";

/**
 * 부모님 서류 부탁 링크 — 서버 쪽 (2026-12-10, 화면 1벌 시안).
 * 규칙과 흐름은 lib/parent-request.ts 맨 위.
 *
 * 꺼진 채로 들어간다: PARENT_LINK_ENABLED=1 이고 서버 키가 있을 때만 켜진다.
 * 표(supabase/migrations/20261211_parent_doc_requests.sql)를 운영 DB에 적용하기 전에는 켜지 않는다.
 */

export const parentLinkEnabled = () => process.env.PARENT_LINK_ENABLED === "1" && Boolean(supabaseAdmin);

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

const TABLE = "parent_doc_requests";

type Row = {
  id: string;
  program_id: string;
  doc_keys: string[];
  done_keys: string[];
  expires_at: string;
  revoked_at: string | null;
  manage_hash: string;
};

export type ParentLinkView = {
  state: LinkState;
  programId: string;
  docKeys: string[];
  doneKeys: string[];
  expiresAt: string;
};

/** 없는 링크면 "missing", 읽다가 실패하면 "error" — 학생 폰이 둘을 구분해야 링크를 함부로 잊지 않는다 */
async function lookup(token: string): Promise<Row | "missing" | "error"> {
  if (!parentLinkEnabled()) return "error";
  if (!isToken(token)) return "missing";
  const { data, error } = await supabaseAdmin!
    .from(TABLE)
    .select("id, program_id, doc_keys, done_keys, expires_at, revoked_at, manage_hash")
    .eq("token_hash", sha256(token))
    .maybeSingle();
  if (error) return "error";
  return data ? (data as Row) : "missing";
}

async function rowByToken(token: string): Promise<Row | null> {
  const r = await lookup(token);
  return typeof r === "string" ? null : r;
}

const toView = (r: Row): ParentLinkView => ({
  state: linkState(r, new Date()),
  programId: r.program_id,
  docKeys: r.doc_keys,
  doneKeys: r.done_keys,
  expiresAt: r.expires_at,
});

/** 학생이 부탁 링크를 만든다. 부모님 서류가 없는 공고면 null */
export async function createParentLink(programId: string): Promise<{ token: string; manage: string; expiresAt: string } | null> {
  if (!parentLinkEnabled()) return null;
  const docs = docsFor(programId);
  const keys = docs ? parentDocKeys(docs.items) : [];
  if (keys.length === 0) return null;
  const token = newToken();
  const manage = newToken();
  const expiresAt = expiresAtFrom(new Date());
  const { error } = await supabaseAdmin!.from(TABLE).insert({
    token_hash: sha256(token),
    manage_hash: sha256(manage),
    program_id: programId,
    doc_keys: keys,
    expires_at: expiresAt,
  });
  if (error) return null;
  return { token, manage, expiresAt };
}

/** 부모님 화면이 읽는다 (링크 글자만 있으면 된다) */
export async function readParentLink(token: string): Promise<ParentLinkView | null> {
  const r = await rowByToken(token);
  return r ? toView(r) : null;
}

/** 학생 폰이 읽는다 — 관리 글자가 맞아야 한다. 표에 없으면(지워졌으면) "missing", 못 읽었으면 null */
export async function readOwnParentLink(token: string, manage: string): Promise<ParentLinkView | "missing" | null> {
  if (!isToken(manage)) return "missing";
  const r = await lookup(token);
  if (r === "error") return null;
  if (r === "missing" || r.manage_hash !== sha256(manage)) return "missing";
  return toView(r);
}

/** 학생이 링크를 끈다. 바로 부모님 화면이 「끝난 링크」로 바뀐다. 이미 지워진 링크면 끈 것으로 본다 */
export async function revokeParentLink(token: string, manage: string): Promise<boolean> {
  if (!isToken(manage)) return false;
  const r = await lookup(token);
  if (r === "missing") return true;
  if (r === "error" || r.manage_hash !== sha256(manage)) return false;
  if (r.revoked_at) return true;
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin!
    .from(TABLE)
    .update({ revoked_at: now, updated_at: now })
    .eq("id", r.id)
    .is("revoked_at", null);
  return !error;
}

/** 부모님이 서류 하나를 「다 했어요」로 표시하거나 되돌린다. 열린 링크에서만 */
export async function setParentDone(token: string, key: string, on: boolean): Promise<string[] | null> {
  const r = await rowByToken(token);
  if (!r || linkState(r, new Date()) !== "active" || !r.doc_keys.includes(key)) return null;
  const next = setDone(r.done_keys, r.doc_keys, key, on);
  const { error } = await supabaseAdmin!
    .from(TABLE)
    .update({ done_keys: next, updated_at: new Date().toISOString() })
    .eq("id", r.id)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString());
  return error ? null : next;
}

/** 끝난 링크 지우기 (하루 한 번) */
export async function purgeParentLinks(): Promise<number | null> {
  if (!parentLinkEnabled()) return null;
  const { data, error } = await supabaseAdmin!.rpc("purge_parent_doc_requests");
  return error ? null : (data as number);
}
