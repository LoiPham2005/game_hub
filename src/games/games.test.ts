import { describe, expect, it } from "vitest";
import { chooseCaroMove } from "./caro/bot";
import { CARO_SIZE, createCaroState, placeStone, type CaroRule } from "./caro/logic";
import {
  GATE,
  STABLE,
  applyRoll,
  applyStep,
  createLudoState,
  hasWon,
  movablePieces,
  type LudoState,
} from "./ludo/logic";
import { GAME_CATALOG, GAME_IDS, isCoop } from "./catalog";
import { GAME_REGISTRY } from "./registry";
import { seededRng } from "./rng";
import { tienlen } from "./tienlen/game";
import { arrangeHand, playableCombos } from "./tienlen/combos";
import { beats, classify, isChop, pass, play, playError, type TienLenState } from "./tienlen/logic";
import { BOT_LEVELS } from "./types";

const at = (row: number, col: number) => row * CARO_SIZE + col;

/** Đặt lần lượt từng quân: [ô, ghế]. */
function caroWith(stones: [number, number][], rule: CaroRule = "free") {
  return stones.reduce(
    (state, [cell, seat]) => placeStone(state, seat, cell),
    createCaroState(rule, 0),
  );
}

describe("every game", () => {
  it.each(GAME_IDS)("%s: catalog matches its definition", (id) => {
    const game = GAME_REGISTRY[id];
    const info = GAME_CATALOG[id];
    expect([game.id, game.minPlayers, game.maxPlayers]).toEqual([
      info.id,
      info.minPlayers,
      info.maxPlayers,
    ]);
    for (const option of info.options) {
      for (const value of option.values) {
        expect(game.optionsSchema.safeParse({ [option.key]: value }).success).toBe(true);
      }
      expect(game.optionsSchema.parse({})).toMatchObject({ [option.key]: option.defaultValue });
    }
  });

  it.each(GAME_IDS)("%s: bots always finish with legal moves", { timeout: 30_000 }, (id) => {
    const game = GAME_REGISTRY[id];
    // Ván cờ dài hơn trăm nước, mỗi nước máy phải nghĩ, nên chơi ít ván hơn.
    const rounds = id === "chess" || id === "xiangqi" ? 8 : 24;
    for (let seed = 1; seed <= rounds; seed++) {
      const rng = seededRng(seed);
      const playerCount = game.minPlayers + (seed % (game.maxPlayers - game.minPlayers + 1));
      const options = game.optionsSchema.parse({});
      let state = game.createState({ playerCount, options, startSeat: 0, rng });
      const level = BOT_LEVELS[seed % 2]!;
      let steps = 0;
      while (!game.result(state)) {
        if (game.realtime) {
          for (const seat of game.realtime.idleSeats(state)) {
            const move = game.moveSchema.parse(game.chooseMove({ state, seat, level, rng }));
            state = game.applyMove(state, seat, move, rng);
          }
          const before = JSON.stringify(state);
          const next = game.realtime.tick(state, rng);
          expect(JSON.stringify(state)).toBe(before);
          state = next;
          // Chỉ để bắt ván chạy mãi: đập niêu đất 8 người 2 vòng dài tối đa hơn 11.000 nhịp.
          expect(++steps).toBeLessThan(12_000);
          continue;
        }
        const pending = game.phase?.(state).pending;
        if (pending?.length === 0) {
          state = game.endPhase!(state, rng);
          continue;
        }
        const seat = pending ? pending[steps % pending.length]! : game.currentSeat(state)!;
        const move = game.moveSchema.parse(game.chooseMove({ state, seat, level, rng }));
        const before = JSON.stringify(state);
        const next = game.applyMove(state, seat, move, rng);
        expect(JSON.stringify(state)).toBe(before);
        state = next;
        expect(++steps).toBeLessThan(5000);
      }
      const { places } = game.result(state)!;
      expect(places).toHaveLength(playerCount);
      if (isCoop(id, options as Record<string, unknown>)) {
        expect(new Set(places).size).toBe(1);
        expect([1, 2]).toContain(places[0]);
      } else expect(Math.min(...places)).toBe(1);
    }
  });
});

