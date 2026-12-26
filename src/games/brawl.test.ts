import { describe, expect, it } from "vitest";
import { chooseBrawlMove } from "./brawl/bot";
import { ARENA, NEUTRAL, SPECIAL_COST, type Control, type Fighter } from "./brawl/fighter";
import { brawl } from "./brawl/game";
import {
  INTRO_TICKS,
  PICK_TICKS,
  ROUND_TICKS,
  applyBrawlMove,
  createBrawlState,
  tickBrawl,
  type BrawlState,
} from "./brawl/logic";
import { FIGHTERS, attackOf, type FighterId } from "./brawl/moves";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const rng = seededRng(1);
type Script = (tick: number) => Partial<Control>;

function start(picks: [FighterId, FighterId] = ["dragon", "tiger"], gap = 80): BrawlState {
  let state = createBrawlState(2, "temple");
  picks.forEach((fighter, seat) => {
    state = applyBrawlMove(state, seat, { type: "pick", fighter });
  });
  for (let i = 0; i < INTRO_TICKS + 1; i++) state = tickBrawl(state, rng);
  expect(state.phase).toBe("fight");
  return place(state, [{ x: -gap / 2 }, { x: gap / 2 }]);
}

const place = (state: BrawlState, changes: Partial<Fighter>[]): BrawlState => ({
  ...state,
  fighters: state.fighters.map((fighter, seat) => ({ ...fighter, ...changes[seat] })),
});

function play(before: BrawlState, ticks: number, scripts: Script[]): BrawlState {
  let state = before;
  for (let i = 0; i < ticks; i++) {
    scripts.forEach((script, seat) => {
      const { ack } = state.controls[seat]!;
      const move = { type: "control", seq: ack + 1, ...NEUTRAL, ...script(i) } as const;
      state = applyBrawlMove(state, seat, move);
    });
    state = tickBrawl(state, rng);
  }
  return state;
}
const still: Script = () => ({});
const once =
  (control: Partial<Control>): Script =>
  (tick) =>
    tick === 0 ? control : {};
const hold =
  (control: Partial<Control>): Script =>
  () =>
    control;

