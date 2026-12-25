import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieStore = { get: vi.fn(), set: vi.fn() };
const userService = { findById: vi.fn(), updatePreferences: vi.fn() };

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(cookieStore),
  headers: () => Promise.resolve(new Headers({ "accept-language": "en-US" })),
}));
vi.mock("@/services/user.service", () => ({ userService }));

const { syncPreferencesOnSignIn } = await import("@/lib/preferences.server");

function browserCookies(values: Record<string, string>) {
  cookieStore.get.mockImplementation((name: string) =>
    name in values ? { value: values[name] } : undefined,
  );
}

describe("syncPreferencesOnSignIn", () => {
  beforeEach(() => vi.clearAllMocks());

  it("account values overwrite the browser cookies", async () => {
    browserCookies({ theme_mode: "light", theme_accent: "indigo", app_locale: "vi" });
    userService.findById.mockResolvedValue({ locale: "en", themeMode: "dark", accent: "sakura" });

    await syncPreferencesOnSignIn("u1");

    const written = Object.fromEntries(
      cookieStore.set.mock.calls.map((call) => [call[0] as string, call[1] as string]),
    );
    expect(written).toEqual({ app_locale: "en", theme_mode: "dark", theme_accent: "sakura" });
    expect(userService.updatePreferences).not.toHaveBeenCalled();
  });

  it("saves the browser's current values for fields the account has not chosen", async () => {
    browserCookies({ theme_mode: "light" });
    userService.findById.mockResolvedValue({ locale: null, themeMode: null, accent: "ocean" });

    await syncPreferencesOnSignIn("u1");

    // locale không có cookie → lấy theo Accept-Language (en-US).
    expect(userService.updatePreferences).toHaveBeenCalledWith("u1", {
      locale: "en",
      themeMode: "light",
    });
    expect(cookieStore.set).toHaveBeenCalledWith("theme_accent", "ocean", expect.any(Object));
  });

  it("never blocks sign-in when syncing fails", async () => {
    browserCookies({});
    userService.findById.mockRejectedValue(new Error("db down"));

    await expect(syncPreferencesOnSignIn("u1")).resolves.toBeUndefined();
  });
});
