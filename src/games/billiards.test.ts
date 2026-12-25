import { describe, expect, it } from "vitest";
import { chooseBilliardsMove } from "./billiards/bot";
import {
  canPlaceCue,
  createBilliardsState,
  isOver,
  shoot,
  type BilliardsState,
} from "./billiards/logic";
import { BALL_RADIUS, POCKETS, Simulation, type Balls, type Point } from "./billiards/physics";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const table = (balls: Record<number, Point>): Balls =>
  Array.from({ length: 16 }, (_, ball) => balls[ball] ?? null);
const midGame = (balls: Record<number, Point>, extra: Partial<BilliardsState> = {}) => ({
  ...createBilliardsState(0, seededRng(1)),
  balls: table(balls),
  groups: ["solids", "stripes"] as BilliardsState["groups"],
  placing: null,
  shotCount: 5,
  ...extra,
});

describe("billiards physics", () => {
  const right = { dx: 1, dy: 0, power: 0.25 };

  it("gives the same result every time", () => {
    const { balls } = createBilliardsState(0, seededRng(4));
    const shot = { dx: 1, dy: 0.01, power: 1, spin: 0.3 };
    const [a, b] = [1, 2].map(() => new Simulation(balls, shot).finish());
    expect(a!.balls).toEqual(b!.balls);
    expect(a!.steps).toBe(b!.steps);
  });

  it("follows, stops or draws back depending on spin", () => {
    const cueAfter = (spin: number) =>
      new Simulation(table({ 0: [60, 40], 1: [80, 40] }), { ...right, spin }).finish().balls[0]![0];
    const contact = 80 - BALL_RADIUS * 2;
    expect(cueAfter(1)).toBeGreaterThan(contact + 10);
    expect(cueAfter(-1)).toBeLessThan(contact - 10);
    expect(Math.abs(cueAfter(-0.2) - contact)).toBeLessThan(12);
  });

  it("never leaves a ball overlapping another or outside the cushions", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { balls } = createBilliardsState(0, seededRng(seed));
      const run = new Simulation(balls, { dx: 1, dy: (seed - 6) / 90, power: 1, spin: 0 }).finish();
      const left = run.balls.filter((ball) => ball !== null);
      expect(left.length + run.pocketed.length).toBe(16);
      for (const [i, a] of left.entries()) {
        expect(a[0] > 0 && a[0] < 200 && a[1] > 0 && a[1] < 100).toBe(true);
        for (const b of left.slice(i + 1)) {
          expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(BALL_RADIUS * 2 - 0.3);
        }
      }
    }
  });

  it.each(POCKETS.map((pocket, index) => [index, pocket] as const))(
    "pots a straight shot into pocket %i",
    (_, { x, y }) => {
      const [dx, dy] = [x - 100, y - 50];
      const length = Math.hypot(dx, dy);
      const ball: Point = [100 + (dx / length) * 20, 50 + (dy / length) * 20];
      const run = new Simulation(table({ 0: [100, 50], 1: ball }), {
        dx,
        dy,
        power: 0.45,
        spin: -0.6,
      }).finish();
      expect(run.pocketed).toEqual([1]);
    },
  );
});

describe("eight-ball rules", () => {
  /** Bi 1 nằm sát lỗ giữa phía trên, bi cái ngay dưới. */
  const upward = { dx: 0, dy: -1, power: 0.25, spin: -0.5 };

  it("keeps the turn after potting an own ball and passes it after a miss", () => {
    const state = midGame({ 0: [100, 40], 1: [100, 15], 9: [30, 80], 8: [150, 50] });
    expect(shoot(state, upward)).toMatchObject({ turn: 0, placing: null, winner: null });
    expect(shoot(state, { ...upward, dx: 0.4 })).toMatchObject({
      turn: 1,
      placing: "anywhere",
      lastShot: { foul: "noHit" },
    });
  });

  it("assigns groups on the first ball potted after the break", () => {
    const state = midGame({ 0: [100, 40], 9: [100, 15], 8: [150, 50] }, { groups: null, turn: 1 });
    expect(shoot(state, upward)?.groups).toEqual(["solids", "stripes"]);
  });

  it("calls a foul for hitting the wrong ball first or potting the cue ball", () => {
    const wrong = midGame({ 0: [100, 40], 9: [100, 15], 1: [30, 80], 8: [150, 50] });
    expect(shoot(wrong, upward)?.lastShot?.foul).toBe("wrongBall");
    const scratch = midGame({ 0: [100, 40], 1: [30, 80], 8: [150, 50] });
    const next = shoot(scratch, upward)!;
    expect(next.lastShot?.foul).toBe("scratch");
    expect(next.balls[0]).not.toBeNull();
  });

  it("wins on the eight only after clearing the group", () => {
    const early = midGame({ 0: [100, 40], 8: [100, 15], 1: [30, 80] });
    expect(shoot(early, upward)?.winner).toBe(1);
    const cleared = midGame({ 0: [100, 40], 8: [100, 15], 9: [30, 80] });
    expect(shoot(cleared, upward)?.winner).toBe(0);
  });

  it("only lets the cue ball be placed where the rules allow", () => {
    const opening = createBilliardsState(0, seededRng(2));
    expect(canPlaceCue(opening, 40, 30)).toBe(true);
    expect(canPlaceCue(opening, 80, 30)).toBe(false);
    const state = midGame({ 0: [100, 40], 1: [100, 15] }, { placing: "anywhere" });
    expect(canPlaceCue(state, 100, 18)).toBe(false);
    expect(canPlaceCue(state, 180, 90)).toBe(true);
    expect(shoot(state, { ...upward, cue: { x: 100, y: 18 } })).toBeNull();
    expect(shoot({ ...state, placing: null }, { ...upward, cue: { x: 9, y: 9 } })).toBeNull();
  });
});

describe("billiards bot", () => {
  const playOut = (levels: [BotLevel, BotLevel], seed: number) => {
    const rng = seededRng(seed);
    let state = createBilliardsState(seed % 2, rng);
    while (!isOver(state))
      state = shoot(state, chooseBilliardsMove(state, levels[state.turn]!, rng))!;
    return state;
  };

  it("medium usually beats easy", () => {
    let wins = 0;
    for (let seed = 1; seed <= 12; seed++) {
      if (playOut(["medium", "easy"], seed).winner === 0) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(8);
  }, 60_000);
});