describe("brawl", () => {
  it("picks a fighter for whoever does not choose in time", () => {
    let state = applyBrawlMove(createBrawlState(2, "temple"), 0, {
      type: "pick",
      fighter: "crane",
    });
    for (let i = 0; i < PICK_TICKS; i++) state = tickBrawl(state, rng);
    expect(state.phase).toBe("intro");
    expect(state.picks[0]).toBe("crane");
    expect(FIGHTERS).toContain(state.picks[1]);
    expect(state.fighters.map(({ x }) => Math.sign(x))).toEqual([-1, 1]);
  });

  it("lands a punch only within reach", () => {
    expect(play(start(), 8, [once({ press: "punch" }), still]).fighters[1]!.hp).toBeLessThan(100);
    const far = start(["dragon", "tiger"], 300);
    expect(play(far, 8, [once({ press: "punch" }), still]).fighters[1]!.hp).toBe(100);
  });

  it("chains punches after a hit but not after a miss", () => {
    const spam: Script = (tick) => ({ press: tick % 3 === 0 ? "punch" : null });
    const seen = (state: BrawlState) => {
      const actions = new Set<string>();
      let now = state;
      for (let i = 0; i < 20; i++) {
        now = play(now, 1, [() => spam(i), still]);
        actions.add(now.fighters[0]!.action);
      }
      return actions;
    };
    expect(seen(start())).toContain("jab3");
    expect(seen(start(["dragon", "tiger"], 400))).not.toContain("jab2");
  });

  it("blocks almost all damage, until the guard breaks", () => {
    const hit = play(start(), 14, [once({ press: "kick" }), still]);
    const blocked = play(start(), 14, [once({ press: "kick" }), hold({ block: true })]);
    expect(blocked.fighters[1]!.hp).toBeGreaterThan(hit.fighters[1]!.hp + 5);

    let state = start();
    let isBroken = false;
    for (let i = 0; i < 200 && !isBroken; i++) {
      state = play(state, 1, [
        () => ({ x: 1, press: i % 14 === 0 ? "kick" : null }),
        hold({ block: true }),
      ]);
      isBroken = state.fighters[1]!.action === "dizzy";
    }
    expect(isBroken).toBe(true);
  });

  it("ducks under a high kick and jumps over a sweep", () => {
    const ducked = play(start(), 14, [once({ press: "kick" }), hold({ down: true })]);
    expect(ducked.fighters[1]!.hp).toBe(100);
    const sweep = once({ press: "kick", down: true });
    expect(play(start(), 14, [sweep, still]).fighters[1]!.hp).toBeLessThan(100);
    expect(play(start(), 14, [sweep, once({ up: true })]).fighters[1]!.hp).toBe(100);
  });

  it("spends energy on a special and refuses it when low", () => {
    const poor = play(start(), 3, [once({ press: "special" }), still]);
    expect(poor.fighters[0]!.action).toBe("idle");
    const ready = place(start(["dragon", "tiger"], 400), [{ x: -200, energy: 60 }, { x: 200 }]);
    const fired = play(ready, 10, [once({ press: "special" }), still]);
    expect(fired.fighters[0]!.energy).toBe(60 - SPECIAL_COST);
    expect(fired.fireballs).toHaveLength(1);
    expect(play(fired, 20, [still, still]).fighters[1]!.hp).toBeLessThan(100);
  });

  it.each(FIGHTERS)("lands the special and the super of %s", (id) => {
    for (const energy of [SPECIAL_COST, 100]) {
      const state = place(start([id, "tiger"]), [{ energy }, {}]);
      const { hp } = play(state, 24, [once({ press: "special" }), still]).fighters[1]!;
      const { damage } = attackOf(id, energy === 100 ? "super" : "special");
      expect(100 - hp).toBeGreaterThan(damage * 0.85);
    }
  });

  it("never lets one combo take the whole health bar", () => {
    let state = place(start(["tiger", "dragon"]), [{ energy: 100 }, {}]);
    let most = 0;
    for (let i = 0; i < 400 && state.phase === "fight"; i++) {
      const before = state.fighters[1]!;
      state = play(state, 1, [
        () => ({ x: 1, press: i % 2 ? "punch" : i % 5 === 0 ? "special" : "kick" }),
        still,
      ]);
      const now = state.fighters[1]!;
      if (before.taken === 0 && now.taken > 0) most = Math.max(most, before.hp);
      if (now.taken > 0) expect(most - now.hp).toBeLessThan(75);
      if (now.taken === 0) most = 0;
    }
  });

  it("keeps fighters inside the arena and apart", () => {
    let state = start();
    for (let i = 0; i < 300; i++) {
      state = play(state, 1, [
        () => ({ x: -1, press: i % 9 === 0 ? "punch" : null }),
        () => ({ x: -1, up: i % 30 === 0, press: i % 7 === 0 ? "kick" : null }),
      ]);
      for (const { x, y } of state.fighters) {
        expect(Math.abs(x)).toBeLessThanOrEqual(ARENA);
        expect(y).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("gives the round on points when time runs out, and the match after two rounds", () => {
    let state = place(start(["dragon", "tiger"], 600), [{ hp: 80 }, { hp: 50 }]);
    state = play({ ...state, clock: 3 }, 4, [still, still]);
    expect([state.phase, state.wins]).toEqual(["ko", [1, 0]]);
    while (state.phase !== "fight") state = tickBrawl(state, rng);
    expect(state.round).toBe(2);
    expect(state.clock).toBeGreaterThan(ROUND_TICKS - 5);
    expect(state.fighters.map(({ hp }) => hp)).toEqual([100, 100]);
    state = place(state, [{ x: -40 }, { x: 40, hp: 1 }]);
    state = play(state, 8, [once({ press: "punch" }), still]);
    while (state.phase === "ko") state = tickBrawl(state, rng);
    expect(brawl.result(state)).toEqual({ places: [1, 2] });
  });

  it("ends a match of endless draws", () => {
    let state = createBrawlState(2, "bamboo");
    for (let i = 0; i < 12_000 && !state.places; i++) state = tickBrawl(state, rng);
    expect(state.places).toEqual([1, 1]);
  });

  it("does not leak queued commands or grow large", () => {
    const state = applyBrawlMove(start(), 1, { type: "control", seq: 999, ...NEUTRAL, x: -1 });
    const view = brawl.viewFor(state, null);
    expect(view).not.toHaveProperty("controls");
    expect(JSON.stringify(view).length).toBeLessThan(2_500);
  });

  it("makes stronger bots win", () => {
    const duel = (levels: [BotLevel, BotLevel], seed: number) => {
      const dice = seededRng(seed);
      let state = createBrawlState(1, "temple");
      const picks = [FIGHTERS[seed % 4]!, FIGHTERS[(seed >> 2) % 4]!];
      picks.forEach((fighter, seat) => {
        state = applyBrawlMove(state, seat, { type: "pick", fighter });
      });
      while (!state.places) {
        for (const seat of [0, 1]) {
          const move = chooseBrawlMove(state, seat, levels[seat]!, dice);
          if (state.phase !== "over") state = applyBrawlMove(state, seat, move);
        }
        state = tickBrawl(state, dice);
      }
      return state.places;
    };
    let wins = 0;
    for (let seed = 0; seed < 32; seed++) {
      const strong = seed % 2;
      wins += Number(duel(strong ? ["easy", "hard"] : ["hard", "easy"], seed)[strong] === 1);
    }
    expect(wins).toBeGreaterThan(28);
  });
});
