"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import CategoryIcon from "@/app/_components/CategoryIcon";
import { categories, type Category } from "@/lib/data";
import { REGIONS } from "@/lib/regions";
import {
  ACCOUNT_GRADES,
  GRADES,
  deviceToAccount,
  isEmptyFilters,
  parseSavedFilters,
  type AccountSettings,
  type Grade,
} from "@/lib/program-filter";
import {
  VALID,
  copyToDevice,
  deleteSettings,
  loadSettings,
  readDeviceFiltersRaw,
  saveSettings,
  setEduBenefit,
} from "@/lib/student-settings";
import StudentGate from "../StudentGate";

export default function AlertSettingsForm() {
  return <StudentGate>{(student) => <Form userId={student.userId} region={student.region} />}</StudentGate>;
}

const card = "space-y-5 rounded-card border border-sage-border bg-white p-5";
const chip = (on: boolean) =>
  `inline-flex items-center gap-1 rounded-full border px-3.5 py-2 text-[12.5px] font-semibold transition ${
    on ? "border-primary-deep bg-primary-deep text-white" : "border-sage-border bg-white text-body hover:border-primary"
  }`;

type Loaded = {
  settings: AccountSettings;
  /** 계정에 저장된 게 있는지 */
  saved: boolean;
  /** 이 폰의 공고 목록에서 고른 값으로 미리 채웠는지 — 채웠으면 기기에서 고른 학년 묶음 */
  fromDevice: Grade | "" | null;
};

