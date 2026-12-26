import { describe, expect, it } from "vitest";
import { seededRng } from "./rng";
import { viewWerewolf, werewolf } from "./werewolf/game";
import {
  act as actWith,
  countVotes,
  createWerewolfState,
  endPhase,
  isGhost,
  winnerOf,
  winnersOf,
  type Phase,
  type WerewolfMove,
  type WerewolfState,
} from "./werewolf/logic";
import {
  DECK_PRESETS,
  ROLES,
  dealtDeck,
  deckProblem,
  formatDeck,
  isWolf,
  parseDeck,
  type Role,
} from "./werewolf/roles";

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
const act = (state: WerewolfState, seat: number, move: WerewolfMove, random = rng) =>
  actWith(state, seat, move, random);

/** Ván biết trước vai, đang ở đêm 1. */
function firstNight(roles = VILLAGE): WerewolfState {
  return endPhase({ ...createWerewolfState(roles.length, 90, rng), roles, dealt: roles }, rng);
}
const play = (state: WerewolfState, moves: [seat: number, move: WerewolfMove][]) =>
  moves.reduce((current, [seat, move]) => act(current, seat, move), state);
const pick = (target: number | null): WerewolfMove => ({ type: "pick", target });
const pair = (...targets: number[]): WerewolfMove => ({ type: "pair", targets });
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
      notes: [],
      ready: [],
      witch: null,
      charmed: [],
    });
    expect(viewWerewolf(night, SEER).notes).toEqual([
      { type: "seen", day: 1, target: WOLF, wolf: true },
    ]);

    const witch = until(night, "witch");
    expect(viewWerewolf(witch, WITCH).witch).toEqual({
      victim: VILLAGER,
      heal: true,
      poison: true,
      doomed: false,
    });
    expect(viewWerewolf(witch, SEER).witch).toBeNull();
    // Người chết thấy hết; thợ săn chưa bắn thì chưa được thấy.
    expect(rolesSeenBy(until(witch, "dawn"), VILLAGER)).toHaveLength(8);
    const hunter = until(everyoneVotes(firstNight(), HUNTER), "hunter");
    expect(rolesSeenBy(hunter, HUNTER)).toEqual([HUNTER]);
  });
});

describe("werewolf decks", () => {
  it("deals a playable deck for every preset and table size", () => {
    for (const preset of DECK_PRESETS) {
      for (let count = 5; count <= 12; count++) {
        const deck = dealtDeck(preset, count, rng);
        const special = deck.filter((role) => role !== "villager");
        expect(deck).toHaveLength(count);
        expect(deckProblem(special, count), `${preset} ${count}`).toBeNull();
        expect(parseDeck(formatDeck(special))).toHaveLength(special.length);
      }
    }
  });

  it("reads custom decks and refuses nonsense", () => {
    expect(parseDeck("wolf.wolf.seer")).toEqual(["wolf", "wolf", "seer"]);
    for (const bad of ["", "wolf.seer.seer", "wolf.villager", "wolf.dragon", "alpha.alpha"]) {
      expect(parseDeck(bad), bad).toBeNull();
    }
    expect(dealtDeck("alpha.girl", 6, rng).toSorted()).toEqual(
      ["alpha", "girl", "villager", "villager", "villager", "villager"].toSorted(),
    );
    const problem = (roles: string, count: number) =>
      werewolf.optionsProblem!({ discussSeconds: 90, roles }, count);
    expect(problem("seer", 6)).toBe("badDeck");
    expect(problem("wolf.wolf.seer", 5)).toBe("badDeck");
    expect(problem("wolf.seer.guard.witch.hunter.elder", 5)).toBe("badDeck");
    expect(problem("wolf.wolf.seer", 7)).toBeNull();
    expect(problem("random", 5)).toBeNull();
    // Lỡ lọt qua thì vẫn chia được bộ gợi ý.
    expect(dealtDeck("seer", 5, rng).some(isWolf)).toBe(true);
  });

  it("plays every role to the end with bots only", () => {
    const seen = new Set<Role>();
    for (let game = 0; game < 40; game++) {
      const random = seededRng(game);
      let state = werewolf.createState({
        playerCount: 5 + (game % 8),
        options: { discussSeconds: 90, roles: game % 2 ? "chaos" : "random" },
        startSeat: 0,
        rng: random,
      });
      state.dealt.forEach((role) => seen.add(role));
      for (let step = 0; state.phase !== "over"; step++) {
        expect(step).toBeLessThan(300);
        for (let round = 0; round < 3; round++) {
          for (const seat of werewolf.phase!(state).pending) {
            const move = werewolf.chooseMove({ state, seat, level: "medium", rng: random });
            state = werewolf.applyMove(state, seat, werewolf.moveSchema.parse(move), random);
          }
        }
        state = endPhase(state, random);
      }
      expect(Math.min(...werewolf.result(state)!.places)).toBe(1);
    }
    expect(ROLES.filter((role) => !seen.has(role))).toEqual([]);
  });
});

