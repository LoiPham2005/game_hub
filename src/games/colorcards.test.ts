import { describe, expect, it } from "vitest";
import {
  DECK,
  DRAW_TWO,
  REVERSE,
  SKIP,
  WILD,
  WILD_FOUR,
  cardWith,
  colorOf,
  faceOf,
  handPoints,
} from "./colorcards/cards";
import { colorcards, type ColorMove } from "./colorcards/game";
import {
  HAND_SIZE,
  createColorState,
  drawCards,
  keepCard,
  placesOf,
  playCard,
  type ColorState,
} from "./colorcards/logic";
import { RECENT, eventsMs, replay, sceneOf } from "./colorcards/timeline";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const [FIRE, SUN, LEAF, WAVE] = [0, 1, 2, 3] as const;
const wild = DECK.find((card) => faceOf(card) === WILD)!;
const wildFour = DECK.find((card) => faceOf(card) === WILD_FOUR)!;
const rng = seededRng(5);

/** Bàn dựng sẵn: tay bài cho trước, lá trên bàn là 5 lửa, phần còn lại nằm trong chồng bài. */
function tableWith(hands: number[][], changes: Partial<ColorState> = {}): ColorState {
  const top = changes.discard?.at(-1) ?? cardWith(FIRE, 5);
  const used = new Set([...hands.flat(), top]);
  return {
    ...createColorState(hands.length, "classic", 0, seededRng(1)),
    hands,
    discard: [top],
    color: colorOf(top) ?? FIRE,
    pile: DECK.filter((card) => !used.has(card)),
    events: [],
    ...changes,
  };
}
const filler = (color: number) => [1, 2, 3].map((face) => cardWith(color, face) + 1);
const typesOf = (state: ColorState) => state.events.map(({ type }) => type);

describe("the deck", () => {
  it("has 108 cards with the right mix", () => {
    const count = (face: number) => DECK.filter((card) => faceOf(card) === face).length;
    expect(DECK).toHaveLength(108);
    expect([0, 1, 9, SKIP, REVERSE, DRAW_TWO, WILD, WILD_FOUR].map(count)).toEqual([
      4, 8, 8, 8, 8, 8, 4, 4,
    ]);
    for (const color of [FIRE, SUN, LEAF, WAVE]) {
      for (let face = 0; face <= DRAW_TWO; face++) {
        const card = cardWith(color, face);
        expect([colorOf(card), faceOf(card)]).toEqual([color, face]);
      }
    }
  });

  it("deals seven each and always opens with a number", () => {
    for (let seed = 0; seed < 50; seed++) {
      const state = createColorState(6, "classic", 2, seededRng(seed));
      expect(state.hands.map((hand) => hand.length)).toEqual(Array(6).fill(HAND_SIZE));
      expect(faceOf(state.discard[0]!)).toBeLessThan(SKIP);
      expect(state.turn).toBe(2);
      const all = [...state.hands.flat(), ...state.pile, ...state.discard].sort((a, b) => a - b);
      expect(all).toEqual(DECK);
    }
  });
});

describe("playing cards", () => {
  it("matches color or symbol and refuses the rest", () => {
    const hand = [cardWith(FIRE, 9), cardWith(SUN, 5), cardWith(LEAF, 8)];
    const state = tableWith([hand, filler(WAVE)]);
    expect(playCard(state, { card: hand[0]! }, rng).turn).toBe(1);
    expect(playCard(state, { card: hand[1]! }, rng).color).toBe(SUN);
    expect(() => playCard(state, { card: hand[2]! }, rng)).toThrow("cannotBeat");
    expect(() => playCard(state, { card: cardWith(FIRE, 1) }, rng)).toThrow("invalidMove");
  });

  it("asks for a suit with a pinwheel, unless it is the last card", () => {
    const state = tableWith([[wild, ...filler(LEAF)], filler(WAVE)]);
    expect(() => playCard(state, { card: wild }, rng)).toThrow("invalidMove");
    expect(playCard(state, { card: wild, color: WAVE }, rng).color).toBe(WAVE);
    expect(playCard(tableWith([[wild], filler(WAVE)]), { card: wild }, rng).finished).toBe(true);
  });

  it("skips, reverses, and gives another turn when two people reverse", () => {
    const skip = cardWith(FIRE, SKIP);
    const reverse = cardWith(FIRE, REVERSE);
    const hand = [skip, reverse, ...filler(FIRE)];
    const four = tableWith([hand, filler(SUN), filler(LEAF), filler(WAVE)]);
    expect(playCard(four, { card: skip }, rng).turn).toBe(2);
    expect(playCard(four, { card: reverse }, rng)).toMatchObject({ turn: 3, direction: -1 });
    const two = tableWith([hand, filler(SUN)]);
    expect(playCard(two, { card: reverse }, rng).turn).toBe(0);
    expect(playCard(two, { card: skip }, rng).turn).toBe(0);
  });

  it("stacks draw cards until someone cannot answer", () => {
    const two = cardWith(FIRE, DRAW_TWO);
    const answer = cardWith(SUN, DRAW_TWO);
    let state = tableWith([
      [two, ...filler(FIRE)],
      [answer, cardWith(FIRE, 8), ...filler(SUN)],
      [wildFour, cardWith(SUN, 8), ...filler(LEAF)],
      [cardWith(WAVE, DRAW_TWO), ...filler(WAVE)],
    ]);
    state = playCard(state, { card: two }, rng);
    expect(state.pending).toBe(2);
    expect(() => playCard(state, { card: cardWith(FIRE, 8) }, rng)).toThrow("cannotBeat");
    state = playCard(state, { card: answer }, rng);
    state = playCard(state, { card: wildFour, color: LEAF }, rng);
    expect(state.pending).toBe(8);
    // Chỉ +4 mới đỡ được +4.
    expect(() => playCard(state, { card: cardWith(WAVE, DRAW_TWO) }, rng)).toThrow("cannotBeat");
    state = drawCards(state, rng);
    expect(state.hands[3]).toHaveLength(4 + 8);
    expect(state).toMatchObject({ pending: 0, turn: 0, drawn: null });
  });
});

