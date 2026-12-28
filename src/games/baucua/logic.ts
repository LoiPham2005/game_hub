import { randomInt } from "../rng";
import { IllegalMoveError, type Rng } from "../types";

/** Thứ tự ô trên bàn: hàng trên nai, bầu, gà; hàng dưới cá, cua, tôm. */
export const SYMBOLS = ["deer", "gourd", "rooster", "fish", "crab", "shrimp"] as const;
export const CELLS = SYMBOLS.length;

export const MAX_PLAYERS = 8;
export const START_COINS = 200;
export const CHIP = 10;
/** Hết sạch xu thì được lì xì để chơi tiếp, nên không ai phải ngồi ngoài. */
export const GIFT = 50;
export const PEEKS = 2;
export const STARS = 2;

const SHAKE_MS = 2_800;
const BET_MS = 20_000;
/** Mốc trong màn mở bát, trình duyệt chiếu theo đúng các mốc này. */
export const OPEN_TIMING = {
  liftMs: 500,
  dieMs: 1_300,
  dieGapMs: 750,
  payMs: 3_700,
  totalMs: 6_600,
};

export type BauCuaStage = "shake" | "bet" | "open" | "over";

export type BauCuaState = {
  stage: BauCuaStage;
  /** Đổi mỗi chặng; phòng dùng để biết đã sang việc mới. */
  phaseId: number;
  round: number;
  rounds: number;
  /** Ba viên dưới bát. Kín cho tới lúc mở. */
  dice: number[];
  /** Xu mỗi ghế, tính cả phần đang đặt trên bàn. */
  coins: number[];
  bets: number[][];
  done: boolean[];
  /** Số lần hé bát và số ngôi sao còn lại. */
  peeks: number[];
  stars: number[];
  /** Lượt này ghế nào đã hé viên thứ mấy. */
  peeked: (number | null)[];
  starred: boolean[];
  /** Kết quả lượt vừa mở. */
  gains: number[];
  gifts: number[];
  history: number[][];
};

export type BauCuaMove =
  { type: "bet"; bets: number[]; done: boolean } | { type: "peek" } | { type: "star" };

const roll = (rng: Rng) => [0, 0, 0].map(() => randomInt(rng, CELLS));
const noBets = () => Array<number>(CELLS).fill(0);
export const sumOf = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
export const hitsOf = (dice: readonly number[], cell: number) =>
  dice.filter((die) => die === cell).length;
export const isLastRound = (state: Pick<BauCuaState, "round" | "rounds">) =>
  state.round === state.rounds;

export function createBauCuaState(playerCount: number, rounds: number, rng: Rng): BauCuaState {
  const each = <T>(value: () => T) => Array.from({ length: playerCount }, value);
  return {
    stage: "shake",
    phaseId: 0,
    round: 1,
    rounds,
    dice: roll(rng),
    coins: each(() => START_COINS),
    bets: each(noBets),
    done: each(() => false),
    peeks: each(() => PEEKS),
    stars: each(() => STARS),
    peeked: each(() => null),
    starred: each(() => false),
    gains: each(() => 0),
    gifts: each(() => 0),
    history: [],
  };
}

/** Trúng một viên ăn một, hai viên ăn hai, ba viên ăn ba; lượt chót và ngôi sao mỗi thứ nhân đôi. */
export function gainOf(bets: readonly number[], dice: readonly number[], bonus: number): number {
  return bets.reduce((sum, bet, cell) => {
    const hits = hitsOf(dice, cell);
    return sum + (hits > 0 ? bet * hits * bonus : -bet);
  }, 0);
}

export const bonusOf = (
  state: Pick<BauCuaState, "round" | "rounds" | "starred">,
  seat: number,
): number => (isLastRound(state) ? 2 : 1) * (state.starred[seat] ? 2 : 1);

export function act(state: BauCuaState, seat: number, move: BauCuaMove, rng: Rng): BauCuaState {
  // Bát vừa mở mà lệnh mới tới: coi như không kịp, khỏi báo lỗi.
  if (state.stage !== "bet") return state;
  switch (move.type) {
    case "bet": {
      const total = sumOf(move.bets);
      const isWhole = move.bets.every((bet) => bet % CHIP === 0);
      if (move.bets.length !== CELLS || !isWhole || total > state.coins[seat]!) {
        throw new IllegalMoveError("invalidMove");
      }
      return {
        ...state,
        bets: state.bets.with(seat, move.bets),
        done: state.done.with(seat, move.done && total > 0),
      };
    }
    case "peek": {
      if (state.peeks[seat] === 0 || state.peeked[seat] !== null) {
        throw new IllegalMoveError("invalidMove");
      }
      return {
        ...state,
        peeks: state.peeks.with(seat, state.peeks[seat]! - 1),
        peeked: state.peeked.with(seat, randomInt(rng, 3)),
      };
    }
    case "star": {
      if (state.stars[seat] === 0 || state.starred[seat]) throw new IllegalMoveError("invalidMove");
      return {
        ...state,
        stars: state.stars.with(seat, state.stars[seat]! - 1),
        starred: state.starred.with(seat, true),
      };
    }
  }
}

function openBowl(state: BauCuaState, rng: Rng): BauCuaState {
  // Ai chưa đặt gì thì dê đặt hộ một đồng nhỏ nhất vào ô bất kỳ.
  const bets = state.bets.map((own) =>
    sumOf(own) > 0 ? own : noBets().with(randomInt(rng, CELLS), CHIP),
  );
  const gains = bets.map((own, seat) => gainOf(own, state.dice, bonusOf(state, seat)));
  const totals = state.coins.map((coins, seat) => coins + gains[seat]!);
  const gifts = totals.map((total) => (total < CHIP && !isLastRound(state) ? GIFT : 0));
  return {
    ...state,
    stage: "open",
    bets,
    gains,
    gifts,
    coins: totals.map((total, seat) => total + gifts[seat]!),
    history: [...state.history, state.dice],
  };
}

export function endPhase(before: BauCuaState, rng: Rng): BauCuaState {
  const state = { ...before, phaseId: before.phaseId + 1 };
  switch (state.stage) {
    case "shake":
      return { ...state, stage: "bet" };
    case "bet":
      return openBowl(state, rng);
    case "open":
      if (isLastRound(state)) return { ...state, stage: "over" };
      return {
        ...state,
        stage: "shake",
        round: state.round + 1,
        dice: roll(rng),
        bets: state.bets.map(noBets),
        done: state.done.map(() => false),
        peeked: state.peeked.map(() => null),
        starred: state.starred.map(() => false),
        gains: state.gains.map(() => 0),
        gifts: state.gifts.map(() => 0),
      };
    case "over":
      return state;
  }
}

export function timingOf(state: BauCuaState): { durationMs: number; minMs: number } {
  switch (state.stage) {
    case "shake":
      return { durationMs: SHAKE_MS, minMs: SHAKE_MS };
    case "bet":
      return { durationMs: BET_MS, minMs: 3_000 };
    case "open":
      return { durationMs: OPEN_TIMING.totalMs, minMs: OPEN_TIMING.totalMs };
    case "over":
      return { durationMs: 1_000, minMs: 1_000 };
  }
}

export const pendingOf = (state: BauCuaState) =>
  state.stage === "bet" ? state.done.flatMap((done, seat) => (done ? [] : [seat])) : [];

export function placesOf(coins: readonly number[]): number[] {
  return coins.map((own) => 1 + coins.filter((other) => other > own).length);
}
