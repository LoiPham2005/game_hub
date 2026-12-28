import { describe, expect, it } from "vitest";
import { callOf } from "@/components/games/boards/loto/calls";
import { chooseLotoMove } from "./loto/bot";
import { loto } from "./loto/game";
import {
  act,
  canClaim,
  createLotoState,
  endPhase,
  pendingOf,
  placesOf,
  sheetOf,
  timingOf,
  unmarkedOf,
  type LotoOptions,
  type LotoState,
} from "./loto/logic";
import {
  COLUMNS,
  HIGHEST,
  ROWS,
  columnOf,
  createSheet,
  distance,
  rowNumbers,
  waitingFor,
} from "./loto/sheet";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const OPTIONS: LotoOptions = { speed: "normal", goal: 1, hint: "on" };

/** Ván hai người đã cầm tờ 0 và 1, sắp gọi đúng thứ tự `next`. */
function calling(next: number[], options: Partial<LotoOptions> = {}): LotoState {
  const rng = seededRng(4);
  let state = createLotoState(2, { ...OPTIONS, ...options }, rng);
  state = act(act(state, 0, { type: "pick", sheet: 0 }), 1, { type: "pick", sheet: 1 });
  const rest = state.bag.filter((number) => !next.includes(number));
  return endPhase({ ...state, bag: [...next, ...rest] }, rng);
}

/** Gọi hết các số trong `numbers`, ghế 0 đặt hạt lên số nào có trên tờ. */
function playNumbers(state: LotoState, numbers: number[]): LotoState {
  const rng = seededRng(1);
  return numbers.reduce((before, number) => {
    const called = endPhase(before, rng);
    expect(called.called.at(-1)).toBe(number);
    return unmarkedOf(called, 0).includes(number)
      ? act(called, 0, { type: "mark", number })
      : called;
  }, state);
}

function playOut(levels: BotLevel[], seed: number, options: Partial<LotoOptions> = {}) {
  const rng = seededRng(seed);
  let state = createLotoState(levels.length, { ...OPTIONS, ...options }, rng);
  while (state.stage !== "over") {
    const pending = pendingOf(state);
    const seat = pending[Math.floor(rng() * pending.length)];
    state =
      seat === undefined
        ? endPhase(state, rng)
        : act(state, seat, chooseLotoMove(state, seat, levels[seat]!, rng));
  }
  return state;
}

describe("loto sheet", () => {
  it("has five numbers in every row and column, each in its own column of ten", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const sheet = createSheet(seededRng(seed));
      const numbers = sheet.filter((number) => number > 0);
      expect(new Set(numbers).size).toBe(45);
      expect(Math.max(...numbers)).toBeLessThanOrEqual(HIGHEST);
      sheet.forEach((number, cell) => {
        if (number > 0) expect(columnOf(number)).toBe(cell % COLUMNS);
      });
      for (let line = 0; line < ROWS; line++) {
        expect(rowNumbers(sheet, line)).toHaveLength(5);
        expect(sheet.filter((number, cell) => number && cell % COLUMNS === line)).toHaveLength(5);
      }
    }
  });

  it("knows how far a sheet is from winning and which numbers it waits for", () => {
    const sheet = createSheet(seededRng(9));
    const [first, second] = [rowNumbers(sheet, 0), rowNumbers(sheet, 5)];
    expect(distance(sheet, [], 1)).toBe(5);
    expect(distance(sheet, [], 2)).toBe(10);
    expect(waitingFor(sheet, first.slice(1), 1)).toEqual([first[0]]);
    expect(waitingFor(sheet, [...first.slice(1), ...second.slice(1)], 1)).toHaveLength(2);
    expect(waitingFor(sheet, first.slice(1), 2)).toEqual([]);
    expect(waitingFor(sheet, [...first, ...second.slice(1)], 2)).toEqual([second[0]]);
  });
});

