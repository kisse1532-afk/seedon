import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
