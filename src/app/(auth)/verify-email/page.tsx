import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { VerifyEmailForm } from "./verify-email-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("verifyEmail.title") };
}

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ token }, t] = await Promise.all([searchParams, getTranslations("auth")]);

  return (
    <main className="container" style={{ maxWidth: 440 }}>
      <div className="card">
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 4 }}>
          {t("verifyEmail.title")}
        </h1>

        {token ? (
          <>
            <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: 24 }}>
              {/*
                Trang này KHÔNG tự xác thực khi mở. Token chỉ dùng được một
                lần, mà bộ quét link của Gmail/Outlook tự mở mọi URL trong thư
                để kiểm tra an toàn — nếu tiêu thụ token ngay lúc GET thì nó
                bị đốt trước khi người dùng kịp bấm, và họ nhận được thông báo
                "liên kết đã hết hạn" cho một liên kết vừa gửi xong.
              */}
              {t("verifyEmail.description")}
            </p>
            <VerifyEmailForm token={token} />
          </>
        ) : (
          <>
            <div className="alert alert-danger" role="alert">
              {t("shared.invalidLink")}
            </div>
            <p style={{ marginTop: 20, fontSize: "0.9rem", color: "var(--text-muted)" }}>
              {t.rich("verifyEmail.resendHint", {
                link: (chunks) => <Link href="/login">{chunks}</Link>,
              })}
            </p>
          </>
        )}
      </div>
    </main>
  );
}
