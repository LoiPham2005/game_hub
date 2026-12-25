"use client";

import { useEffect } from "react";
import { captureException } from "@/lib/observability";
import { PREFERENCE_COOKIES, parseLocale } from "@/lib/preferences";

/**
 * Trang này thay cả root layout: không có NextIntlClientProvider, không có
 * `globals.css`. Chữ và màu vì thế tự lo ở đây — ngôn ngữ đọc thẳng cookie,
 * màu dùng `light-dark()` theo hệ điều hành.
 */
const COPY = {
  vi: { title: "Ứng dụng gặp sự cố nghiêm trọng", digest: "Mã lỗi:", reload: "Tải lại" },
  en: { title: "The application hit a critical error", digest: "Error code:", reload: "Reload" },
} as const;

function currentLocale() {
  if (typeof document === "undefined") return "vi";
  const raw = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${PREFERENCE_COOKIES.locale}=`))
    ?.split("=")[1];
  return parseLocale(raw) ?? "vi";
}

/**
 * Bắt lỗi xảy ra ngay trong root layout — trường hợp `error.tsx` không cứu
 * được, vì lúc đó layout chưa render xong. Phải tự render <html>/<body>.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Lỗi tới được đây nghĩa là root layout đã hỏng — nghiêm trọng hơn hẳn
    // `error.tsx`, và gần như chắc chắn ảnh hưởng MỌI người dùng. Đây là loại
    // lỗi cần biết ngay, không phải đợi ai đó báo.
    captureException(error, { digest: error.digest, boundary: "global" });
  }, [error]);

  const locale = currentLocale();
  const copy = COPY[locale];

  return (
    <html lang={locale}>
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          colorScheme: "light dark",
          background: "light-dark(#f5f6fa, #0e1016)",
          color: "light-dark(#181b29, #f0f1f6)",
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          margin: 0,
        }}
      >
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: "1.5rem", marginBottom: 12 }}>{copy.title}</h1>
          {error.digest && (
            <p
              style={{
                color: "light-dark(#6a6f86, #9ca1b8)",
                fontSize: "0.85rem",
                marginBottom: 20,
              }}
            >
              {copy.digest} {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              padding: "10px 18px",
              borderRadius: 10,
              border: "none",
              background: "#5b5bd6",
              color: "#ffffff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {copy.reload}
          </button>
        </div>
      </body>
    </html>
  );
}
