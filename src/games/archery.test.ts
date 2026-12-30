import { describe, expect, it } from "vitest";
import { archery } from "./archery/game";
import { create, flight, target, shoot, tick, LIMIT } from "./archery/logic";
import { seededRng } from "./rng";

describe("archery", () => {
  it("scores a moving target at impact and doubles only the final shot", () => {
    const rng = seededRng(7),
      s = create(2, 8, true, rng),
      f = s.frame;
    f.round = 8;
    f.time = 44;
    const p = f.players[0]!;
    p.draw = 0;
    const a = flight(f, p, 45),
      c = target(f, 45 + a.duration);
    const aim = { x: c.x - a.dx, y: c.y - a.dy };
    expect(shoot({ ...f, round: 7 }, p, aim, 45).points).toBe(10);
    let after = tick(archery.applyMove(s, 0, { round: 8, action: "release", ...aim }, rng), rng);
    expect(after.frame.players[0]!.score).toBe(0);
    for (let j = 0; j < a.duration + 3; j++) after = tick(after, rng);
    expect(after.frame.players[0]).toMatchObject({ score: 20, history: [10] });
  });
  it("ignores stale input, caps focus and preserves gravity in focus mode", () => {
    const rng = seededRng(33);
    let s = create(2, 12, true, rng);
    s.frame.time = 1;
    for (const round of [2, 1, 1])
      s = tick(archery.applyMove(s, 0, { round, action: "focus", x: 0, y: 0 }, rng), rng);
    const p = s.frame.players[0]!;
    expect(p.focus).toBe(1);
    expect(flight(s.frame, p, 5).dx).toBe(0);
    expect(flight(s.frame, p, 5).dy).toBeLessThan(0);
    expect(archery.moveSchema.safeParse({ x: 4, y: 0, round: 1, action: "release" }).success).toBe(
      false,
    );
  });
  it("times out idle seats at zero and ranks ties", () => {
    const rng = seededRng(9);
    let s = create(4, 8, false, rng);
    s.frame.time = LIMIT - 1;
    s.frame.round = 8;
    for (let j = 0; j < 34; j++) s = tick(s, rng);
    expect(s.frame.places).toEqual([1, 1, 1, 1]);
  });
});
