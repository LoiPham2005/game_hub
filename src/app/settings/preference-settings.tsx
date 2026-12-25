"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  ACCENTS,
  LOCALES,
  PREFERENCE_COOKIES,
  THEME_MODES,
  writePreferenceCookie,
  type Accent,
  type Locale,
  type Preferences,
  type ThemeMode,
} from "@/lib/preferences";
import { savePreferencesAction } from "./actions";

const MODE_ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<
  ThemeMode,
  typeof Monitor
>;

/**
 * Đổi giao diện: ghi cookie, gắn ngay thuộc tính lên `<html>` để thấy kết quả
 * tức thì, rồi `router.refresh()` để server render lại với cookie mới — nhờ đó
 * `<html>` lần render sau vẫn khớp, và màu thanh trình duyệt (`themeColor`)
 * cũng cập nhật theo.
 *
 * Đổi ngôn ngữ thì bắt buộc phải refresh: chữ do Server Component render.
 *
 * Đã đăng nhập thì mọi lựa chọn được lưu thêm vào tài khoản (đồng bộ máy khác,
 * app mobile, ngôn ngữ email); chưa đăng nhập thì chỉ có cookie.
 */
export function PreferenceSettings({
  initial,
  signedIn,
}: {
  initial: Preferences;
  signedIn: boolean;
}) {
  const t = useTranslations("settings");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [themeMode, setThemeMode] = useState(initial.themeMode);
  const [accent, setAccent] = useState(initial.accent);
  const [locale, setLocale] = useState(initial.locale);

  /**
   * Ghi cookie + áp ngay lên trang, rồi (nếu đã đăng nhập) lưu vào tài khoản
   * TRƯỚC khi refresh — lần đăng nhập sau ở máy khác đọc từ đó.
   */
  function apply(update: Partial<Preferences>, applyNow: () => void) {
    applyNow();
    startTransition(async () => {
      if (signedIn) await savePreferencesAction(update);
      router.refresh();
    });
  }

  const chooseMode = (mode: ThemeMode) =>
    apply({ themeMode: mode }, () => {
      setThemeMode(mode);
      writePreferenceCookie(PREFERENCE_COOKIES.themeMode, mode);
      document.documentElement.dataset.theme = mode;
    });

  const chooseAccent = (value: Accent) =>
    apply({ accent: value }, () => {
      setAccent(value);
      writePreferenceCookie(PREFERENCE_COOKIES.accent, value);
      document.documentElement.dataset.accent = value;
    });

  const chooseLocale = (value: Locale) =>
    apply({ locale: value }, () => {
      setLocale(value);
      writePreferenceCookie(PREFERENCE_COOKIES.locale, value);
    });

  return (
    <div className="mt-6">
      <section className="card flex flex-col gap-5">
        <h2 className="text-lg font-semibold">{t("appearance.title")}</h2>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-muted">{t("appearance.mode")}</legend>
          <div className="grid grid-cols-3 gap-2">
            {THEME_MODES.map((mode) => {
              const Icon = MODE_ICONS[mode];
              return (
                <OptionButton
                  key={mode}
                  selected={themeMode === mode}
                  onSelect={() => chooseMode(mode)}
                >
                  <Icon className="size-4" aria-hidden />
                  {t(`modes.${mode}`)}
                </OptionButton>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-muted">{t("appearance.accent")}</legend>
          <div className="flex flex-wrap gap-3">
            {ACCENTS.map((value) => (
              <button
                key={value}
                type="button"
                // `data-accent` trên chính ô màu: CSS trả về đúng màu đó, theo
                // đúng chế độ sáng/tối hiện tại — không chép mã màu sang đây.
                data-accent={value}
                aria-pressed={accent === value}
                aria-label={t(`accents.${value}`)}
                title={t(`accents.${value}`)}
                onClick={() => chooseAccent(value)}
                className={cn(
                  "flex size-10 cursor-pointer items-center justify-center rounded-full bg-brand text-on-brand transition-transform hover:scale-110",
                  "focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none",
                  accent === value && "ring-2 ring-brand ring-offset-2 ring-offset-surface",
                )}
              >
                {accent === value && <Check className="size-5" aria-hidden />}
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="card flex flex-col gap-5">
        <h2 className="text-lg font-semibold">{t("language.title")}</h2>
        <div className="grid grid-cols-2 gap-2">
          {LOCALES.map((value) => (
            <OptionButton
              key={value}
              selected={locale === value}
              disabled={isPending}
              onSelect={() => chooseLocale(value)}
              lang={value}
            >
              {t(`locales.${value}`)}
            </OptionButton>
          ))}
        </div>
      </section>
    </div>
  );
}

function OptionButton({
  selected,
  disabled,
  onSelect,
  lang,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  lang?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      lang={lang}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex min-h-11 cursor-pointer items-center justify-center gap-x-2 px-2 py-2 leading-tight max-sm:flex-col max-sm:gap-y-1 rounded-token-md border text-sm font-medium transition-colors disabled:cursor-wait disabled:opacity-60",
        "focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:outline-none",
        selected
          ? "border-brand bg-brand/10 text-brand"
          : "border-line text-muted hover:bg-elevated hover:text-content",
      )}
    >
      {children}
    </button>
  );
}
