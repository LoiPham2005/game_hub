import createNextIntlPlugin from "next-intl/plugin";

// Trỏ tới cấu hình ngôn ngữ theo từng request — xem src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Header bảo mật tĩnh, áp cho mọi response.
 *
 * Content-Security-Policy KHÔNG nằm ở đây: nó cần nonce sinh riêng theo từng
 * request nên được set trong `src/proxy.ts`.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const isVercel = process.env.VERCEL === "1";

/**
 * Bật trong Dockerfile: server 2GB RAM build Next là hết bộ nhớ, máy treo và deploy chết giữa chừng.
 * Bỏ bước kiểm tra kiểu (ngốn RAM nhất) là an toàn VÌ `pnpm check` đã chạy nó trước khi push.
 */
const isLowMemoryBuild = process.env.LOW_MEMORY_BUILD === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Chỉ bật standalone khi không deploy lên Vercel (dành cho Docker/VPS)
  ...(isVercel ? {} : { output: "standalone" }),

  // Không quảng cáo framework đang chạy phía sau.
  poweredByHeader: false,

  // <Link href="..."> được typecheck theo route thật sự tồn tại.
  typedRoutes: true,

  ...(isLowMemoryBuild
    ? { typescript: { ignoreBuildErrors: true }, experimental: { cpus: 1 } }
    : {}),

  ...(isVercel
    ? {}
    : {
        outputFileTracingIncludes: {
          "**/*": ["./node_modules/.pnpm/@swc+helpers@*/node_modules/@swc/helpers/**"],
        },
      }),

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
