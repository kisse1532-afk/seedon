/**
 * 씨드온 로고 — 2026.12.06 로드가 고른 최종 로고
 * 원본 SVG: public/brand/logo/seedon-logo-final-light.svg · -dark.svg · seedon-mark.svg
 *
 * 모양: 초록 스위치 + 흰 동그라미 + 잎 한 장. 잎 가운데 사선(잎맥)은 가늘게(1.2), 항상 흰색.
 * 빛 번짐·그림자·그라데이션은 넣지 않는다. 좌표는 원본 파일 그대로 옮겼으니
 * 눈으로 고치지 말고, 바꿀 일이 있으면 원본 SVG부터 바꾼 뒤 여기 숫자를 맞춘다.
 *
 * 글자(「씨드온」「SEEDON」)는 원본처럼 SVG <text>지만, 이 SVG를 <img>가 아니라
 * 화면 안에 바로 그리므로 페이지에 깔린 Pretendard를 그대로 쓴다
 * (<img>로 넣으면 SVG가 별도 문서라 폰마다 다른 시스템 글꼴로 나온다).
 *
 * 색은 두 벌:
 *  - dark  : 짙은 초록 띠(헤더·푸터) 위 — seedon-logo-final-dark.svg
 *  - cream : 밝은 바탕(크림·흰 카드) 위 — seedon-logo-final-light.svg
 */

type Tone = "dark" | "cream";

const TONE = {
  dark: { body: "#2FB98A", leaf: "#A5D66B", text: "#FFFFFF" },
  cream: { body: "#007A52", leaf: "#8BC34A", text: "#1F3A24" },
} as const satisfies Record<Tone, Record<string, string>>;

/** 원본 seedon-mark.svg 좌표 그대로의 그림 (스위치·동그라미·잎·잎맥). */
function MarkShapes({ tone }: { tone: Tone }) {
  const c = TONE[tone];
  return (
    <>
      <rect x="0" y="22" width="80" height="44" rx="22" fill={c.body} />
      <circle cx="58" cy="44" r="14" fill="#FFFFFF" />
      <path d="M66 22 Q66 6 82 4 Q82 20 66 22 Z" fill={c.leaf} />
      <path d="M68.5 19.5 L79 7.5" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity=".85" />
    </>
  );
}

/* 그림이 실제로 차지하는 칸: x 0..82, y 4..66 (잎 끝이 x 82, y 4). 위아래·오른쪽에 1씩 여유. */
const MARK_BOX = { x: 0, y: 3, w: 83, h: 64 };

/** 글자 없는 그림만 — 작은 자리(동그라미 배지·로그인 화면 머리 등)용 */
export function SeedonSymbol({
  tone = "cream",
  height = 24,
  className,
}: {
  tone?: Tone;
  height?: number;
  className?: string;
}) {
  const b = MARK_BOX;
  return (
    <svg
      viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`}
      height={height}
      width={(height * b.w) / b.h}
      className={className}
      role="img"
      aria-label="씨드온"
    >
      <MarkShapes tone={tone} />
    </svg>
  );
}

/* 가로 조합형의 칸 (원본 viewBox 0 0 330 92 안에서 실제로 쓰는 부분만 자른 것).
   - 그림: translate(4,6) → x 4..86, y 10..72
   - 「씨드온」: x 104부터, 글자 크기 44, 기준선 y 58 → 잉크 y 약 24..65
     Pretendard Bold로 재 보면 글자 폭이 약 128 → 오른쪽 끝 x 약 232
   - 「SEEDON」: 글자 크기 11.5, 기준선 y 82 */
const LOCKUP_W = 236;
/* 본문(globals.css)과 같은 글꼴 목록. layout.tsx가 Pretendard 웹폰트를 불러온다. */
const FONT = "'Pretendard Variable', Pretendard, -apple-system, 'Noto Sans KR', 'Malgun Gothic', sans-serif";
const LOCKUP_Y = { top: 9, bottomKo: 73, bottomEn: 84 };

/**
 * 가로 조합형 — 그림 + 「씨드온」 (+ 큰 자리에서만 「SEEDON」)
 *
 * height는 로고 전체 높이(px). 「SEEDON」은 원본 비율대로면 그림 높이의 약 1/5이라
 * 머리 띠(높이 30px 안팎)에서는 6px쯤으로 줄어 읽히지 않는다. 그래서 기본은 빼고,
 * 로고를 크게 쓰는 자리에서만 latin을 켠다.
 */
export default function Logo({
  tone = "cream",
  height = 30,
  latin = false,
  className = "",
}: {
  tone?: Tone;
  height?: number;
  latin?: boolean;
  className?: string;
}) {
  const c = TONE[tone];
  const vbH = (latin ? LOCKUP_Y.bottomEn : LOCKUP_Y.bottomKo) - LOCKUP_Y.top;
  return (
    <svg
      viewBox={`2 ${LOCKUP_Y.top} ${LOCKUP_W - 2} ${vbH}`}
      height={height}
      width={(height * (LOCKUP_W - 2)) / vbH}
      className={`inline-block align-middle ${className}`}
      role="img"
      aria-label="씨드온"
    >
      <g transform="translate(4,6)">
        <MarkShapes tone={tone} />
      </g>
      <text
        x="104"
        y="58"
        fontFamily={FONT}
        fontSize="44"
        fontWeight="700"
        letterSpacing="-0.5"
        fill={c.text}
      >
        씨드온
      </text>
      {latin && (
        <text
          x="106"
          y="82"
          fontFamily={FONT}
          fontSize="11.5"
          fontWeight="500"
          letterSpacing="3.2"
          fill={c.text}
          opacity=".75"
        >
          SEEDON
        </text>
      )}
    </svg>
  );
}
