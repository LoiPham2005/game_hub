import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { twoFactorService } from "@/services/two-factor.service";
import { TwoFactorManager } from "./two-factor-manager";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.security");
  return { title: t("title") };
}

export const dynamic = "force-dynamic";

export default async function SecurityPage() {
  const user = await requireUser("/security");

  // Gọi thẳng service, không đi qua REST API của chính mình: đây là Server
  // Component nên nó chạy cùng tiến trình — thêm một vòng HTTP chỉ để tự gọi
  // mình là lãng phí, và còn phải tự lo việc chuyển tiếp cookie.
  const [status, t, format] = await Promise.all([
    twoFactorService.status(user.id),
    getTranslations("account.security"),
    getFormatter(),
  ]);
  const formatDateTime = (date: Date) =>
    format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });

  return (
    <main className="container" style={{ maxWidth: 720 }}>
      <Link href="/" style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>
        {t("backHome")}
      </Link>
      <h1 className="page-title">{t("title")}</h1>
      <p className="page-subtitle">{t("subtitle")}</p>

      <section className="card">
        <h2 style={{ fontSize: "1.2rem", marginBottom: 4 }}>{t("twoFactor.title")}</h2>
        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: 16 }}>
          {t("twoFactor.description")}
        </p>

        <TwoFactorManager
          enabled={status.enabled}
          available={twoFactorService.isAvailable()}
          enabledAt={status.enabledAt ? formatDateTime(status.enabledAt) : null}
          recoveryCodesRemaining={status.remainingRecoveryCodes}
        />
      </section>

      <section className="card">
        <h2 style={{ fontSize: "1.2rem", marginBottom: 8 }}>{t("devices.title")}</h2>
        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
          {t("devices.description")} <Link href="/sessions">{t("devices.viewList")}</Link>
        </p>
      </section>
    </main>
  );
}
