import Link from "next/link";
import { useTranslations } from "next-intl";
import { apiPath } from "@/lib/api/version";
import { Button } from "@/components/ui/button";
import { isProviderConfigured } from "@/lib/oauth/config";
import { OAUTH_PROVIDERS, type OAuthProviderId } from "@/lib/oauth/types";

const LABELS: Record<OAuthProviderId, string> = {
  google: "Google",
  github: "Github",
  facebook: "Facebook",
  apple: "Apple",
};

/**
 * Chỉ hiện nút của provider ĐÃ CẤU HÌNH — thiếu CLIENT_ID/SECRET thì ẩn hẳn
 * thay vì hiện nút rồi bấm vào mới báo lỗi.
 */
export function OAuthButtons({ next }: { next?: string }) {
  const t = useTranslations("auth.oauth");
  const configured = OAUTH_PROVIDERS.filter(isProviderConfigured);
  if (configured.length === 0) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
      {configured.map((provider) => (
        <Button key={provider} asChild variant="secondary" className="w-full">
          <Link
            href={`${apiPath(`/auth/oauth/${provider}/start`)}${next ? `?next=${encodeURIComponent(next)}` : ""}`}
          >
            {t("continueWith", { provider: LABELS[provider] })}
          </Link>
        </Button>
      ))}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          margin: "8px 0 0",
          color: "var(--text-muted)",
          fontSize: "0.8rem",
        }}
      >
        <div style={{ flex: 1, height: 1, background: "var(--border-color)" }} />
        {t("or")}
        <div style={{ flex: 1, height: 1, background: "var(--border-color)" }} />
      </div>
    </div>
  );
}

/** Mã lỗi trong `?oauthError=` → khoá bản dịch trong `auth.oauth.errors`. */
const OAUTH_ERROR_KEYS = {
  access_denied: "accessDenied",
  state_mismatch: "stateMismatch",
  not_configured: "notConfigured",
  email_required: "emailRequired",
  exchange_failed: "exchangeFailed",
  banned: "banned",
  account_unavailable: "accountUnavailable",
  invalid_provider: "invalidProvider",
  unknown: "unknown",
} as const;

export function OAuthErrorBanner({ code }: { code?: string }) {
  const t = useTranslations("auth.oauth.errors");
  if (!code) return null;
  const key = Object.hasOwn(OAUTH_ERROR_KEYS, code)
    ? OAUTH_ERROR_KEYS[code as keyof typeof OAUTH_ERROR_KEYS]
    : "unknown";
  const message = t(key);

  return (
    <div className="alert alert-danger" role="alert" style={{ marginBottom: 16 }}>
      {message}
    </div>
  );
}
