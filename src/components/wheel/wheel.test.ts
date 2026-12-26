import { describe, expect, it } from "vitest";
import {
  ENTRY_MAX,
  colorOf,
  decodeWheel,
  encodeWheel,
  entriesOf,
  entryAt,
  fairIndex,
  glide,
  landingOf,
  shuffled,
} from "./wheel";

describe("wheel", () => {
  it("reads one entry per line, skipping blanks and capping the list", () => {
    expect(entriesOf("  Lan \n\n Minh\n")).toEqual(["Lan", "Minh"]);
    expect(entriesOf(Array(150).fill("x").join("\n"))).toHaveLength(ENTRY_MAX);
  });

  it("always stops on the chosen entry, from any angle and in both directions", () => {
    for (const count of [2, 3, 7, 24, 100]) {
      for (let index = 0; index < count; index++) {
        for (const from of [0, 33.3, 1234.5, -777]) {
          for (const within of [0.06, 0.5, 0.94]) {
            for (const direction of [1, -1] as const) {
              const end = landingOf({ from, index, count, within, turns: 6, direction });
              expect(entryAt(end, count)).toBe(index);
              expect((end - from) * direction).toBeGreaterThanOrEqual(6 * 360);
            }
          }
        }
      }
    }
  });

  it("eases from start to stop without going back", () => {
    expect([glide(0), glide(1), glide(2)]).toEqual([0, 1, 1]);
    for (let i = 1; i <= 50; i++) expect(glide(i / 50)).toBeGreaterThan(glide((i - 1) / 50));
  });

  it("gives every entry the same chance", () => {
    const hits = [0, 0, 0, 0, 0];
    for (let i = 0; i < 20_000; i++) hits[fairIndex(5)]!++;
    for (const count of hits) expect(Math.abs(count - 4_000)).toBeLessThan(400);
    expect(shuffled(["a", "b", "c"]).sort()).toEqual(["a", "b", "c"]);
  });

  it("round-trips a shared link and rejects a broken one", () => {
    const wheel = { title: "Ai trả tiền? 🍜", text: "Lan\nMinh Đức\nChị Hằng" };
    expect(decodeWheel(encodeWheel(wheel))).toEqual(wheel);
    expect(encodeWheel(wheel)).toMatch(/^[\w-]+$/);
    expect(decodeWheel("%%%")).toBeNull();
    expect(decodeWheel(btoa('{"a":1}'))).toBeNull();
  });

  it("never paints neighbours the same color", () => {
    for (let count = 2; count <= ENTRY_MAX; count++) {
      for (let i = 0; i < count; i++) {
        expect(colorOf(i, count).fill).not.toBe(colorOf((i + 1) % count, count).fill);
      }
    }
  });
});
