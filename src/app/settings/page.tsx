import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth";
import { getPreferences } from "@/lib/preferences.server";
import { PreferenceSettings } from "./preference-settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

/**
 * Cài đặt hiển thị — tương đương màn Cài đặt → Giao diện / Ngôn ngữ bên Flutter.
 *
 * Không đòi đăng nhập: tuỳ chọn nằm trong cookie của trình duyệt. Riêng ngôn
 * ngữ, nếu đã đăng nhập thì lưu thêm vào tài khoản (`saveLocaleAction`).
 */
export default async function SettingsPage() {
  const [t, preferences, session] = await Promise.all([
    getTranslations("settings"),
    getPreferences(),
    getSession(),
  ]);

  return (
    <main className="container" style={{ maxWidth: 720 }}>
      <h1 className="page-title">{t("title")}</h1>
      <p className="page-subtitle">{t("description")}</p>
      <PreferenceSettings initial={preferences} signedIn={session !== null} />
    </main>
  );
}