describe("loto rules", () => {
  it("lets everyone pick a different sheet and deals the rest", () => {
    const rng = seededRng(2);
    const start = createLotoState(4, OPTIONS, rng);
    const picked = act(start, 0, { type: "pick", sheet: 3 });
    expect(() => act(picked, 1, { type: "pick", sheet: 3 })).toThrow("sheetTaken");
    expect(act(picked, 0, { type: "pick", sheet: 5 }).picks[0]).toBe(5);
    const dealt = endPhase(picked, rng);
    expect(dealt.picks[0]).toBe(3);
    expect(new Set(dealt.picks).size).toBe(4);
    expect(dealt.stage).toBe("intro");
  });

  it("only accepts numbers that were called and are on the sheet, even late", () => {
    const base = calling([]);
    const [mine, later] = rowNumbers(sheetOf(base, 0)!, 0) as [number, number];
    const missing = Array.from({ length: HIGHEST }, (_, i) => i + 1).find(
      (number) => !sheetOf(base, 0)!.includes(number),
    )!;
    let state = calling([mine, missing]);
    state = endPhase(state, seededRng(1));
    expect(() => act(state, 0, { type: "mark", number: later })).toThrow("invalidMove");
    state = endPhase(state, seededRng(1));
    expect(() => act(state, 0, { type: "mark", number: missing })).toThrow("invalidMove");
    // Số trước đó vẫn dò bù được, chạm hai lần không sao.
    state = act(state, 0, { type: "mark", number: mine });
    expect(state.marks[0]).toEqual([mine]);
    expect(act(state, 0, { type: "mark", number: mine })).toBe(state);
  });

  it("wins only by shouting with a full marked row, then checks the sheet", () => {
    const row = rowNumbers(sheetOf(calling([]), 0)!, 2);
    let state = playNumbers(calling(row), row.slice(0, 4));
    expect(() => act(state, 0, { type: "claim" })).toThrow("invalidMove");
    state = endPhase(state, seededRng(1));
    // Số đã hô đủ mà chưa đặt hạt thì chưa kinh được.
    expect(canClaim(state, 0)).toBe(false);
    state = act(state, 0, { type: "mark", number: row[4]! });
    state = act(state, 0, { type: "claim" });
    expect(state.claim).toEqual({ seat: 0, rows: [2] });
    expect(timingOf(state).minMs).toBe(0);
    expect(pendingOf(state)).toEqual([]);
    expect(() => act(state, 1, { type: "claim" })).toThrow("tooLate");
    state = endPhase(state, seededRng(1));
    expect(state.stage).toBe("check");
    state = endPhase(state, seededRng(1));
    expect(loto.result(state)).toEqual({ places: [1, 2] });
  });

  it("needs two rows when the goal is two", () => {
    const sheet = sheetOf(calling([]), 0)!;
    const [first, second] = [rowNumbers(sheet, 1), rowNumbers(sheet, 7)];
    let state = playNumbers(calling([...first, ...second], { goal: 2 }), first);
    expect(canClaim(state, 0)).toBe(false);
    state = playNumbers(state, second);
    expect(act(state, 0, { type: "claim" }).claim).toEqual({ seat: 0, rows: [1, 7] });
  });

  it("ends in a draw when the cage is empty and nobody shouted", () => {
    const rng = seededRng(3);
    let state = calling([]);
    while (state.stage !== "over") state = endPhase(state, rng);
    expect(state.called).toHaveLength(HIGHEST);
    expect(placesOf(state)).toEqual([1, 1]);
  });

  it("never sends the numbers still in the cage", () => {
    const state = calling([]);
    const view = loto.viewFor(state, 0);
    expect(view).not.toHaveProperty("bag");
    expect(view).toMatchObject({ left: HIGHEST, called: [] });
  });
});

describe("loto bots", () => {
  it("finishes in a few minutes and never runs the cage dry", () => {
    for (const goal of [1, 2] as const) {
      for (const players of [2, 6, 12]) {
        const lengths = Array.from(
          { length: 60 },
          (_, seed) =>
            playOut(Array<BotLevel>(players).fill("medium"), seed + 1, { goal }).called.length,
        ).toSorted((a, b) => a - b);
        expect(lengths[30]).toBeGreaterThan(25);
        expect(lengths.at(-1)).toBeLessThan(HIGHEST);
      }
    }
  });

  it("makes attentive bots win more often", () => {
    let hard = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const seat = seed % 2;
      const levels: BotLevel[] = seat === 0 ? ["hard", "easy"] : ["easy", "hard"];
      if (playOut(levels, seed).claim?.seat === seat) hard++;
    }
    expect(hard).toBeGreaterThan(120);
  });
});

describe("loto calls", () => {
  it.each(["vi", "en"])("has a different %s rhyme for every number", (locale) => {
    const calls = Array.from({ length: HIGHEST }, (_, index) => callOf(index + 1, locale));
    for (const { tease, lead, words } of calls) {
      expect(tease && lead && words).toBeTruthy();
      expect(`${tease} ${lead} ${words}`).not.toContain("undefined");
    }
    expect(new Set(calls.map(({ tease }) => tease)).size).toBe(HIGHEST);
    expect(new Set(calls.map(({ words }) => words)).size).toBe(HIGHEST);
  });

  it("reads Vietnamese numbers the way people say them", () => {
    const words = [5, 10, 11, 14, 15, 21, 24, 35, 40, 90].map((n) => callOf(n, "vi").words);
    expect(words).toEqual([
      "năm",
      "mười",
      "mười một",
      "mười bốn",
      "mười lăm",
      "hai mươi mốt",
      "hai mươi tư",
      "ba mươi lăm",
      "bốn mươi",
      "chín mươi",
    ]);
  });
});
