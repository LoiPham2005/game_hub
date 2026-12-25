import { describe, expect, it } from "vitest";
import { negotiateLocale, parseAccent, parseLocale, parseThemeMode } from "@/lib/preferences";

describe("preferences", () => {
  it("falls back to defaults for unknown or tampered cookie values", () => {
    expect(parseThemeMode("purple")).toBe("system");
    expect(parseAccent("<script>")).toBe("indigo");
    expect(parseLocale("fr")).toBeUndefined();
    expect(parseThemeMode("dark")).toBe("dark");
    expect(parseAccent("sakura")).toBe("sakura");
  });

  it("negotiates locale from Accept-Language by q weight", () => {
    expect(negotiateLocale("en-US,en;q=0.9,vi;q=0.8")).toBe("en");
    expect(negotiateLocale("fr-FR,fr;q=0.9,vi;q=0.5,en;q=0.4")).toBe("vi");
    expect(negotiateLocale("ja;q=0.2,en-GB;q=0.7")).toBe("en");
  });

  it("defaults to vi when nothing matches", () => {
    expect(negotiateLocale(null)).toBe("vi");
    expect(negotiateLocale("")).toBe("vi");
    expect(negotiateLocale("fr,de;q=0.8")).toBe("vi");
  });
});
