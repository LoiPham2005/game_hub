import { shuffle } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import { HIGHEST, createSheet, distance, fullRows, type Sheet } from "./sheet";

export const MAX_PLAYERS = 12;
export const MAX_SHEETS = 16;

export const SPEEDS = ["slow", "normal", "fast"] as const;
export type Speed = (typeof SPEEDS)[number];
/** `callMs`: mỗi số kéo dài bao lâu. `revealMs`: hô câu đầu bao lâu rồi mới lật số. */
export const CALL_TIMING: Record<Speed, { callMs: number; revealMs: number }> = {
  slow: { callMs: 9_500, revealMs: 3_200 },
  normal: { callMs: 6_200, revealMs: 2_200 },
  fast: { callMs: 4_400, revealMs: 1_200 },
};
const PICK_MS = 20_000;
const INTRO_MS = 3_200;
/** Dò lại từng số của người kinh, rồi ăn mừng. */
export const CHECK_STEP_MS = 550;
export const CHECK_LEAD_MS = 1_500;
const CHECK_TAIL_MS = 3_600;

export type LotoOptions = { speed: Speed; goal: 1 | 2; hint: "on" | "off" };
export type LotoStage = "pick" | "intro" | "call" | "check" | "over";
export type Claim = { seat: number; rows: number[] };

export type LotoState = LotoOptions & {
  stage: LotoStage;
  /** Đổi mỗi chặng; phòng dùng để biết đã sang việc mới. */
  phaseId: number;
  sheets: Sheet[];
  /** Mỗi ghế cầm tờ số mấy trong `sheets`. */
  picks: (number | null)[];
  /** Số còn trong lồng, theo thứ tự sẽ ra. Kín. */
  bag: number[];
  called: number[];
  /** Số mỗi ghế đã đặt hạt lên. */
  marks: number[][];
  /** Máy đã nhìn xong tờ dò ở số này. */
  looked: boolean[];
  claim: Claim | null;
};

export type LotoMove =
  | { type: "pick"; sheet: number }
  | { type: "mark"; number: number }
  | { type: "claim" }
  /** Nhìn mà không thấy gì: chỉ máy dùng, để chỗ này khỏi hỏi máy nữa. */
  | { type: "look" };

export function createLotoState(playerCount: number, options: LotoOptions, rng: Rng): LotoState {
  const sheetCount = Math.min(MAX_SHEETS, Math.max(6, playerCount + 4));
  return {
    ...options,
    stage: "pick",
    phaseId: 0,
    sheets: Array.from({ length: sheetCount }, () => createSheet(rng)),
    picks: Array<null>(playerCount).fill(null),
    bag: shuffle(
      Array.from({ length: HIGHEST }, (_, index) => index + 1),
      rng,
    ),
    called: [],
    marks: Array.from({ length: playerCount }, () => []),
    looked: Array<boolean>(playerCount).fill(false),
    claim: null,
  };
}

type Held = Pick<LotoState, "sheets" | "picks">;
export function sheetOf(state: Held, seat: number): Sheet | null {
  const pick = state.picks[seat];
  return pick == null ? null : state.sheets[pick]!;
}

/** Số đã hô, có trên tờ mà chưa đặt hạt. */
export function unmarkedOf(state: Held & Pick<LotoState, "called" | "marks">, seat: number) {
  const sheet = sheetOf(state, seat);
  if (!sheet) return [];
  return state.called.filter(
    (number) => sheet.includes(number) && !state.marks[seat]!.includes(number),
  );
}

export function canClaim(state: Held & Pick<LotoState, "marks" | "goal">, seat: number): boolean {
  const sheet = sheetOf(state, seat);
  return sheet !== null && fullRows(sheet, state.marks[seat]!).length >= state.goal;
}

