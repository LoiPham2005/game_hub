import { describe, expect, it } from "vitest";
import { GATE, TRACK_LENGTH } from "@/games/ludo/logic";
import { homePoint, piecePoint, trackPoint } from "./ludo-geometry";

const distance = (a: readonly [number, number], b: readonly [number, number]) =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

describe("ludo board geometry", () => {
  const track = Array.from({ length: TRACK_LENGTH }, (_, i) => trackPoint(i));

  it("lays 56 distinct cells in a closed loop of neighbours", () => {
    expect(new Set(track.map(String)).size).toBe(TRACK_LENGTH);
    track.forEach((point, i) => {
      expect(distance(point, track[(i + 1) % TRACK_LENGTH]!)).toBe(1);
    });
  });

  it("leads from every gate straight up six free home cells", () => {
    const cells = new Set(track.map(String));
    for (let corner = 0; corner < 4; corner++) {
      let previous = piecePoint(corner, 0, GATE);
      for (let level = 1; level <= 6; level++) {
        const point = homePoint(corner, level);
        expect(distance(previous, point)).toBe(1);
        expect(cells.has(String(point))).toBe(false);
        previous = point;
      }
    }
  });
});
