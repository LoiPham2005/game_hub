import { describe, expect, it } from "vitest";
import { baucua, viewBauCua } from "./baucua/game";
import {
  GIFT,
  START_COINS,
  act,
  createBauCuaState,
  endPhase,
  gainOf,
  pendingOf,
  type BauCuaState,
} from "./baucua/logic";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const [DEER, GOURD, ROOSTER, FISH, CRAB] = [0, 1, 2, 3, 4] as const;
const rng = seededRng(7);
const on = (bets: Record<number, number>) =>
  Array.from({ length: 6 }, (_, cell) => bets[cell] ?? 0);

/** Đang đặt cược, dưới bát là `dice`. */
function betting(dice: number[], patch: Partial<BauCuaState> = {}, players = 2): BauCuaState {
  return endPhase({ ...createBauCuaState(players, 10, rng), dice, ...patch }, rng);
}
const bet = (state: BauCuaState, seat: number, bets: Record<number, number>, done = true) =>
  act(state, seat, { type: "bet", bets: on(bets), done }, rng);

function playOut(levels: BotLevel[], seed: number): BauCuaState {
  const random = seededRng(seed);
  let state = createBauCuaState(levels.length, 10, random);
  while (state.stage !== "over") {
    const pending = pendingOf(state);
    const seat = pending[Math.floor(random() * pending.length)];
    if (seat === undefined) state = endPhase(state, random);
    else {
      const move = baucua.chooseMove({ state, seat, level: levels[seat]!, rng: random });
      state = act(state, seat, baucua.moveSchema.parse(move), random);
    }
  }
  return state;
}

describe("bau cua rules", () => {
  it("pays once per matching die and takes the losing bets", () => {
    expect(gainOf(on({ [CRAB]: 10 }), [CRAB, FISH, DEER], 1)).toBe(10);
    expect(gainOf(on({ [CRAB]: 10 }), [CRAB, CRAB, DEER], 1)).toBe(20);
    expect(gainOf(on({ [CRAB]: 10 }), [CRAB, CRAB, CRAB], 1)).toBe(30);
    expect(gainOf(on({ [CRAB]: 10, [GOURD]: 20 }), [CRAB, FISH, DEER], 1)).toBe(-10);
    // Nhân đôi chỉ áp vào phần thắng.
    expect(gainOf(on({ [CRAB]: 10, [GOURD]: 20 }), [CRAB, FISH, DEER], 4)).toBe(20);
  });

  it("settles every seat when the bowl opens and starts a new round", () => {
    let state = betting([CRAB, CRAB, FISH]);
    state = bet(bet(state, 0, { [CRAB]: 50 }), 1, { [GOURD]: 30 });
    expect(pendingOf(state)).toEqual([]);
    state = endPhase(state, rng);
    expect(state).toMatchObject({
      stage: "open",
      gains: [100, -30],
      coins: [START_COINS + 100, START_COINS - 30],
      history: [[CRAB, CRAB, FISH]],
    });
    const next = endPhase(state, rng);
    expect(next).toMatchObject({ stage: "shake", round: 2, gains: [0, 0], done: [false, false] });
    expect(next.bets.flat().every((amount) => amount === 0)).toBe(true);
  });

  it("refuses bets above the purse and lets a player change their mind", () => {
    const state = betting([DEER, DEER, DEER]);
    expect(() => bet(state, 0, { [DEER]: START_COINS + 10 })).toThrow("invalidMove");
    const changed = bet(bet(state, 0, { [DEER]: 50 }), 0, { [FISH]: 20 }, false);
    expect(changed.bets[0]).toEqual(on({ [FISH]: 20 }));
    expect(pendingOf(changed)).toEqual([0, 1]);
    // Bấm xong mà chưa đặt gì thì vẫn chưa xong.
    expect(pendingOf(bet(state, 0, {}))).toEqual([0, 1]);
    expect(bet(endPhase(state, rng), 0, { [DEER]: 10 }).bets[0]).not.toEqual(on({ [DEER]: 10 }));
  });

  it("places the smallest bet for whoever forgot", () => {
    const opened = endPhase(betting([DEER, GOURD, ROOSTER]), rng);
    for (const bets of opened.bets) expect(bets.reduce((a, b) => a + b)).toBe(10);
  });

  it("gives lucky money to a broke player, except after the last round", () => {
    const broke = bet(betting([DEER, DEER, DEER]), 0, { [CRAB]: START_COINS });
    expect(endPhase(broke, rng)).toMatchObject({ gifts: [GIFT, 0] });
    expect(endPhase(broke, rng).coins[0]).toBe(GIFT);
    const last = bet(betting([DEER, DEER, DEER], { round: 10 }), 0, { [CRAB]: START_COINS });
    expect(endPhase(last, rng)).toMatchObject({ gifts: [0, 0] });
    expect(endPhase(last, rng).coins[0]).toBe(0);
  });

  it("doubles wins with a star and again in the last round", () => {
    const starred = act(betting([CRAB, FISH, DEER]), 0, { type: "star" }, rng);
    expect(starred.stars).toEqual([1, 2]);
    expect(() => act(starred, 0, { type: "star" }, rng)).toThrow("invalidMove");
    expect(endPhase(bet(starred, 0, { [CRAB]: 20 }), rng).gains[0]).toBe(40);
    const last = act(betting([CRAB, FISH, DEER], { round: 10 }), 0, { type: "star" }, rng);
    expect(endPhase(bet(last, 0, { [CRAB]: 20 }), rng).gains[0]).toBe(80);
  });

  it("shows a peeked die only to the player who peeked", () => {
    const state = act(betting([CRAB, CRAB, CRAB], {}, 3), 1, { type: "peek" }, rng);
    expect(viewBauCua(state, 1)).toMatchObject({ dice: null, secret: CRAB });
    for (const seat of [0, 2, null]) {
      const view = viewBauCua(state, seat);
      expect(view).toMatchObject({ dice: null, secret: null });
      expect(view.peeked[1]).not.toBeNull();
    }
    expect(() => act(state, 1, { type: "peek" }, rng)).toThrow("invalidMove");
    expect(viewBauCua(endPhase(state, rng), 0).dice).toEqual([CRAB, CRAB, CRAB]);
  });
});

describe("bau cua bots", () => {
  it("makes sharper bots finish richer", () => {
    let [hard, medium] = [0, 0];
    for (let seed = 1; seed <= 200; seed++) {
      const wins = (level: BotLevel) => {
        const seat = seed % 2;
        const levels: BotLevel[] = seat === 0 ? [level, "easy"] : ["easy", level];
        const { coins } = playOut(levels, seed);
        return coins[seat]! > coins[1 - seat]! ? 1 : 0;
      };
      hard += wins("hard");
      medium += wins("medium");
    }
    expect(medium).toBeGreaterThan(110);
    expect(hard).toBeGreaterThan(medium);
  });

  it("uses up its peeks and stars instead of wasting them", () => {
    const states = Array.from({ length: 40 }, (_, seed) => playOut(["hard", "hard", "hard"], seed));
    const wasted = states.flatMap((state) => state.peeks).filter((left) => left > 0).length;
    expect(wasted).toBeLessThan(24);
  });
});
