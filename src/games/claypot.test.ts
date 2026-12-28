import { describe, expect, it } from "vitest";
import { trustOf } from "./claypot/bot";
import { claypot } from "./claypot/game";
import {
  CALLER_POINTS,
  CALL_GAP,
  POT_POINTS,
  READY_TICKS,
  RESULT_TICKS,
  SPIN_TICKS,
  WALK_TICKS,
  applyClaypotMove,
  createClaypotState,
  isGood,
  strikerOf,
  tickClaypot,
  viewClaypot,
  type ClaypotState,
} from "./claypot/logic";
import { REACH, YARD, potAt, potUnderStick, stepPose, toBlind } from "./claypot/yard";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const run = (state: ClaypotState, ticks: number, rng = seededRng(1)) => {
  for (let i = 0; i < ticks; i++) state = tickClaypot(state, rng);
  return state;
};
const walking = (players = 5, seed = 1, laps = 1) =>
  run(createClaypotState(players, laps, 0, seededRng(seed)), READY_TICKS + SPIN_TICKS);
const press = (
  state: ClaypotState,
  seat: number,
  move: Parameters<typeof applyClaypotMove>[2],
  rng = seededRng(3),
) => applyClaypotMove(state, seat, move, rng);
/** Đứng ngay trước niêu loại này. */
const facing = (state: ClaypotState, kind: "gold" | "candy" | "flour" | "water") => {
  const pot = state.pots.find((each) => each.kind === kind)!;
  return { ...state, pose: { x: pot.x, z: REACH, heading: 0 } };
};
const strike = (state: ClaypotState) => run(press(state, strikerOf(state), { type: "swing" }), 11);

/** Cả bàn máy chơi hết ván; trả số cú trúng niêu ngon. */
function playOut(players: number, laps: number, seed: number, levels: BotLevel[]) {
  const rng = seededRng(seed);
  let state = createClaypotState(players, laps, 0, rng);
  const turns: { striker: number; isGood: boolean; ticks: number }[] = [];
  let swungAt = 0;
  while (!claypot.result(state)) {
    for (const seat of claypot.realtime!.idleSeats(state)) {
      const level = levels[seat % levels.length]!;
      const move = claypot.chooseMove({ state, seat, level, rng });
      state = claypot.applyMove(state, seat, claypot.moveSchema.parse(move), rng);
    }
    const before = state;
    state = tickClaypot(state, rng);
    if (before.stage === "walk" && state.stage === "swing") swungAt = state.tick - before.since;
    if (before.stage === "swing" && state.stage === "result")
      turns.push({
        striker: strikerOf(state),
        isGood: isGood(state.hit!.kind),
        ticks: swungAt,
      });
  }
  return { state, turns };
}

describe("claypot yard", () => {
  it("walks where it faces and stops at the fence", () => {
    let pose = { x: 0, z: 6, heading: 0 };
    pose = stepPose(pose, { turn: 0, walk: 1 });
    expect(pose.z).toBeLessThan(6);
    for (let i = 0; i < 20; i++) pose = stepPose(pose, { turn: 1, walk: 0 });
    expect(pose.heading).toBeCloseTo(1.64, 2);
    for (let i = 0; i < 200; i++) pose = stepPose(pose, { turn: 0, walk: 1 });
    expect(pose.x).toBe(YARD.x);
  });

  it("breaks only the pot under the tip of the stick", () => {
    const { pots } = walking();
    const x = potAt(pots[3]!, 0);
    expect(potUnderStick({ x, z: REACH, heading: 0 }, pots, 0)).toBe(3);
    expect(potUnderStick({ x, z: REACH, heading: Math.PI }, pots, 0)).toBeNull();
    expect(potUnderStick({ x, z: 3, heading: 0 }, pots, 0)).toBeNull();
  });

  it("measures a blind pose from where the spin ended", () => {
    const origin = { x: 1.2, z: 6, heading: 2.1 };
    let pose = origin;
    for (let i = 0; i < 10; i++) pose = stepPose(pose, { turn: 0, walk: 1 });
    const blind = toBlind(pose, origin);
    expect(blind.x).toBeCloseTo(0);
    expect(blind.z).toBeCloseTo(-0.85);
    expect(blind.heading).toBeCloseTo(0);
  });
});

