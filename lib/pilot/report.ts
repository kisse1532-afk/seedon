/**
 * 기관용 1장 보고서의 숫자 규칙. 학생 한 명이 짐작되지 않게 작은 수를 가린다.
 *
 *  - 1~4는 「5명 미만」으로만 보인다. 0은 아무도 드러내지 않으므로 그대로.
 *  - 같은 묶음(이유, 결과)에서 한 칸만 가려지면 전체에서 빼서 알아낼 수 있다. 그때는 다음으로 작은 칸도 가린다.
 *  - 비율은 위·아래가 모두 5 이상일 때만 보인다.
 * 다른 파일은 타입과 말 표만 불러온다.
 */
import { NOT_YET_LABEL, NOT_YET_REASONS, type NotYetReason } from "@/lib/pilot/rules";

export const MIN_CELL = 5;
export const HIDDEN = "<5 비공개";

/** 묶음의 칸마다 보여줄 값. null이면 가린다. */
export function maskGroup(values: number[]): (number | null)[] {
  const small = (n: number) => n > 0 && n < MIN_CELL;
  const out: (number | null)[] = values.map((n) => (small(n) ? null : Math.max(0, n)));
  if (out.filter((v) => v === null).length === 1) {
    let pick = -1;
    out.forEach((v, i) => {
      if (v !== null && v > 0 && (pick < 0 || v < (out[pick] as number))) pick = i;
    });
    if (pick >= 0) out[pick] = null;
  }
  return out;
}

export const showCount = (v: number | null, unit = "건") => (v === null ? HIDDEN : `${v.toLocaleString("ko-KR")}${unit}`);

export type ReportRaw = {
  programs: number;
  alertShown: number;
  alertOpened: number;
  applied: number;
  notYet: Record<NotYetReason, number>;
  passed: number;
  missed: number;
};

export type ReportView = {
  programs: string;
  alertOpened: string;
  alertShown: string;
  openRate: string;
  applied: string;
  /** 많은 순 상위 3개. value가 null이면 막대도 안 그린다 */
  reasons: { label: string; value: number | null; share: number }[];
  results: { label: string; value: number | null }[];
};

export function buildReport(raw: ReportRaw): ReportView {
  const [opened, unopened] = maskGroup([raw.alertOpened, Math.max(0, raw.alertShown - raw.alertOpened)]);
  const rateOk = opened !== null && unopened !== null && opened >= MIN_CELL;

  const counts = NOT_YET_REASONS.map((r) => raw.notYet[r]);
  const masked = maskGroup(counts);
  const max = Math.max(1, ...masked.map((v) => v ?? 0));
  const reasons = NOT_YET_REASONS.map((r, i) => ({ label: NOT_YET_LABEL[r], value: masked[i], share: (masked[i] ?? 0) / max }))
    // 가린 칸은 뒤로. 순서로 크기를 짐작하지 못하게 원래 값으로 줄 세우지 않는다
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1))
    .filter((r) => r.value !== 0)
    .slice(0, 3);

  // 결과는 신청하고 며칠 뒤에 적으므로, 기간에 따라 결과 수가 신청 수보다 클 수 있다 → 0 아래로 안 내려간다
  const waiting = Math.max(0, raw.applied - raw.passed - raw.missed);
  const [passed, missed, wait] = maskGroup([raw.passed, raw.missed, waiting]);

  return {
    programs: showCount(raw.programs, "개"),
    alertOpened: showCount(opened),
    alertShown: showCount(raw.alertShown > 0 && raw.alertShown < MIN_CELL ? null : raw.alertShown),
    openRate: rateOk ? `${Math.round((raw.alertOpened / raw.alertShown) * 100)}%` : "숫자가 적어 비공개",
    applied: showCount(raw.applied > 0 && raw.applied < MIN_CELL ? null : raw.applied),
    reasons,
    results: [
      { label: "붙었어요", value: passed },
      { label: "아쉽게 안 됐어요", value: missed },
      { label: "결과 기다리는 중", value: wait },
    ],
  };
}

/** 시연용 예시 수치 — 실제로 잰 숫자가 아니다. 화면이 「시연용 예시 수치」 배지를 꼭 붙인다. */
export const DEMO_REPORT: ReportRaw = {
  programs: 18,
  alertShown: 240,
  alertOpened: 149,
  applied: 41,
  notYet: { docs: 21, parent: 13, time: 9, unsure: 6, other: 3 },
  passed: 12,
  missed: 8,
};