describe("werewolf special roles", () => {
  it("lets the alpha turn the prey into a wolf once, in secret", () => {
    const roles: Role[] = ["alpha", "wolf", "mayor", "seer", "villager", "villager", "villager"];
    const night = firstNight(roles);
    expect(() => act(night, 1, { type: "pick", target: 2, infect: true })).toThrow("invalidMove");
    const dawn = until(act(night, 0, { type: "pick", target: 2, infect: true }), "dawn");
    expect(dawn).toMatchObject({ news: [], powers: { infect: false } });
    expect(dawn.roles[2]).toBe("wolf");
    expect(viewWerewolf(dawn, 2)).toMatchObject({ role: "wolf", notes: [{ type: "turned" }] });
    // Cả làng vẫn tưởng đó là trưởng làng; bầy sói thì biết.
    expect(viewWerewolf(dawn, 3).players[2]!.role).toBe("mayor");
    expect(viewWerewolf(dawn, 0).players[2]!.role).toBe("wolf");
    expect(viewWerewolf(dawn, 3).deck.filter(isWolf)).toHaveLength(2);
    const next = until(dawn, "night");
    expect(() => act(next, 0, { type: "pick", target: 3, infect: true })).toThrow("invalidMove");
  });

  it("makes the pack unstoppable the night after the cub dies", () => {
    const roles: Role[] = ["wolf", "cub", "guard", "witch", "elder", "villager", "villager"];
    const night = until(everyoneVotes(firstNight(roles), 1), "night");
    expect(viewWerewolf(night, null).isRaging).toBe(true);
    const witch = until(
      play(night, [
        [0, pick(4)],
        [2, pick(4)],
      ]),
      "witch",
    );
    expect(viewWerewolf(witch, 3).witch).toMatchObject({ victim: 4, doomed: true });
    expect(() => act(witch, 3, { type: "potion", heal: true, poison: null })).toThrow();
    expect(until(witch, "dawn").news).toMatchObject([{ seat: 4, cause: "bite" }]);
    expect(until(until(witch, "dawn"), "night").isRaging).toBe(false);
  });

  it("hides the shadow wolf from the seer but not from the detective", () => {
    const roles: Role[] = ["shadow", "seer", "detective", "traitor", "villager", "villager"];
    const night = play(firstNight(roles), [
      [1, pick(0)],
      [2, pair(0, 4)],
    ]);
    expect(viewWerewolf(night, 1).notes).toMatchObject([{ target: 0, wolf: false }]);
    expect(viewWerewolf(night, 2).notes).toMatchObject([{ targets: [0, 4], same: false }]);
    expect(() => act(night, 2, pair(3, 4))).toThrow("invalidMove");
    expect(() => act(firstNight(roles), 2, pair(2, 4))).toThrow("invalidMove");
    // Kẻ phản bội biết sói, sói không biết kẻ phản bội.
    expect(viewWerewolf(night, 3).players[0]!.role).toBe("shadow");
    expect(viewWerewolf(night, 0).players[3]!.role).toBeNull();
  });

  it("spares the elder once and the prince once", () => {
    const roles: Role[] = ["wolf", "elder", "prince", "villager", "villager", "villager"];
    const first = until(act(firstNight(roles), 0, pick(1)), "dawn");
    expect(first.news).toEqual([]);
    expect(viewWerewolf(first, 1).notes).toMatchObject([{ type: "survived" }]);
    const verdict = endPhase(everyoneVotes(first, 2), rng);
    expect(viewWerewolf(verdict, 0)).toMatchObject({ news: [], isPardon: true, pardoned: 2 });
    expect(viewWerewolf(verdict, 0).players[2]).toMatchObject({ alive: true, role: "prince" });
    const second = until(act(until(verdict, "night"), 0, pick(1)), "dawn");
    expect(second.news).toMatchObject([{ seat: 1, cause: "bite" }]);
    expect(endPhase(everyoneVotes(second, 2), rng).news).toMatchObject([
      { seat: 2, cause: "vote" },
    ]);
  });

  it("counts the mayor's vote twice", () => {
    expect(countVotes([1, 0, null], 0)).toBe(1);
    expect(countVotes([1, "skip", null], 1)).toBeNull();
  });

  it("binds lovers: one dies, both die, and a mixed pair wins together", () => {
    const roles: Role[] = ["wolf", "cupid", "villager", "villager", "villager"];
    const night = act(firstNight(roles), 1, pair(0, 2));
    expect(viewWerewolf(night, 0).notes).toMatchObject([{ type: "lover", target: 2 }]);
    expect(viewWerewolf(night, 1).notes).toEqual([]);
    const verdict = endPhase(everyoneVotes(night, 2), rng);
    expect(verdict.news).toMatchObject([
      { seat: 2, cause: "vote" },
      { seat: 0, cause: "heartbreak" },
    ]);
    const last = { ...night, alive: [true, false, true, false, false] };
    expect(winnerOf(last)).toBe("lovers");
    expect(winnersOf({ ...last, winner: "lovers" })).toEqual([0, 2]);
    // Thần tình yêu chỉ thức đêm đầu.
    expect(() =>
      act(until(night, "discuss") && until(everyoneVotes(night, 3), "night"), 1, pair(3, 4)),
    ).toThrow();
  });

  it("lets the girl peek at a wolf, and sometimes pay for it", () => {
    const roles: Role[] = ["wolf", "girl", "villager", "villager", "villager"];
    const lucky = act(firstNight(roles), 1, { type: "peek" }, () => 0.99);
    const [note] = viewWerewolf(lucky, 1).notes;
    expect(note).toMatchObject({
      type: "glimpsed",
      targets: expect.arrayContaining([0]) as number[],
    });
    expect(until(act(lucky, 0, pick(2)), "dawn").news).toMatchObject([{ seat: 2 }]);
    const caught = act(firstNight(roles), 1, { type: "peek" }, () => 0.1);
    expect(until(act(caught, 0, pick(2)), "dawn").news).toMatchObject([{ seat: 1, cause: "bite" }]);
  });

  it("burns a wolf with holy water, or the priest who missed", () => {
    const roles: Role[] = [
      "wolf",
      "wolf",
      "priest",
      "villager",
      "villager",
      "villager",
      "villager",
    ];
    expect(until(act(firstNight(roles), 2, pick(0)), "dawn").news).toMatchObject([
      { seat: 0, cause: "holy" },
    ]);
    expect(until(act(firstNight(roles), 2, pick(3)), "dawn").news).toMatchObject([
      { seat: 2, cause: "backfire" },
    ]);
    const saved = until(until(act(firstNight(roles), 2, pick(null)), "dawn"), "night");
    expect(viewWerewolf(saved, 2).canAct).toBe(true);
  });

  it("silences a player for one day, in talk and in chat", () => {
    const roles: Role[] = ["wolf", "silencer", "villager", "villager", "villager", "villager"];
    const day = until(act(firstNight(roles), 1, pick(2)), "discuss");
    const talk: WerewolfMove = { type: "say", claim: "innocent", target: null };
    expect(() => act(day, 2, talk)).toThrow("silenced");
    expect(werewolf.chatRule!(day, 2)).toBeNull();
    expect(werewolf.chatRule!(day, 3)).toEqual({ channel: "all" });
    expect(act(until(day, "vote"), 2, vote(0)).votes[2]).toBe(0);
    const night = until(day, "night");
    expect(() => act(night, 1, pick(2))).toThrow("sameSilence");
    expect(werewolf.chatRule!(until(night, "discuss"), 2)).toEqual({ channel: "all" });
  });

  it("keeps the killer alive through bites until only one other is left", () => {
    const roles: Role[] = ["wolf", "killer", "guard", "villager", "villager", "villager"];
    const dawn = until(
      play(firstNight(roles), [
        [0, pick(1)],
        [1, pick(3)],
      ]),
      "dawn",
    );
    expect(dawn.news).toMatchObject([{ seat: 3, cause: "stab" }]);
    const alive = (...seats: number[]) => ({
      ...dawn,
      alive: roles.map((_, seat) => seats.includes(seat)),
    });
    expect(winnerOf(alive(0, 1, 4))).toBeNull();
    expect(winnerOf(alive(1, 4, 5))).toBeNull();
    expect(winnerOf(alive(0, 1))).toBe("killer");
    const guarded = play(firstNight(roles), [
      [1, pick(3)],
      [2, pick(3)],
    ]);
    expect(until(guarded, "dawn").news).toEqual([]);
  });

  it("wins for the piper once everyone alive is charmed", () => {
    const roles: Role[] = ["wolf", "piper", "villager", "villager", "villager"];
    const day = until(act(firstNight(roles), 1, pair(0, 2)), "discuss");
    expect(viewWerewolf(day, 2).notes).toMatchObject([{ type: "charmed" }]);
    expect(viewWerewolf(day, 3)).toMatchObject({ notes: [], charmed: [] });
    expect(viewWerewolf(day, 1).charmed).toEqual([0, 2]);
    const night = until(day, "night");
    expect(() => act(night, 1, pair(0, 3))).toThrow("invalidMove");
    expect(until(act(night, 1, pair(3, 4)), "over").winner).toBe("piper");
  });

  it("lets people claim only roles that are in the game", () => {
    const day = until(firstNight(), "discuss");
    const claim = (role: Role): WerewolfMove => ({
      type: "say",
      claim: "role",
      target: null,
      role,
    });
    expect(act(day, WOLF, claim("hunter")).statements).toMatchObject([
      { seat: WOLF, claim: "role", role: "hunter" },
    ]);
    expect(() => act(day, WOLF, claim("piper"))).toThrow("invalidMove");
  });
});
