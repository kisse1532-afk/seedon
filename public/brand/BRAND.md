# 씨드온(SeedOn) 브랜드 에셋 v1.0

## 최종 로고 (2026.12.06 로드 결정)
- `logo/seedon-logo-final-light.svg` — 밝은 바탕용 (글자 #1F3A24, 스위치 #007A52, 잎 #8BC34A)
- `logo/seedon-logo-final-dark.svg` — 짙은 초록 띠용 (글자 흰색, 스위치 #2FB98A, 잎 #A5D66B)
- `logo/seedon-mark.svg` — 글자 없는 그림. 앱 아이콘은 이걸로 만든다(`scripts/make-app-icons.mjs`, 숲 초록 #1F3A24 바탕)
- 잎맥(잎 가운데 사선)은 가늘게(1.2), 항상 흰색. 빛 번짐·그림자·그라데이션 없음
- 화면 안 로고는 `app/_components/Logo.tsx`가 이 좌표 그대로 그린다
- 아래 v1.0 로고 세트(`seedon-symbol*`, `seedon-horizontal*`)는 옛 판이다. 카톡 공유 카드(og 이미지, lib/og-card.tsx)는 크림 바탕 + light 로고

## 폴더
- `logo/` — SVG 로고 세트
- `tokens.css` / `tokens.json` — 컬러·타입·라운드 토큰
- `favicon.png`, `app-icon-512.png` — 래스터 아이콘

## 컬러
| 역할 | HEX | 용도 |
| --- | --- | --- |
| Primary | #2BBE8C | 로고 토글, 활성 상태, 면 채움 |
| Primary Deep | #17916A | 텍스트·링크·버튼 배경 |
| Sprout | #72CF5E | 로고 잎, 성장 지표 |
| CTA | #FFAE6B | 신청·전환 버튼 (화면당 1개) |
| Cream | #FAF6EE | 기본 배경 |
| Mint | #E6F8EF | 카드·강조 면 |
| Border | #E7DFD0 | 구분선·테두리 |
| Ink 100 | #487A4E | 제목 |
| Ink 60 | #7B8C72 | 보조 텍스트 |
| Body | #576351 | 본문 |
| Meta | #9DAC92 | 캡션·메타 |

다크 배경: Primary #5FDDA8 / Sprout #8FDC6A / Surface #37562F

## 로고 규칙
- 클리어스페이스: 상하좌우로 심볼 높이의 0.5배 이상
- 최소 크기: 심볼 단독 14px, 가로 조합형 96px
- 노브(가운데 원)는 **항상 배경색과 동일**하게 채웁니다
- 금지: 그라데이션, 회전, 비율 왜곡, CTA 색 위 배치

## 타이포그래피
Pretendard. Display 44/700, Title 28/700, Subtitle 18/600, Body 16/1.75, Caption 13/600.

## 주의
가로 조합형 SVG의 글자는 텍스트 요소입니다. Pretendard가 없는 환경에서는 대체 폰트로 렌더링되니, 인쇄·외부 배포용은 아웃라인 변환 후 사용하세요.

## 잎 간격 (2026.08.16 로드 결정 — B안)

원본 심볼은 잎 끝이 토글 모서리에 닿아 있다. 큰 크기에서는 "새싹이 스위치에서
돋아난" 느낌이지만, **작게 줄이면 둘이 뭉쳐서 겹쳐 보인다.** 카톡 링크 미리보기
카드(1200px 그림이 370px로 줄어듦)에서 실제로 그렇게 보였고, 로드가 세 번 지적했다.

그래서 화면에 쓰는 심볼은 **잎을 위·오른쪽으로 3만큼 띄운다**(`translate(3,-3)`).
viewBox도 `0 -3 99 67`로 넓혀 잎이 잘리지 않게 한다.

적용된 곳 — **한쪽만 바꾸면 앱과 카드가 어긋난다. 같이 고칠 것:**
- `app/_components/Logo.tsx` (앱 안 모든 화면)
- `app/opengraph-image.tsx` (카톡·SNS 미리보기)

`public/brand/logo/*.svg` 원본 파일은 그대로 둔다 — 인쇄물·피칭덱처럼 크게 쓰는
곳에서는 원본 간격이 맞다.
