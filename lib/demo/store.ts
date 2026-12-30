"use client";

/**
 * 시연 상태를 이 브라우저에만 저장한다. 서버로 보내지 않는다.
 * 같은 탭은 listeners, 다른 탭은 브라우저의 storage 이벤트로 바로 따라온다.
 */
import { useSyncExternalStore } from "react";
import { freshState, parseState, reduce, sceneState, type DemoAction, type DemoState, type SceneId } from "@/lib/demo/state";

export const STORE_KEY = "seedon_demo_v2";
const MASTER_KEY = "seedon_demo_v2_master";

const listeners = new Set<() => void>();
/** 저장이 막힌 브라우저(사생활 보호 등)에서는 여기에만 둔다 */
const memory = new Map<string, string>();
let blocked = false;

function read(key: string): string | null {
  if (!blocked) {
    try {
      return localStorage.getItem(key);
    } catch {
      blocked = true;
    }
  }
  return memory.get(key) ?? null;
}
function write(key: string, value: string) {
  memory.set(key, value);
  if (blocked) return;
  try {
    localStorage.setItem(key, value);
  } catch {
    blocked = true;
  }
}
const notify = () => listeners.forEach((l) => l());
function subscribe(on: () => void) {
  listeners.add(on);
  window.addEventListener("storage", on);
  return () => {
    listeners.delete(on);
    window.removeEventListener("storage", on);
  };
}

const todayKST = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
const newSession = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("");

let cache: { raw: string; today: string; state: DemoState } | null = null;
function snapshot(): DemoState {
  const raw = read(STORE_KEY);
  const today = todayKST();
  if (cache && cache.raw === raw && cache.today === today) return cache.state;
  const state = parseState(raw, today) ?? freshState(newSession(), today);
  // 처음 왔거나 저장된 값이 깨졌으면 새 상태를 저장해 둔다
  const text = JSON.stringify(state);
  if (text !== raw) write(STORE_KEY, text);
  cache = { raw: text, today, state };
  return state;
}
function save(state: DemoState) {
  write(STORE_KEY, JSON.stringify(state));
  notify();
}

/** 늘 저장된 최신 값에 적용한다 — 탭 두 개를 나란히 열어도 서로 덮어쓰지 않는다 */
export const dispatch = (action: DemoAction) => save(reduce(snapshot(), action));
export const resetDemo = () => save(freshState(newSession(), todayKST()));
export const jumpTo = (scene: SceneId) => save(sceneState(scene, snapshot().session, todayKST()));
export const setMaster = (on: boolean) => {
  write(MASTER_KEY, on ? "1" : "0");
  notify();
};

const SERVER = freshState("", "");
/** 화면이 막 열려 저장된 값을 읽기 전이면 session이 빈 글자다 */
export const useDemo = () => useSyncExternalStore(subscribe, snapshot, () => SERVER);
export const useMaster = () => useSyncExternalStore(subscribe, () => read(MASTER_KEY) === "1", () => false);
export const useStorageBlocked = () => useSyncExternalStore(subscribe, () => blocked, () => false);