function Form({ userId, region }: { userId: string; region: string | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // 교육급여 칸 — 선택, 기본 꺼짐. 켤 때 짧은 동의를 한 번 더 받는다.
  const [edu, setEdu] = useState(false);
  const [eduAsk, setEduAsk] = useState(false);
  const [eduMessage, setEduMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadSettings(userId)
      .then((s) => {
        if (!alive) return;
        if (s) {
          setEdu(s.eduBenefit);
          return setLoaded({ settings: { grade: s.grade, sido: s.sido, interests: s.interests }, saved: true, fromDevice: null });
        }
        // 처음이면 이 폰의 공고 목록에서 고른 값을, 그것도 없으면 가입할 때 적은 시·도를 미리 채운다.
        // 「저장」을 눌러야 저장된다.
        const device = parseSavedFilters(readDeviceFiltersRaw(), VALID);
        if (!isEmptyFilters(device)) {
          return setLoaded({ settings: deviceToAccount(device), saved: false, fromDevice: device.grade });
        }
        const sido = region && VALID.regions.includes(region) ? region : null;
        setLoaded({ settings: { grade: null, sido, interests: [] }, saved: false, fromDevice: null });
      })
      .catch(() => alive && setLoadFailed(true));
    return () => {
      alive = false;
    };
  }, [userId, region]);

  if (loadFailed) {
    return (
      <p className="py-16 text-center text-sm leading-relaxed text-ink-60">
        맞춤 설정은 아직 준비 중이에요.
        <br />
        <Link href="/programs" className="font-semibold text-primary-deep hover:underline">
          공고 목록
        </Link>
        에서 학년·지역으로 골라 볼 수 있어요.
      </p>
    );
  }
  if (!loaded) return <p className="py-16 text-center text-sm text-ink-60">불러오고 있어요…</p>;

  const s = loaded.settings;
  const change = (patch: Partial<AccountSettings>) => {
    setLoaded({ ...loaded, settings: { ...s, ...patch } });
    setMessage(null);
    setConfirmDelete(false);
  };
  const toggleInterest = (c: Category) =>
    change({ interests: s.interests.includes(c) ? s.interests.filter((x) => x !== c) : [...s.interests, c] });

  async function save() {
    if (!s.grade) return setMessage("학년을 골라주세요.");
    setBusy(true);
    const ok = await saveSettings(userId, s);
    setBusy(false);
    if (!ok) return setMessage("저장하지 못했어요. 잠시 뒤 다시 눌러주세요.");
    copyToDevice(s);
    setLoaded({ settings: s, saved: true, fromDevice: null });
    setMessage("saved");
  }

  async function remove() {
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    const ok = await deleteSettings(userId);
    setBusy(false);
    setConfirmDelete(false);
    if (!ok) return setMessage("지우지 못했어요. 잠시 뒤 다시 눌러주세요.");
    setLoaded({ settings: { grade: null, sido: null, interests: [] }, saved: false, fromDevice: null });
    setEdu(false);
    setEduMessage(null);
    setMessage("지웠어요. 이 폰의 공고 목록에서 고른 조건은 그대로예요.");
  }

  async function changeEdu(on: boolean) {
    setBusy(true);
    const ok = await setEduBenefit(userId, on);
    setBusy(false);
    setEduAsk(false);
    if (!ok) return setEduMessage("바꾸지 못했어요. 잠시 뒤 다시 눌러주세요.");
    setEdu(on);
    if (loaded && !loaded.saved) setLoaded({ ...loaded, saved: true });
    setEduMessage(on ? "켰어요. 언제든 끌 수 있어요." : "껐어요. 저장했던 선택도 바로 지웠어요.");
  }

  const deviceGroup = loaded.fromDevice ? GRADES.find((g) => g.value === loaded.fromDevice)?.label : null;

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="space-y-1">
        <Link href="/alerts" className="text-[13px] font-medium text-meta hover:text-ink">
          ← 나에게 맞는 공고
        </Link>
        <h1 className="text-lg font-extrabold tracking-tight text-ink">맞춤 설정</h1>
        <p className="text-[13px] leading-relaxed text-ink-60">
          {/* 처음 온 학생에게는 「학년만 고르면 된다」를 먼저 말한다. 칸이 많아 보여서 그냥 나가는 일을 줄인다. */}
          {loaded.saved
            ? "고른 것에 맞는 공고를 골라 보여드려요. 계정에 저장해서 폰이 바뀌어도 그대로예요. 나만 볼 수 있어요."
            : "학년만 골라도 돼요. 사는 곳·관심 분야는 골라도 되고 안 골라도 돼요. 계정에 저장해서 폰이 바뀌어도 그대로고, 나만 볼 수 있어요."}
        </p>
      </div>

      {loaded.fromDevice !== null && (
        <p className="rounded-xl bg-mint px-4 py-3 text-[13px] leading-relaxed text-primary-deep">
          이 폰의 공고 목록에서 고른 조건을 미리 채워 뒀어요. 「저장」을 눌러야 계정에 저장돼요.
          {deviceGroup && loaded.fromDevice !== "out" && ` 「${deviceGroup}」으로 골랐었는데, 몇 학년인지 골라 주세요.`}
        </p>
      )}

      <div className={card}>
        <fieldset className="space-y-2">
          <legend className="text-sm font-bold text-ink">학년</legend>
          <div className="flex flex-wrap gap-1.5">
            {ACCOUNT_GRADES.map((g) => (
              <button
                type="button"
                key={g.value}
                aria-pressed={s.grade === g.value}
                onClick={() => change({ grade: g.value })}
                className={chip(s.grade === g.value)}
              >
                {g.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block space-y-2">
          <span className="text-sm font-bold text-ink">사는 곳</span>
          <select
            value={s.sido ?? ""}
            onChange={(e) => change({ sido: e.target.value || null })}
            className="w-full rounded-control border border-sage-border bg-white px-3 py-2.5 text-sm text-body focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          >
            <option value="">안 고를래요 (지역 안 가리기)</option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <span className="block text-xs text-meta">시·도까지만 받아요. 동네나 주소는 안 받아요.</span>
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm font-bold text-ink">
            관심 분야 <span className="font-normal text-meta">· 여러 개 골라도 돼요</span>
          </legend>
          <p className="text-xs text-meta">하나도 안 고르면 모든 분야를 보여드려요.</p>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => {
              const on = s.interests.includes(c.slug);
              return (
                <button type="button" key={c.slug} aria-pressed={on} onClick={() => toggleInterest(c.slug)} className={chip(on)}>
                  <CategoryIcon slug={c.slug} className="h-3.5 w-3.5" />
                  {c.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-2 border-t border-sage-line pt-4">
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="w-full rounded-full bg-primary-deep py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            계정에 저장
          </button>
          <p className="text-center text-[11.5px] leading-relaxed text-meta">
            저장하면 이 폰의 공고 목록 거르기도 같은 조건으로 맞춰요.
          </p>
          {message === "saved" ? (
            // 저장 다음에 할 일은 하나뿐이라 작은 글씨 링크 대신 버튼으로 둔다 (2026-12-08 한 흐름).
            <div role="status" className="space-y-2 pt-1 text-center">
              <p className="text-sm font-semibold text-primary-deep">저장했어요.</p>
              <Link
                href="/alerts"
                className="block w-full rounded-full border-[1.5px] border-primary-deep bg-white py-3 text-sm font-bold text-primary-deep transition hover:bg-mint"
              >
                나에게 맞는 공고 보기 →
              </Link>
            </div>
          ) : (
            message && (
              <p role="status" className="text-center text-sm text-primary-deep">
                {message}
              </p>
            )
          )}
        </div>
      </div>

      {/* 선택 칸, 기본 꺼짐(로드 결정 2026.11.28·12.06). 위 「계정에 저장」과 묶지 않고,
          켤 때는 짧은 동의를 한 번 더 받고, 끄면 그 자리에서 지운다. */}
      <div className="space-y-3 rounded-card border border-sage-border bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-ink">
              교육급여 받고 있어요 <span className="font-normal text-meta">· 선택</span>
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-60">
              교육급여는 나라가 학생에게 학용품비 같은 걸 주는 제도예요. 받고 있다면 켜 보세요. 교육급여 받는 학생을
              먼저 뽑는 공고를 「나에게 맞는 공고」 위쪽에 보여드려요. 안 켜도 모든 기능을 똑같이 쓸 수 있어요.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={edu}
            aria-label="교육급여 받고 있어요"
            disabled={busy}
            onClick={() => (edu ? changeEdu(false) : setEduAsk(true))}
            className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition disabled:opacity-50 ${
              edu ? "justify-end bg-primary-deep" : "justify-start bg-sage-border"
            }`}
          >
            <span className="h-5 w-5 rounded-full bg-white" />
          </button>
        </div>

        {eduAsk && !edu && (
          <div className="space-y-3 rounded-xl bg-sage px-4 py-3.5 text-[12.5px] leading-relaxed text-body">
            <p className="font-bold text-ink">켜기 전에 확인해 주세요</p>
            <ul className="list-disc space-y-1 pl-4">
              <li>&lsquo;켰다&rsquo;는 것과 켠 시각만 저장해요. 서류나 증명은 받지 않아요.</li>
              <li>나만 볼 수 있어요. 선생님·다른 학생·기관에게 보이지 않고, 알림이나 잠금화면에도 나오지 않아요.</li>
              <li>공고 순서를 바꾸는 데만 써요. 끄면 바로 지워요.</li>
            </ul>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => changeEdu(true)}
                disabled={busy}
                className="flex-1 rounded-full bg-primary-deep py-2.5 text-xs font-bold text-white disabled:opacity-50"
              >
                동의하고 켜기
              </button>
              <button
                type="button"
                onClick={() => setEduAsk(false)}
                className="flex-1 rounded-full border border-sage-border bg-white py-2.5 text-xs font-bold text-body"
              >
                안 켤래요
              </button>
            </div>
          </div>
        )}
        {eduMessage && (
          <p role="status" className="text-center text-sm text-primary-deep">
            {eduMessage}
          </p>
        )}
      </div>

      <div className="space-y-2 rounded-card border border-sage-border bg-white p-5 text-[12.5px] leading-relaxed text-ink-60">
        <p>
          저장하는 건 학년, 시·도, 관심 분야, 그리고 직접 켠 경우에만 교육급여 칸이에요. 선생님이나 다른 사람, 기관은
          볼 수 없어요. 소득 금액이나 증명서는 받지 않아요.
        </p>
        {loaded.saved && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="font-semibold text-seed-700 hover:underline disabled:opacity-50"
          >
            {confirmDelete ? "정말 지울까요? 한 번 더 누르면 지워요" : "내 맞춤 설정 지우기"}
          </button>
        )}
        <Link href="/privacy" className="block text-xs text-meta hover:text-body">
          개인정보 처리방침 보기
        </Link>
      </div>
    </div>
  );
}
