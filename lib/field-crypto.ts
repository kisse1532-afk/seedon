import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * 민감한 한 칸(교육급여 본인 선택)을 저장하기 전에 잠근다 — AES-256-GCM.
 * 열쇠는 환경변수 SENSITIVE_FIELD_KEY(32바이트를 base64로)에만 있고 DB에는 없다. DB만 봐서는 값을 알 수 없다.
 *  - 계정 id를 같이 묶어서(AAD) 다른 사람 줄로 옮겨 붙이면 안 열린다.
 *  - 「켬」「끔」의 글자 수를 같게 만들어 길이로 짐작할 수 없다.
 */
function key(): Buffer | null {
  const k = Buffer.from(process.env.SENSITIVE_FIELD_KEY ?? "", "base64");
  return k.length === 32 ? k : null;
}
export const fieldCryptoReady = () => key() !== null;

export type EduState = { on: boolean; at: string | null };

export function sealEdu(userId: string, state: EduState): string {
  const k = key();
  if (!k) throw new Error("SENSITIVE_FIELD_KEY가 없어요.");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  c.setAAD(Buffer.from(`edu_benefit|${userId}`));
  const body = JSON.stringify({ on: state.on ? 1 : 0, at: state.on ? state.at : "" }).padEnd(64, " ");
  return ["v1", iv, Buffer.concat([c.update(body, "utf8"), c.final()]), c.getAuthTag()]
    .map((p) => (typeof p === "string" ? p : p.toString("base64url")))
    .join(".");
}

/** 못 열면(열쇠 다름·손댄 값) 꺼진 것으로 본다 */
export function openEdu(userId: string, sealed: string | null): EduState {
  const off: EduState = { on: false, at: null };
  const k = key();
  const [v, iv, body, tag] = (sealed ?? "").split(".");
  if (!k || v !== "v1" || !iv || !body || !tag) return off;
  try {
    const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64url"), { authTagLength: 16 });
    d.setAAD(Buffer.from(`edu_benefit|${userId}`));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    const s = JSON.parse(Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8"));
    return s.on === 1 ? { on: true, at: s.at || null } : off;
  } catch {
    return off;
  }
}