export function act(state: LotoState, seat: number, move: LotoMove): LotoState {
  if (move.type === "pick") {
    if (state.stage !== "pick" || !state.sheets[move.sheet]) {
      throw new IllegalMoveError("invalidMove");
    }
    const owner = state.picks.indexOf(move.sheet);
    if (owner === seat) return state;
    if (owner >= 0) throw new IllegalMoveError("sheetTaken");
    return { ...state, picks: state.picks.with(seat, move.sheet) };
  }
  if (state.claim) throw new IllegalMoveError("tooLate");
  if (state.stage !== "call") throw new IllegalMoveError("invalidMove");

  switch (move.type) {
    case "look":
      return { ...state, looked: state.looked.with(seat, true) };
    case "mark": {
      const marks = state.marks[seat]!;
      if (marks.includes(move.number)) return state;
      if (!unmarkedOf(state, seat).includes(move.number)) throw new IllegalMoveError("invalidMove");
      return { ...state, marks: state.marks.with(seat, [...marks, move.number]) };
    }
    case "claim": {
      if (!canClaim(state, seat)) throw new IllegalMoveError("invalidMove");
      const rows = fullRows(sheetOf(state, seat)!, state.marks[seat]!);
      return { ...state, claim: { seat, rows } };
    }
  }
}

export function timingOf(state: LotoState): { durationMs: number; minMs: number } {
  const fixed = (ms: number) => ({ durationMs: ms, minMs: ms });
  switch (state.stage) {
    case "pick":
      return { durationMs: PICK_MS, minMs: 2_500 };
    case "intro":
      return fixed(INTRO_MS);
    case "call": {
      const { callMs } = CALL_TIMING[state.speed];
      // Có người hô kinh thì ngừng gọi số ngay.
      return { durationMs: callMs, minMs: state.claim ? 0 : callMs };
    }
    case "check":
      return fixed(
        CHECK_LEAD_MS + (state.claim?.rows.length ?? 0) * 5 * CHECK_STEP_MS + CHECK_TAIL_MS,
      );
    case "over":
      return fixed(1_000);
  }
}

/** Ghế còn việc ở chặng này. Người thật không bị ép: chặng nào cũng là tuỳ ý. */
export function pendingOf(state: LotoState): number[] {
  const seats = state.picks.map((_, seat) => seat);
  if (state.stage === "pick") return seats.filter((seat) => state.picks[seat] === null);
  if (state.stage !== "call" || state.claim) return [];
  return seats.filter(
    (seat) => !state.looked[seat] && (canClaim(state, seat) || unmarkedOf(state, seat).length > 0),
  );
}

/** Chưa chọn thì phát cho một tờ bất kỳ còn trên chiếu. */
function dealRest(state: LotoState, rng: Rng): LotoState {
  const free = shuffle(
    state.sheets.flatMap((_, sheet) => (state.picks.includes(sheet) ? [] : [sheet])),
    rng,
  );
  return { ...state, picks: state.picks.map((pick) => pick ?? free.pop()!) };
}

function callNext(state: LotoState): LotoState {
  const [number, ...bag] = state.bag;
  if (number === undefined) return { ...state, stage: "over" };
  return {
    ...state,
    stage: "call",
    bag,
    called: [...state.called, number],
    looked: state.looked.map(() => false),
  };
}

export function endPhase(before: LotoState, rng: Rng): LotoState {
  const state = { ...before, phaseId: before.phaseId + 1 };
  switch (state.stage) {
    case "pick":
      return { ...dealRest(state, rng), stage: "intro" };
    case "intro":
      return callNext(state);
    case "call":
      return state.claim ? { ...state, stage: "check" } : callNext(state);
    case "check":
    case "over":
      return { ...state, stage: "over" };
  }
}

/** Người kinh nhất; còn lại ai thiếu ít số hơn (tính theo số đã hô) thì xếp trên. */
export function placesOf(state: LotoState): number[] {
  const scores = state.picks.map((_, seat) =>
    seat === state.claim?.seat ? -1 : distance(sheetOf(state, seat)!, state.called, state.goal),
  );
  return scores.map((own) => 1 + scores.filter((other) => other < own).length);
}
