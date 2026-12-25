import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { OAuthButtons } from "../oauth-buttons";
import { RegisterForm } from "./register-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("register.metadataTitle") };
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  // `next`: quay về đúng chỗ sau khi đăng ký — vd. trang nhận lời mời vào tổ chức. Action lọc qua
  // `safeRedirectPath` nên không thành open redirect.
  const [{ next }, t] = await Promise.all([searchParams, getTranslations("auth.register")]);

  return (
    <main className="container" style={{ maxWidth: 440 }}>
      <div className="card">
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 4 }}>{t("title")}</h1>
        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: 24 }}>
          {t("description")}
        </p>

        <OAuthButtons next={next} />

        <RegisterForm nextPath={next} />

        <p style={{ marginTop: 20, fontSize: "0.9rem", color: "var(--text-muted)" }}>
          {t.rich("haveAccount", {
            link: (chunks) => (
              <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
    </main>
  );
}
