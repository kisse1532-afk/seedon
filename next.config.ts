import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* 커뮤니티 자리는 「맞춤 알림」이 됐다(2026.12.16). 예전 주소로 온 사람을 새 자리로 보낸다.
     나중에 다시 쓸 수도 있는 주소라 영구 이동(308)으로 굳히지 않는다. */
  async redirects() {
    return [
      { source: "/community", destination: "/notifications", permanent: false },
      { source: "/community/:id", destination: "/notifications", permanent: false },
      { source: "/report/thanks", destination: "/tip/thanks", permanent: false },
    ];
  },
  /* 서비스워커 파일은 폰이 오래 저장해 두지 않게 한다. 고친 sw.js가 바로 퍼지도록. */
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
