import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ConfirmEmailChangeForm } from "./confirm-email-change-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("confirmEmailChange.title") };
}

export default async function ConfirmEmailChangePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ token }, t] = await Promise.all([searchParams, getTranslations("auth")]);

  return (
    <main className="container" style={{ maxWidth: 440 }}>
      <div className="card">
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 4 }}>
          {t("confirmEmailChange.title")}
        </h1>

        {token ? (
          <>
            <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: 24 }}>
              {/*
                Như /verify-email: KHÔNG tự xác nhận khi mở trang. Token dùng
                một lần, mà bộ quét link của Gmail/Outlook tự mở mọi URL trong
                thư — tiêu thụ token ngay lúc GET thì nó bị đốt trước khi người
                dùng kịp bấm.
              */}
              {t("confirmEmailChange.description")}
            </p>
            <ConfirmEmailChangeForm token={token} />
          </>
        ) : (
          <>
            <div className="alert alert-danger" role="alert">
              {t("shared.invalidLink")}
            </div>
            <p style={{ marginTop: 20, fontSize: "0.9rem", color: "var(--text-muted)" }}>
              {t.rich("confirmEmailChange.retryHint", {
                link: (chunks) => <Link href="/login">{chunks}</Link>,
              })}
            </p>
          </>
        )}
      </div>
    </main>
  );
}
