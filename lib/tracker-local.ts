/**
 * 「내 신청」 진행판 기록 — 이 기기(브라우저)에만 저장한다. (2026-12-06, 로드 OK 2026-12-07)
 *
 * 공고마다 (1) 어디까지 했는지(단계)와 (2) 「준비했어요」를 누른 서류를 기억한다.
 * 서버로 보내지 않는다: 몇 단계까지 갔는지·붙었는지는 학생 개인 일이고, 모아 세려면
 * DB 표가 있어야 하는데 그건 로드 OK가 필요한 빨간 구역이다. 씨드온 운영자도 볼 수 없다.
 * 「신청했어요」 표시(lib/applied-local.ts)와 같은 방식이다.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */

export const TRACKER_STORAGE_KEY = "seedon_tracker_v1";
export const TRACKER_CHANGE_EVENT = "seedon-tracker-change";

/** 준비 중 → 서류 모으는 중 → 냈어요 → 결과 기다림 → 결과(붙었어요/아쉬워요) */
export const STAGES = ["prep", "docs", "sent", "waiting", "passed", "missed"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  prep: "준비 중",
  docs: "서류 모으는 중",
  sent: "냈어요",
  waiting: "결과 기다림",
  passed: "붙었어요",
  missed: "아쉬워요",
};

/** 진행 막대에 쓰는 순서. 결과 둘은 같은 마지막 칸이다. */
export const STAGE_STEP: Record<Stage, number> = { prep: 0, docs: 1, sent: 2, waiting: 3, passed: 4, missed: 4 };

export type TrackEntry = {
  /** 학생이 직접 고른 단계. 안 골랐으면 없음 → effectiveStage가 짐작한다 */
  stage?: Stage;
  /** 「준비했어요」를 누른 서류 키 */
  docs: string[];
  at: string;
};
export type Tracker = Record<string, TrackEntry>;

const isStage = (x: unknown): x is Stage => typeof x === "string" && (STAGES as readonly string[]).includes(x);

/** 저장된 글을 읽는다. 모양이 이상한 항목은 버린다(다른 버전·손으로 고친 값에도 화면이 깨지지 않게). */
export function parseTracker(raw: string | null): Tracker {
  if (!raw) return {};
  try {
    const obj: unknown = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    const out: Tracker = {};
    for (const [id, v] of Object.entries(obj as Record<string, unknown>)) {
      if (!id || id.length > 200 || !v || typeof v !== "object") continue;
      const e = v as Record<string, unknown>;
      const docs = Array.isArray(e.docs)
        ? [...new Set(e.docs.filter((k): k is string => typeof k === "string" && k.length > 0 && k.length <= 60))]
        : [];
      const at = typeof e.at === "string" && !Number.isNaN(Date.parse(e.at)) ? e.at : new Date(0).toISOString();
      const entry: TrackEntry = { docs, at };
      if (isStage(e.stage)) entry.stage = e.stage;
      out[id] = entry;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * 화면에 보일 단계. 학생이 고른 게 있으면 그대로, 없으면
 * 「신청했어요」를 눌렀으면 냈어요, 서류를 하나라도 챙겼으면 서류 모으는 중, 아니면 준비 중.
 */
export function effectiveStage(entry: TrackEntry | undefined, applied: boolean): Stage {
  if (entry?.stage) return entry.stage;
  if (applied) return "sent";
  if (entry && entry.docs.length > 0) return "docs";
  return "prep";
}

/** 서류 하나를 챙겼다/안 챙겼다로 뒤집은 뒤의 기록 */
export function toggleDoc(t: Tracker, programId: string, key: string, now: string): Tracker {
  const cur = t[programId] ?? { docs: [], at: now };
  const docs = cur.docs.includes(key) ? cur.docs.filter((k) => k !== key) : [...cur.docs, key];
  return { ...t, [programId]: { ...cur, docs, at: now } };
}

export function setStage(t: Tracker, programId: string, stage: Stage, now: string): Tracker {
  const cur = t[programId] ?? { docs: [], at: now };
  return { ...t, [programId]: { ...cur, stage, at: now } };
}

/** 한 공고의 기록을 지운다 */
export function removeEntry(t: Tracker, programId: string): Tracker {
  if (!(programId in t)) return t;
  const next = { ...t };
  delete next[programId];
  return next;
}

/** 진행판에 올릴 공고: 신청했어요·저장한 공고·기록이 있는 공고. 순서는 이 순서대로, 겹치면 한 번만. */
export function trackerProgramIds(applied: readonly string[], saved: readonly string[], t: Tracker): string[] {
  return [...new Set([...applied, ...saved, ...Object.keys(t)])];
}

/* ── 브라우저에서만 쓰는 부분 ───────────────────────── */

export function readTrackerRaw(): string | null {
  try {
    return localStorage.getItem(TRACKER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function subscribeTracker(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === TRACKER_STORAGE_KEY) onChange();
  };
  window.addEventListener(TRACKER_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(TRACKER_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** 기록을 고쳐서 저장한다. 저장에 실패하면 false (사생활 보호 모드 등) */
export function updateTrackerInBrowser(change: (t: Tracker, now: string) => Tracker): boolean {
  try {
    const next = change(parseTracker(readTrackerRaw()), new Date().toISOString());
    if (Object.keys(next).length === 0) localStorage.removeItem(TRACKER_STORAGE_KEY);
    else localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(TRACKER_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}
