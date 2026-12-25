import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ResetPasswordForm } from "./reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("resetPassword.title") };
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ token }, t] = await Promise.all([searchParams, getTranslations("auth")]);

  return (
    <main className="container" style={{ maxWidth: 440 }}>
      <div className="card">
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 4 }}>
          {t("resetPassword.title")}
        </h1>

        {token ? (
          <>
            <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: 24 }}>
              {t("resetPassword.description")}
            </p>
            <ResetPasswordForm token={token} />
          </>
        ) : (
          /*
           * Thiếu token nghĩa là người dùng vào thẳng đường dẫn này chứ không
           * đi từ email. Không dựng form ở đây: một ô mật khẩu không gắn với
           * tài khoản nào chỉ khiến họ gõ xong rồi nhận lỗi khó hiểu.
           */
          <>
            <div className="alert alert-danger" role="alert">
              {t("shared.invalidLink")}
            </div>
            <p style={{ marginTop: 20, fontSize: "0.9rem", color: "var(--text-muted)" }}>
              <Link href="/forgot-password">{t("resetPassword.requestNewLink")}</Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
