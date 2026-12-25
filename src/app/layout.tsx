import type { Metadata, Viewport } from "next";
import { Baloo_2, Be_Vietnam_Pro } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { DialogProvider } from "@/components/ui/dialog";
import { SocialProvider } from "@/components/friends/social-provider";
import { getCurrentUser } from "@/lib/auth";
import { publicAppUrl } from "@/lib/env";
import { getPreferences } from "@/lib/preferences.server";
import "./globals.css";
import "./games.css";

const bodyFont = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "800"],
  variable: "--font-body",
  display: "swap",
});

const headingFont = Baloo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["700", "800"],
  variable: "--font-heading",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.metadata");
  return {
    // Ảnh xem trước link phải là địa chỉ tuyệt đối.
    metadataBase: publicAppUrl ? new URL(publicAppUrl) : undefined,
    title: { default: t("title"), template: `%s · ${t("title")}` },
    description: t("description"),
    robots: { index: false, follow: false },
    openGraph: { type: "website", siteName: t("title") },
  };
}

// Màu thanh trình duyệt trên điện thoại = màu nền trang (cùng giá trị với `--bg-color`).
const THEME_COLOR = { light: "#f4f6fa", dark: "#10141c" } as const;

export async function generateViewport(): Promise<Viewport> {
  const { themeMode } = await getPreferences();
  return {
    width: "device-width",
    initialScale: 1,
    themeColor:
      themeMode === "system"
        ? [
            { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
            { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
          ]
        : THEME_COLOR[themeMode],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Giao diện gắn lên <html> ngay từ HTML server gửi về — xem ghi chú đầu
  // `src/lib/preferences.ts` về lý do không dùng localStorage.
  const [{ themeMode, accent, locale }, user] = await Promise.all([
    getPreferences(),
    getCurrentUser(),
  ]);

  return (
    <html
      lang={locale}
      data-theme={themeMode}
      data-accent={accent}
      className={`${bodyFont.variable} ${headingFont.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col justify-between">
        {/* Không truyền `messages`: bản v4 tự lấy locale + bản dịch từ `src/i18n/request.ts`. */}
        <NextIntlClientProvider>
          <DialogProvider>
            <SocialProvider userId={user?.id ?? null}>
              <Header />
              <div className="flex-1">{children}</div>
              <Footer />
            </SocialProvider>
          </DialogProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
