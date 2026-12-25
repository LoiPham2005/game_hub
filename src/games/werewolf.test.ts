import { describe, expect, it } from "vitest";
import { seededRng } from "./rng";
import { viewWerewolf } from "./werewolf/game";
import {
  act,
  countVotes,
  createWerewolfState,
  deckFor,
  endPhase,
  isGhost,
  winnerOf,
  type Phase,
  type Role,
  type WerewolfMove,
  type WerewolfState,
} from "./werewolf/logic";

const rng = seededRng(1);
const VILLAGE: Role[] = ["wolf", "wolf", "seer", "guard", "witch", "hunter", "jester", "villager"];
const [WOLF, WOLF2, SEER, GUARD, WITCH, HUNTER, JESTER, VILLAGER] = VILLAGE.map((_, i) => i) as [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** Ván 8 người biết trước vai, đang ở đêm 1. */
function firstNight(roles = VILLAGE): WerewolfState {
  return endPhase({ ...createWerewolfState(roles.length, 90, rng), roles }, rng);
}
const play = (state: WerewolfState, moves: [seat: number, move: WerewolfMove][]) =>
  moves.reduce((current, [seat, move]) => act(current, seat, move), state);
const pick = (target: number | null): WerewolfMove => ({ type: "pick", target });
const vote = (target: number | null): WerewolfMove => ({ type: "vote", target });
/** Kết thúc chặng liên tiếp cho tới khi vào `phase`. */
function until(state: WerewolfState, phase: Phase): WerewolfState {
  for (let i = 0; i < 12 && state.phase !== phase; i++) state = endPhase(state, rng);
  expect(state.phase).toBe(phase);
  return state;
}
const everyoneVotes = (state: WerewolfState, target: number) =>
  play(
    until(state, "vote"),
    state.roles.flatMap((_, seat): [number, WerewolfMove][] =>
      state.alive[seat] ? [[seat, vote(target)]] : [],
    ),
  );

describe("werewolf", () => {
  it("deals a full deck with the wolves outnumbered", () => {
    for (let count = 5; count <= 12; count++) {
      const deck = deckFor(count);
      expect(deck).toHaveLength(count);
      expect(deck.filter((role) => role === "wolf").length * 2).toBeLessThan(count);
    }
  });

  it("bites the wolves' choice, latest pick breaking a tie", () => {
    const night = play(firstNight(), [
      [WOLF, pick(SEER)],
      [WOLF2, pick(VILLAGER)],
    ]);
    expect(until(night, "dawn").news).toMatchObject([{ seat: VILLAGER, cause: "bite" }]);
  });

  it("saves a guarded or healed victim, and never guards twice in a row", () => {
    const bitten = act(firstNight(), WOLF, pick(SEER));
    const guarded = until(act(bitten, GUARD, pick(SEER)), "dawn");
    expect(guarded.news).toEqual([]);
    const secondNight = until(guarded, "night");
    expect(() => act(secondNight, GUARD, pick(SEER))).toThrow("sameGuard");

    const witch = until(bitten, "witch");
    const healed = act(witch, WITCH, { type: "potion", heal: true, poison: WOLF });
    expect(endPhase(healed, rng).news).toMatchObject([{ seat: WOLF, cause: "poison" }]);
    const nextNight = until(act(until(healed, "night"), WOLF2, pick(SEER)), "witch");
    // Hết thuốc cả hai bình thì đêm sau phù thuỷ không còn việc.
    expect(() => act(nextNight, WITCH, { type: "potion", heal: true, poison: null })).toThrow();
  });

  it("rejects moves from the wrong role, the dead and repeated visions", () => {
    const night = firstNight();
    expect(() => act(night, VILLAGER, pick(WOLF))).toThrow("notYourTurn");
    expect(() => act(night, WOLF, pick(WOLF2))).toThrow("invalidMove");
    const seen = act(night, SEER, pick(WOLF));
    expect(() => act(seen, SEER, pick(WOLF2))).toThrow("invalidMove");
    const day = until(act(night, WOLF, pick(VILLAGER)), "vote");
    expect(() => act(day, VILLAGER, vote(WOLF))).toThrow("notYourTurn");
    expect(() => act(day, SEER, vote(VILLAGER))).toThrow("invalidMove");
  });

  it("burns only a clear majority", () => {
    expect(countVotes([1, 1, 0, null])).toBe(1);
    expect(countVotes([1, 0, null])).toBeNull();
    expect(countVotes([1, "skip", null])).toBeNull();
    expect(countVotes([null, null])).toBeNull();
  });

  it("lets the hunter shoot when burned, but not when poisoned", () => {
    const burned = everyoneVotes(firstNight(), HUNTER);
    const hunter = until(burned, "hunter");
    expect(isGhost(hunter, HUNTER)).toBe(false);
    const shot = endPhase(act(hunter, HUNTER, pick(WOLF)), rng);
    expect(shot).toMatchObject({ phase: "shot", news: [{ seat: WOLF, cause: "shot" }] });
    expect(endPhase(shot, rng).phase).toBe("night");

    const witch = until(firstNight(), "witch");
    const poisoned = act(witch, WITCH, { type: "potion", heal: false, poison: HUNTER });
    expect(endPhase(endPhase(poisoned, rng), rng).phase).toBe("discuss");
  });

  it("ends when a side wins, and gives the burned jester a lone win", () => {
    expect(until(everyoneVotes(firstNight(), JESTER), "over").winner).toBe("jester");
    const alive = (...seats: number[]) => ({
      ...firstNight(),
      alive: VILLAGE.map((_, seat) => seats.includes(seat)),
    });
    expect(winnerOf(alive(SEER, VILLAGER))).toBe("village");
    expect(winnerOf(alive(WOLF, SEER))).toBe("wolves");
    expect(winnerOf(alive(WOLF, SEER, VILLAGER))).toBeNull();
  });

  it("sends each viewer only what they may know", () => {
    const night = play(firstNight(), [
      [WOLF, pick(VILLAGER)],
      [SEER, pick(WOLF)],
    ]);
    const rolesSeenBy = (state: WerewolfState, seat: number | null) =>
      viewWerewolf(state, seat).players.flatMap(({ role }, index) => (role ? [index] : []));
    expect(rolesSeenBy(night, null)).toEqual([]);
    expect(rolesSeenBy(night, SEER)).toEqual([SEER]);
    expect(rolesSeenBy(night, WOLF)).toEqual([WOLF, WOLF2]);
    expect(viewWerewolf(night, VILLAGER)).toMatchObject({
      wolfPicks: null,
      sightings: [],
      ready: [],
      witch: null,
      guard: null,
    });
    expect(viewWerewolf(night, SEER).sightings).toEqual([{ day: 1, target: WOLF, wolf: true }]);

    const witch = until(night, "witch");
    expect(viewWerewolf(witch, WITCH).witch).toEqual({
      victim: VILLAGER,
      heal: true,
      poison: true,
    });
    expect(viewWerewolf(witch, SEER).witch).toBeNull();
    // Người chết thấy hết; thợ săn chưa bắn thì chưa được thấy.
    expect(rolesSeenBy(until(witch, "dawn"), VILLAGER)).toHaveLength(8);
    const hunter = until(everyoneVotes(firstNight(), HUNTER), "hunter");
    expect(rolesSeenBy(hunter, HUNTER)).toEqual([HUNTER]);
  });
});