describe("drawing", () => {
  const hands = [filler(LEAF), filler(WAVE)];

  it("lets the player play or keep a drawn card that fits", () => {
    const fits = cardWith(FIRE, 9);
    const state = drawCards(tableWith(hands, { pile: [cardWith(SUN, 1), fits] }), rng);
    expect(state).toMatchObject({ drawn: fits, turn: 0 });
    expect(() => drawCards(state, rng)).toThrow("invalidMove");
    expect(() => playCard(state, { card: hands[0]![0]! }, rng)).toThrow("cannotBeat");
    expect(playCard(state, { card: fits }, rng).turn).toBe(1);
    expect(keepCard(state)).toMatchObject({ turn: 1, drawn: null });
  });

  it("passes the turn when the drawn card does not fit", () => {
    const state = drawCards(tableWith(hands, { pile: [cardWith(SUN, 1), cardWith(SUN, 9)] }), rng);
    expect(state).toMatchObject({ drawn: null, turn: 1 });
    expect(() => keepCard(state)).toThrow("invalidMove");
  });

  it("reshuffles the discards, and ends the game when nothing is left", () => {
    const discard = [cardWith(SUN, 1), cardWith(SUN, 2), cardWith(FIRE, 5)];
    const again = drawCards(tableWith(hands, { pile: [], discard }), rng);
    expect(typesOf(again)).toContain("reshuffle");
    expect(again.discard).toEqual([cardWith(FIRE, 5)]);
    const over = drawCards(tableWith(hands, { pile: [], discard, reshuffles: 0 }), rng);
    expect(over.finished).toBe(true);
    expect(typesOf(over).at(-1)).toBe("exhausted");
    expect(Math.min(...colorcards.result(over)!.places)).toBe(1);
  });
});

describe("the last cards", () => {
  const hand = [cardWith(FIRE, 9), cardWith(LEAF, 8)];

  it("punishes playing down to one card without a shout", () => {
    const state = tableWith([hand, filler(WAVE), filler(SUN)]);
    const quiet = playCard(state, { card: hand[0]! }, rng);
    expect(quiet.hands[0]).toHaveLength(3);
    expect(typesOf(quiet)).toEqual(["play", "caught"]);
    const loud = playCard(state, { card: hand[0]!, shout: true }, rng);
    expect(loud.hands[0]).toHaveLength(1);
    expect(typesOf(loud)).toEqual(["play", "shout"]);
  });

  it("wins with an empty hand and ranks the rest by points", () => {
    const state = tableWith([[cardWith(FIRE, 9)], [wild], [cardWith(SUN, 0)], filler(LEAF)]);
    const next = playCard(state, { card: cardWith(FIRE, 9) }, rng);
    expect(next.finished).toBe(true);
    // Còn đúng một lá 0 thì được 0 điểm nhưng vẫn đứng sau người hết bài.
    expect(colorcards.result(next)!.places).toEqual([1, 4, 2, 3]);
    expect(handPoints([wild, cardWith(SUN, SKIP), cardWith(SUN, 7)])).toBe(77);
    expect(placesOf([[wild], [wildFour]])).toEqual([1, 1]);
  });
});

