import { NextResponse } from "next/server";
import { buildAuthorizationUrl } from "@/lib/oauth/client";
import { msg } from "@/i18n/translate";
import { apiErrors, handleApiError } from "@/lib/api/response";
import { PROVIDER_CONFIG, isProviderConfigured } from "@/lib/oauth/config";
import { setOAuthFlowCookie } from "@/lib/oauth/flow-cookie";
import { createCodeChallenge, generateCodeVerifier, generateOAuthState } from "@/lib/oauth/pkce";
import { isOAuthProviderId } from "@/lib/oauth/types";
import { safeRedirectPath } from "@/lib/safe-redirect";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ provider: string }> };

/** Bấm "Đăng nhập bằng Google/Github/Facebook/Apple" luôn trỏ vào đây (GET, để dùng được như href). */
export async function GET(request: Request, { params }: RouteContext) {
  const { provider } = await params;

  if (!isOAuthProviderId(provider)) {
    // Cùng định dạng lỗi với mọi endpoint khác (`{ error: { code, message } }`).
    return handleApiError(apiErrors.notFound(msg("apiErrors.invalidOAuthProvider")), {
      route: "GET /api/v1/auth/oauth/[provider]/start",
      request,
    });
  }

  if (!isProviderConfigured(provider)) {
    return NextResponse.redirect(new URL("/login?oauthError=not_configured", request.url));
  }

  const next = safeRedirectPath(new URL(request.url).searchParams.get("next"), "/");

  const state = generateOAuthState();
  const codeVerifier = PROVIDER_CONFIG[provider].usePkce ? generateCodeVerifier() : undefined;

  await setOAuthFlowCookie({ provider, state, codeVerifier, next });

  const authorizationUrl = buildAuthorizationUrl(provider, {
    state,
    codeChallenge: codeVerifier ? createCodeChallenge(codeVerifier) : undefined,
  });

  return NextResponse.redirect(authorizationUrl);
}
