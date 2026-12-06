/**
 * 카톡·문자·SNS에 링크를 붙였을 때 뜨는 미리보기 그림.
 *
 * 왜 필요한가: 청소년이 씨드온을 알게 되는 경로는 대개 "선생님이 카톡으로
 * 링크를 보내주는 것"이다. 미리보기가 없으면 주소 한 줄만 떠서, 받는 쪽에서는
 * 이게 뭔지·광고인지·눌러도 되는지 알 수 없어 안 누른다.
 *
 * 그림 파일을 따로 두지 않고 코드로 그린다. 문구를 고치면 그림이 따라오고,
 * 브랜드 색이 바뀌어도 여기 한 곳만 고치면 된다.
 *
 * 이 파일은 그리기만 한다. 실제로 내보내는 곳은 둘이다:
 *   - app/og/[v]/card.png/route.tsx  ← 카톡이 실제로 가져가는 주소
 *   - app/opengraph-image/route.tsx   ← 카톡이 예전에 기억해간 옛 주소
 */
import type { ReactElement } from "react";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = "씨드온 — 몰라서 못 받는 지원을 찾아주는 곳";

/**
 * 그림 주소에 들어가는 판 번호. **그림을 고쳤으면 이 숫자를 반드시 올릴 것.**
 *
 * 왜 주소에 번호를 넣나: 카톡은 한 번 가져간 그림을 주소 기준으로 오래 기억한다.
 * Next가 기본으로 붙여주는 `?해시`는 카톡이 무시하는 것으로 보인다 — 내용을
 * 두 번 바꾸고 카카오 캐시 초기화까지 했는데도 예전 그림이 계속 떴다
 * (2026-08-16 로드 확인). 그래서 주소의 **경로 자체**가 바뀌게 만들었다.
 * `/og/v5/card.png` → `/og/v6/card.png`가 되면 카톡에게는 처음 보는 그림이다.
 */
export const OG_VERSION = "v7";
export const OG_IMAGE_PATH = `/og/${OG_VERSION}/card.png`;

// 2026.12.06 최종 로고 — 밝은 바탕용(public/brand/logo/seedon-logo-final-light.svg) 색
const CREAM = "#FBF7EE";
const SWITCH = "#007A52";
const LEAF_GREEN = "#8BC34A";
const FOREST = "#1F3A24";

/**
 * 로고 그림 — seedon-mark.svg 좌표 그대로 (화면 안 로고 app/_components/Logo.tsx와 같다).
 *
 * 잎맥(잎 가운데 흰 사선)만 원본의 선(stroke) 대신 같은 자리·같은 굵기(1.2)의
 * 가는 사각형으로 그린다. 이 그림을 만드는 도구는 SVG stroke를 그리지 않는다
 * (2026-08-16 실측 — 두께를 바꿔도 결과가 같았다).
 * 선 (68.5,19.5)→(79,7.5)의 양옆으로 0.6씩 띄운 네 점이다.
 */
const VEIN = "M68.95 19.9L79.45 7.9L78.55 7.1L68.05 19.1Z";

/**
 * 크기. 원본 가로 조합형(viewBox 0 0 330 92)을 K배로 키운 것.
 * 그림·「씨드온」·「SEEDON」의 자리 관계는 원본 그대로다:
 *   그림 칸 x 4..87, y 9..73 · 「씨드온」 x 104, 크기 44, 기준선 y 58
 *   「SEEDON」 x 106, 크기 11.5, 기준선 y 82
 * 글자는 기준선을 직접 못 정하므로 lineHeight 1 상자의 윗변을 정하고,
 * 상자 윗변 = 기준선 − 0.92×크기(이 도구의 한글 글꼴 실측)로 잡는다.
 */
const K = 1.9;
const MARK_BOX = { x: 0, y: 3, w: 83, h: 64 };
const ASCENT = 0.92;
const LOCKUP = { top: 9, left: 4 };
const px = (u: number) => Math.round(u * K);

export function ogCard(): ReactElement {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 92px",
        background: CREAM,
      }}
    >
      {/* 로고 — seedon-logo-final-light.svg (그림 + 씨드온 + SEEDON) */}
      <div style={{ display: "flex", position: "relative", width: px(236 - LOCKUP.left), height: px(84 - LOCKUP.top) }}>
        <svg
          style={{ position: "absolute", left: 0, top: px(6 + MARK_BOX.y - LOCKUP.top) }}
          width={px(MARK_BOX.w)}
          height={px(MARK_BOX.h)}
          viewBox={`${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.w} ${MARK_BOX.h}`}
        >
          <rect x="0" y="22" width="80" height="44" rx="22" fill={SWITCH} />
          <circle cx="58" cy="44" r="14" fill="#FFFFFF" />
          <path d="M66 22 Q66 6 82 4 Q82 20 66 22 Z" fill={LEAF_GREEN} />
          <path d={VEIN} fill="#FFFFFF" fillOpacity={0.85} />
        </svg>
        <span
          style={{
            position: "absolute",
            left: px(104 - LOCKUP.left),
            top: px(58 - ASCENT * 44 - LOCKUP.top),
            fontSize: px(44),
            lineHeight: 1,
            fontWeight: 700,
            letterSpacing: -0.5 * K,
            color: FOREST,
          }}
        >
          씨드온
        </span>
        <span
          style={{
            position: "absolute",
            left: px(106 - LOCKUP.left),
            top: px(82 - ASCENT * 11.5 - LOCKUP.top),
            fontSize: px(11.5),
            lineHeight: 1,
            fontWeight: 500,
            letterSpacing: 3.2 * K,
            color: FOREST,
            opacity: 0.75,
          }}
        >
          SEEDON
        </span>
      </div>

      <div
        style={{
          display: "flex",
          fontSize: 62,
          fontWeight: 800,
          color: FOREST,
          lineHeight: 1.28,
          marginTop: 34,
          letterSpacing: "-0.02em",
        }}
      >
        몰라서 못 받는 지원,
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 62,
          fontWeight: 800,
          color: SWITCH,
          lineHeight: 1.28,
          letterSpacing: "-0.02em",
        }}
      >
        여기서 찾아보세요
      </div>

      <div style={{ display: "flex", fontSize: 30, color: "#6B6B60", marginTop: 34 }}>
        교육 · 심리상담 · 주거 · 생활비 · 진로 · 문화체험 · 공모전
      </div>
    </div>
  );
}