describe("chaos mode", () => {
  it("swaps hands on a seven and passes hands on a zero", () => {
    const seven = cardWith(FIRE, 7);
    const zero = cardWith(FIRE, 0);
    const hands = [[seven, zero, wild], filler(SUN), filler(LEAF)];
    const state = tableWith(hands, { mode: "chaos" });
    expect(() => playCard(state, { card: seven }, rng)).toThrow("invalidMove");
    expect(() => playCard(state, { card: seven, target: 0 }, rng)).toThrow("invalidMove");
    expect(() => playCard(state, { card: seven, target: 5 }, rng)).toThrow("invalidMove");
    const swapped = playCard(state, { card: seven, target: 2 }, rng);
    expect(swapped.hands).toEqual([hands[2], hands[1], [zero, wild]]);
    const passed = playCard(state, { card: zero }, rng);
    expect(passed.hands).toEqual([hands[2], [seven, wild], hands[1]]);
    const classic = playCard(tableWith(hands), { card: seven }, rng);
    expect(classic.hands[1]).toEqual(hands[1]);
  });
});

describe("secrets and replay", () => {
  it("never sends a hand, the deck or a drawn card to someone else", () => {
    const fits = cardWith(FIRE, 9);
    const state = drawCards(
      tableWith([filler(LEAF), filler(WAVE)], { pile: [cardWith(SUN, 1), fits] }),
      rng,
    );
    expect(colorcards.viewFor(state, 0).drawn).toBe(fits);
    for (const viewer of [1, null]) {
      const view = colorcards.viewFor(state, viewer);
      expect(view).toMatchObject({ drawn: null, revealed: null, handCounts: [4, 3] });
      expect(view.hand).toEqual(viewer === 1 ? state.hands[1] : []);
      expect(Object.keys(view)).not.toEqual(expect.arrayContaining(["hands"]));
      expect(JSON.stringify(view.events)).not.toContain(`"card"`);
    }
  });

  it.each(["classic", "chaos"] as const)("replays every %s move to the same table", (cardMode) => {
    const random = seededRng(9);
    for (let game = 0; game < 12; game++) {
      const playerCount = 2 + (game % 5);
      const options = { cardMode };
      let state = colorcards.createState({ playerCount, options, startSeat: 0, rng: random });
      while (!state.finished) {
        const move = colorcards.chooseMove({ state, seat: state.turn, level: "easy", rng: random });
        const next = colorcards.applyMove(state, state.turn, move, random);
        expect(colorcards.settleMs!(next)).toBe(eventsMs(next.events));
        for (const you of [0, 1, null]) {
          const after = sceneOf(colorcards.viewFor(next, you));
          const shown = next.events.reduce(
            (scene, event) => replay(scene, event, you, after),
            sceneOf(colorcards.viewFor(state, you)),
          );
          // Lượt đổi sau cùng; xào bài thì mấy lá cũ trên bàn cũng dọn đi.
          expect({ ...shown, turn: 0, recent: 0 }).toEqual({ ...after, turn: 0, recent: 0 });
          expect(shown.recent.at(-1)).toBe(after.recent.at(-1));
          expect(shown.recent.length).toBeLessThanOrEqual(RECENT);
        }
        state = next;
      }
    }
  });
});

describe("bots", () => {
  const winsOf = (first: BotLevel, second: BotLevel, games: number) => {
    let wins = 0;
    for (let game = 0; game < games; game++) {
      const random = seededRng(game * 13 + 2);
      let state = createColorState(2, "classic", game % 2, random);
      while (!state.finished) {
        const level = state.turn === 0 ? first : second;
        const move: ColorMove = colorcards.chooseMove({
          state,
          seat: state.turn,
          level,
          rng: random,
        });
        state = colorcards.applyMove(state, state.turn, move, random);
      }
      if (placesOf(state.hands)[0] === 1) wins++;
    }
    return wins / games;
  };

  it("medium beats easy, and hard beats easy by more than luck", () => {
    expect(winsOf("medium", "easy", 200)).toBeGreaterThan(0.6);
    expect(winsOf("hard", "easy", 8)).toBeGreaterThan(0.6);
  }, 60_000);

  it("hard decides without looking at hidden cards", () => {
    const state = createColorState(3, "classic", 0, seededRng(4));
    const hidden = [...state.hands[1]!, ...state.hands[2]!, ...state.pile];
    const shuffled = [...hidden].reverse();
    const other: ColorState = {
      ...state,
      hands: [state.hands[0]!, shuffled.slice(0, 7), shuffled.slice(7, 14)],
      pile: shuffled.slice(14),
    };
    const choose = (from: ColorState) =>
      colorcards.chooseMove({ state: from, seat: 0, level: "hard", rng: seededRng(8) });
    expect(choose(other)).toEqual(choose(state));
  });
});