describe("caro", () => {
  const five: [number, number][] = [3, 4, 5, 6, 7].map((col) => [at(7, col), 0]);

  it("wins with five in a row", () => {
    const state = caroWith(five);
    expect(state.winner).toBe(0);
    expect(state.winLine).toHaveLength(5);
  });

  it("ignores five blocked at both ends only under the blocked rule", () => {
    const blocked: [number, number][] = [[at(7, 2), 1], [at(7, 8), 1], ...five];
    expect(caroWith(blocked).winner).toBe(0);
    expect(caroWith(blocked, "blocked").winner).toBeNull();
    expect(caroWith(blocked.slice(1), "blocked").winner).toBe(0);
  });

  it("does not wrap lines around the board edge", () => {
    const wrapped: [number, number][] = [
      [at(3, 13), 0],
      [at(3, 14), 0],
      [at(4, 0), 0],
      [at(4, 1), 0],
      [at(4, 2), 0],
    ];
    expect(caroWith(wrapped).winner).toBeNull();
  });

  it.each(BOT_LEVELS)("%s bot takes an immediate win", (level) => {
    const state = caroWith([...five.slice(0, 4), [at(7, 2), 1], [at(9, 9), 1], [at(10, 9), 1]]);
    expect(chooseCaroMove(state, 0, level, seededRng(1))).toBe(at(7, 7));
  });

  it.each(["medium", "hard"] as const)("%s bot blocks an open three", (level) => {
    const state = caroWith([
      [at(7, 5), 0],
      [at(0, 0), 1],
      [at(7, 6), 0],
      [at(14, 14), 1],
      [at(7, 7), 0],
    ]);
    const near = [3, 4, 8, 9].map((col) => at(7, col));
    expect(near).toContain(chooseCaroMove(state, 1, level, seededRng(1)));
  });

  it("hard beats easy", () => {
    let wins = 0;
    for (let game = 0; game < 4; game++) {
      const rng = seededRng(game + 50);
      let state = createCaroState("free", game % 2);
      while (state.winner === null && state.moves.length < 225) {
        const level = state.turn === 0 ? "hard" : "easy";
        state = placeStone(state, state.turn, chooseCaroMove(state, state.turn, level, rng, 40));
      }
      if (state.winner === 0) wins++;
    }
    expect(wins).toBe(4);
  }, 60_000);
});

describe("ludo", () => {
  const withPieces = (pieces: number[][], turn = 0): LudoState => ({
    ...createLudoState(pieces.length, pieces[0]!.length, turn),
    pieces,
  });

  it("leaves the stable only on 1 or 6, and 6 grants another roll", () => {
    const start = createLudoState(2, 2, 0);
    expect(applyRoll(start, 3)).toMatchObject({ phase: "roll", turn: 1 });
    expect(applyStep(applyRoll(start, 1), 0)).toMatchObject({
      turn: 1,
      pieces: [
        [0, -1],
        [-1, -1],
      ],
    });
    expect(applyStep(applyRoll(start, 6), 0)).toMatchObject({ turn: 0, phase: "roll" });
  });

  it("cannot jump over any piece", () => {
    // Ghế 1 ngồi đối diện: ô 31 của họ trùng ô 3 của ghế 0.
    const state = withPieces([
      [0, -1],
      [31, -1],
    ]);
    expect(movablePieces(applyRoll(state, 5))).toEqual([]);
    expect(movablePieces(applyRoll(state, 2))).toEqual([0]);
  });

  it("protects a horse on a shield and rerolls on a star, only on the lucky board", () => {
    // Ô 4 là khiên, ô 9 là sao; ghế 1 ngồi đối diện nên tiến độ 32 chính là ô 4.
    const shielded = withPieces([
      [0, -1],
      [32, -1],
    ]);
    expect(movablePieces(applyRoll(shielded, 4))).toEqual([0]);
    expect(applyRoll({ ...shielded, isLucky: true }, 4)).toMatchObject({ phase: "roll", turn: 1 });

    const nearStar = withPieces([
      [7, -1],
      [-1, -1],
    ]);
    expect(applyStep(applyRoll(nearStar, 2), 0).turn).toBe(1);
    expect(applyStep(applyRoll({ ...nearStar, isLucky: true }, 2), 0).turn).toBe(0);
  });

  it("kicks an opponent on an exact landing", () => {
    const next = applyStep(
      applyRoll(
        withPieces([
          [0, -1],
          [31, -1],
        ]),
        3,
      ),
      0,
    );
    expect(next.pieces).toEqual([
      [3, -1],
      [STABLE, -1],
    ]);
    expect(next.lastStep?.kicked).toEqual({ seat: 1, piece: 0 });
  });

  it("climbs home by exact count without jumping its own pieces", () => {
    const home = applyStep(
      applyRoll(
        withPieces([
          [GATE - 2, 0],
          [-1, -1],
        ]),
        5,
      ),
      0,
    );
    expect(home.pieces[0]).toEqual([GATE + 3, 0]);
    expect(
      movablePieces(
        applyRoll(
          withPieces([
            [GATE + 3, 0],
            [-1, -1],
          ]),
          4,
        ),
      ),
    ).toEqual([1]);
    expect(
      movablePieces(
        applyRoll(
          withPieces([
            [GATE + 3, GATE],
            [-1, -1],
          ]),
          4,
        ),
      ),
    ).toEqual([]);
  });

  it("wins when the pieces fill the highest levels", () => {
    expect(hasWon([GATE + 6, GATE + 5])).toBe(true);
    expect(hasWon([GATE + 6, GATE + 4])).toBe(false);
    expect(hasWon([GATE + 6, GATE + 5, GATE + 4, GATE + 3])).toBe(true);
  });
});

