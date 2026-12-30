import type { MetadataRoute } from "next";

/**
 * 검색엔진에게 "어디는 봐도 되고 어디는 보면 안 되는지" 알려주는 파일.
 *
 * 관리자 화면과 로그인 흐름은 막는다. 관리자 화면에는 청소년의 이름·연락처가
 * 뜨고(서버 키가 있을 때), 로그인 중간 화면들은 검색에 걸려봤자 뜬금없는
 * 곳에 떨어뜨릴 뿐이다. 선생님용 시연(/demo/)도 실제 공고가 아니라 막는다.
 * 부모님 서류 부탁 링크(/parent/…)는 아이가 보낸 사람만 여는 곳이라 막는다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/admin/", "/login/", "/api/", "/demo/", "/parent/"],
    },
    sitemap: "https://seedon.vercel.app/sitemap.xml",
  };
}
