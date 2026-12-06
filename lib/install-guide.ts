/**
 * 「홈 화면에 추가하는 법」 안내에서, 지금 이 폰·브라우저가 어떤 경우인지 가려낸다.
 * 화면은 app/install/InstallGuide.tsx. 시험은 scripts/test-install-guide.mjs.
 *
 * 브라우저가 알려 주는 이름표(userAgent)만 본다. 이름·연락처 같은 건 보지 않는다.
 *
 * 왜 카카오톡을 따로 가리나: 선생님이 링크를 보내는 길은 대개 카카오톡이다.
 * 카카오톡 안에서 열린 화면에는 「홈 화면에 추가」 메뉴가 없어서, 먼저
 * 사파리·크롬으로 옮겨 열어야 한다(앱 만들기 회의 정리, 2026.12.06 — 추정, 실기기 확인 필요).
 */
export type InstallEnv =
  | "installed" // 이미 홈 화면에서 열었음
  | "kakao" // 카카오톡 안
  | "inapp" // 인스타·페이스북·네이버 앱 같은 다른 앱 안
  | "ios-safari"
  | "ios-other" // 아이폰인데 사파리가 아닌 브라우저(크롬 등)
  | "android"
  | "desktop";

export function detectInstallEnv(ua: string, standalone = false, maxTouchPoints = 0): InstallEnv {
  if (standalone) return "installed";
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (/Instagram|FBAN|FBAV|NAVER\(inapp|DaumApps|Line\/|Everytime|BAND\//i.test(ua)) return "inapp";

  // 아이패드는 이름표에 맥이라고 적어 보낸다. 손가락으로 만지는 맥은 없으니 그걸로 가린다.
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  if (ios) {
    // 아이폰의 다른 브라우저는 이름표에 자기 이름을 붙인다(CriOS=크롬, FxiOS=파이어폭스, EdgiOS=엣지)
    if (/CriOS|FxiOS|EdgiOS|OPiOS|Whale/i.test(ua)) return "ios-other";
    return /Safari/i.test(ua) ? "ios-safari" : "ios-other";
  }
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/** 카카오톡 안에서 이 주소를 폰의 기본 브라우저로 여는 주소. 카카오톡이 제공하는 방식이다. */
export function kakaoOpenExternalUrl(pageUrl: string) {
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(pageUrl)}`;
}
