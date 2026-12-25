import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { OAuthButtons, OAuthErrorBanner } from "../oauth-buttons";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("login.title") };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; oauthError?: string; reset?: string }>;
}) {
  const [{ next, oauthError, reset }, t] = await Promise.all([
    searchParams,
    getTranslations("auth.login"),
  ]);

  return (
    <main className="container" style={{ maxWidth: 440 }}>
      <div className="card">
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 4 }}>{t("title")}</h1>
        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: 24 }}>
          {t("description")}
        </p>

        {/*
          `?reset=1` do `resetPasswordAction` gắn vào sau khi đổi mật khẩu
          thành công. Không có nó thì người dùng bị đá về trang đăng nhập mà
          không biết việc đặt lại đã xong hay vừa thất bại.
        */}
        {reset && (
          <div className="alert alert-success" role="status" style={{ marginBottom: 16 }}>
            {t("resetSuccess")}
          </div>
        )}

        <OAuthErrorBanner code={oauthError} />
        <OAuthButtons next={next} />

        <LoginForm nextPath={next} />

        <p style={{ marginTop: 20, fontSize: "0.9rem", color: "var(--text-muted)" }}>
          <Link href="/forgot-password">{t("forgotPassword")}</Link>
        </p>
        <p style={{ marginTop: 8, fontSize: "0.9rem", color: "var(--text-muted)" }}>
          {t.rich("noAccount", { link: (chunks) => <Link href="/register">{chunks}</Link> })}
        </p>
      </div>
    </main>
  );
}