describe("tien len", () => {
  /** "3s" → số lá. */
  const card = (text: string) => {
    const ranks = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"];
    return ranks.indexOf(text.slice(0, -1)) * 4 + "scdh".indexOf(text.slice(-1));
  };
  const cards = (text: string) => text.split(" ").map(card);
  const combo = (text: string) => classify(cards(text))!;

  it("classifies combinations", () => {
    expect(combo("3s 3h").kind).toBe("pair");
    expect(combo("Js Qh Kd").kind).toBe("straight");
    expect(combo("5s 5h 6d 6c 7s 7h")).toMatchObject({ kind: "pairRun", length: 3 });
    expect(classify(cards("Ks As 2s"))).toBeNull();
    expect(classify(cards("3s 4s"))).toBeNull();
    expect(classify(cards("3s 3h 4s"))).toBeNull();
  });

  it("compares and chops", () => {
    expect(beats(combo("5h"), combo("5d"))).toBe(true);
    expect(beats(combo("4s 5s 6h"), combo("4h 5h 6d"))).toBe(true);
    expect(beats(combo("4s 5s 6s 7s"), combo("4h 5h 6d"))).toBe(false);
    const run3 = combo("3s 3c 4s 4c 5s 5c");
    const run4 = combo("3s 3c 4s 4c 5s 5c 6s 6c");
    const quad = combo("7s 7c 7d 7h");
    expect(beats(run3, combo("2h"))).toBe(true);
    expect(beats(run3, combo("Ah"))).toBe(false);
    expect(beats(run3, combo("2s 2h"))).toBe(false);
    expect(beats(quad, combo("2s 2h"))).toBe(true);
    expect(beats(quad, run3)).toBe(true);
    expect(beats(run4, quad)).toBe(true);
    expect(beats(quad, run4)).toBe(false);
  });

  const table = (hands: string[], extra: Partial<TienLenState> = {}): TienLenState => ({
    hands: hands.map(cards),
    turn: 0,
    round: [],
    passed: hands.map(() => false),
    finished: [],
    mustInclude: null,
    lastPass: null,
    played: [],
    ...extra,
  });

  it("requires the lowest card on the opening play", () => {
    const state = table(["3s 5h", "4s 6s"], { mustInclude: card("3s") });
    expect(() => play(state, cards("5h"))).toThrow("mustIncludeLowest");
    expect(play(state, cards("3s")).turn).toBe(1);
  });

  it("keeps passed players out until the round ends", () => {
    let state = play(table(["3s 9s", "4s 6s", "5s 7s"]), cards("3s"));
    state = pass(state);
    state = play(state, cards("5s"));
    expect(state.turn).toBe(0);
    state = pass(state);
    expect(state).toMatchObject({ turn: 2, round: [], passed: [false, false, false] });
  });

  it("hands the lead to the next player when the round winner is out of cards", () => {
    let state = play(table(["9s", "4s 6s", "5s 7s"]), cards("9s"));
    state = pass(pass(state));
    expect(state).toMatchObject({ turn: 1, round: [], finished: [0] });
  });

  it("never leaks other hands to players or spectators", () => {
    const state = tienlen.createState({
      playerCount: 4,
      options: {},
      startSeat: 0,
      rng: seededRng(7),
    });
    const view = tienlen.viewFor(state, 2);
    expect(view.hand).toEqual(state.hands[2]);
    expect(view).not.toHaveProperty("hands");
    expect(view.revealed).toBeNull();
    expect(tienlen.viewFor(state, null).hand).toEqual([]);
  });

  it("suggests only playable combos, smallest first, bombs last", () => {
    const hand = [...cards("3s 3c 4s 5s 9s 9c 9d 9h As 2s")].sort((a, b) => a - b);
    const free = playableCombos(hand, null, null);
    expect(free[0]).toEqual(cards("3s 4s 5s"));
    const overAce = playableCombos(hand, cards("Ac"), null);
    expect(overAce).toEqual([cards("2s")]);
    const overTwo = playableCombos(hand, cards("2h"), null);
    expect(overTwo).toEqual([cards("9s 9c 9d 9h")]);
    for (const combo of free) expect(playError(combo, null, null)).toBeNull();
    expect(
      playableCombos(hand, null, cards("3s")[0]!).every((c) => c.includes(cards("3s")[0]!)),
    ).toBe(true);
  });

  it("groups a hand by combo without losing a card", () => {
    const hand = [...cards("3s 4s 5s 6s 9s 9c 9d 9h Js Jc As 2s 2h")].sort((a, b) => a - b);
    const groups = arrangeHand(hand);
    expect(groups).toEqual([
      cards("9s 9c 9d 9h"),
      cards("3s 4s 5s 6s"),
      cards("Js Jc"),
      cards("As"),
      cards("2s 2h"),
    ]);
    expect(groups.flat().sort((a, b) => a - b)).toEqual(hand);
  });

  it("calls it a chop only when a bomb lands on a two or a bomb", () => {
    const quad = cards("9s 9c 9d 9h");
    expect(isChop(quad, cards("2s"))).toBe(true);
    expect(isChop(cards("3s 3c 4s 4c 5s 5c 6s 6c"), quad)).toBe(true);
    expect(isChop(cards("2h"), cards("2s"))).toBe(false);
  });
});