describe("claypot rules", () => {
  it("hides the yard, the pots and the roles from the blindfolded player", () => {
    const ready = createClaypotState(5, 1, 2, seededRng(4));
    expect(strikerOf(ready)).toBe(2);
    expect(viewClaypot(ready, 2).pots.map(({ kind }) => kind)).toEqual(Array(5).fill(null));
    expect(viewClaypot(ready, 0).pots.map(({ kind }) => kind)).toContain("gold");

    const state = run(ready, READY_TICKS + SPIN_TICKS);
    expect(state.stage).toBe("walk");
    const blind = viewClaypot(state, 2);
    expect(blind).toMatchObject({ isBlind: true, pots: [], foeCount: 1 });
    expect(blind.pose).toEqual({ x: 0, z: 0, heading: 0 });
    expect(blind.roles).toEqual(Array(5).fill(null));
    expect(JSON.stringify(blind)).not.toMatch(/origin|foes"/);
    // Mỗi người hô chỉ biết vai của mình, người xem không biết vai ai.
    expect(viewClaypot(state, 0).roles.filter(Boolean)).toHaveLength(1);
    expect(viewClaypot(state, null).roles.filter(Boolean)).toEqual([]);
    expect(viewClaypot(strike(state), 2).roles.filter(Boolean)).toHaveLength(4);
  });

  it("never leaves the striker facing the pots after the spin", () => {
    for (let seed = 1; seed < 60; seed++)
      expect(Math.abs(walking(4, seed).pose.heading)).toBeGreaterThan(0.79);
  });

  it("pays the striker and the callers who got what they wanted, but not the silent ones", () => {
    let state = walking(5, 7);
    const foe = state.foes.indexOf(true);
    const [talker, quiet] = [1, 2, 3, 4].filter((seat) => seat !== foe) as [number, number];
    state = press(state, talker, { type: "call", word: "hit" });
    state = press(state, foe, { type: "call", word: "left" });

    const gold = strike(facing(state, "gold"));
    expect(gold.hit!.kind).toBe("gold");
    expect(gold.gains[0]).toBe(POT_POINTS.gold);
    expect([gold.gains[talker], gold.gains[foe], gold.gains[quiet]]).toEqual([CALLER_POINTS, 0, 0]);

    const flour = strike(facing(state, "flour"));
    expect([flour.gains[0], flour.gains[talker], flour.gains[foe]]).toEqual([0, 0, CALLER_POINTS]);
    const air = strike({ ...state, pose: { x: 0, z: 6, heading: 0 } });
    expect(air.hit).toEqual({ pot: null, kind: null });
    expect(air.gains[foe]).toBe(CALLER_POINTS);
  });

  it("ignores calls that come too fast, from the striker, or outside the walk", () => {
    const state = walking();
    const once = press(state, 1, { type: "call", word: "left" });
    expect(press(once, 1, { type: "call", word: "right" }).calls).toHaveLength(1);
    expect(press(run(once, CALL_GAP), 1, { type: "call", word: "right" }).calls).toHaveLength(2);
    expect(press(state, 0, { type: "call", word: "left" })).toBe(state);
    expect(press(state, 1, { type: "swing" })).toBe(state);
    const ready = createClaypotState(5, 1, 0, seededRng(1));
    expect(press(ready, 1, { type: "call", word: "left" })).toBe(ready);
  });

  it("swings by itself when time runs out, then blindfolds the next player", () => {
    const state = run(walking(), WALK_TICKS);
    expect(state.stage).toBe("swing");
    const next = run(state, 11 + RESULT_TICKS);
    expect([next.stage, strikerOf(next), next.calls]).toEqual(["ready", 1, []]);
  });

  it("lets the pots sway from the second lap on", () => {
    const rng = seededRng(9);
    let state = createClaypotState(2, 2, 0, rng);
    expect(state.pots.every(({ sway }) => sway === 0)).toBe(true);
    while (state.turn < 2) state = tickClaypot(state, rng);
    expect(state.pots.every(({ sway }) => sway > 0)).toBe(true);
  });
});

describe("claypot idle rule", () => {
  it("lets callers stay silent but not the blindfolded player", () => {
    const { isResting } = claypot.realtime!;
    const state = walking();
    expect(state.order.filter((seat) => !isResting!(state, seat))).toEqual([strikerOf(state)]);
    const ready = createClaypotState(5, 1, 0, seededRng(1));
    expect(ready.order.every((seat) => isResting!(ready, seat))).toBe(true);
  });
});

describe("claypot bots", () => {
  it("trusts the callers who agree with the others", () => {
    const calls = [1, 2, 3].flatMap((seat, index) =>
      [0, 20, 40].map((tick) => ({
        id: seat * 100 + tick,
        seat,
        tick: tick + index,
        word: seat === 3 ? ("left" as const) : ("right" as const),
      })),
    );
    expect(trustOf(calls, 1)).toBeGreaterThan(trustOf(calls, 3) * 2);
  });

  it("breaks a good pot about half of the time, and hard bots more often than easy ones", () => {
    const rate = (players: number, levels: BotLevel[]) => {
      const turns = Array.from(
        { length: 40 },
        (_, seed) => playOut(players, 1, seed + 1, levels).turns,
      ).flat();
      return turns.filter((turn) => turn.isGood).length / turns.length;
    };
    const rates = [2, 3, 4, 5, 6, 7, 8].map((players) => rate(players, ["medium"]));
    expect(Math.min(...rates.slice(2))).toBeGreaterThan(0.3);
    expect(Math.max(...rates)).toBeLessThan(0.9);
    expect(rate(5, ["hard"])).toBeGreaterThan(rate(5, ["easy"]) + 0.08);
  });
});
