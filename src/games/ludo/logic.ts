/**
 * Cờ cá ngựa, một xúc xắc.
 *
 * Vị trí của quân tính theo quãng đường đã đi, nhìn từ chính người chơi đó:
 *   -1        trong chuồng
 *   0..55     trên vòng đua (0 = ô xuất quân, 55 = cửa chuồng đích)
 *   56..61    nấc đích 1..6
 */
export const TRACK_LENGTH = 56;
export const GATE = TRACK_LENGTH - 1;
export const GOAL = TRACK_LENGTH + 5;
export const STABLE = -1;

/** Ô đặc biệt ở luật vui: khiên thì không bị đá, sao thì đổ thêm lượt. */
export type LuckyCell = "shield" | "star";
export function luckyCell(cell: number): LuckyCell | null {
  const place = cell % (TRACK_LENGTH / 4);
  return place === 4 ? "shield" : place === 9 ? "star" : null;
}

export type LudoStep = {
  seat: number;
  piece: number;
  from: number;
  to: number;
  kicked: { seat: number; piece: number } | null;
};

export type LudoState = {
  /** Ghế → góc bàn (0..3, theo chiều kim đồng hồ). Hai người thì ngồi đối diện. */
  corners: number[];
  /** Luật vui: trên vòng đua có ô khiên và ô sao. */
  isLucky: boolean;
  pieces: number[][];
  turn: number;
  phase: "roll" | "move";
  /** Lần đổ gần nhất, giữ lại để giao diện chiếu cả khi lượt đã sang người khác. */
  roll: { seat: number; value: number; count: number } | null;
  lastStep: LudoStep | null;
  winner: number | null;
};

export function createLudoState(
  playerCount: number,
  pieceCount: number,
  startSeat: number,
  isLucky = false,
): LudoState {
  return {
    corners: playerCount === 2 ? [0, 2] : Array.from({ length: playerCount }, (_, i) => i),
    isLucky,
    pieces: Array.from({ length: playerCount }, () =>
      Array.from({ length: pieceCount }, () => STABLE),
    ),
    turn: startSeat,
    phase: "roll",
    roll: null,
    lastStep: null,
    winner: null,
  };
}

/** Ô chung trên vòng đua (0..55), hoặc `null` nếu quân không nằm trên vòng. */
export function trackCell(corner: number, progress: number): number | null {
  if (progress < 0 || progress > GATE) return null;
  return (corner * (TRACK_LENGTH / 4) + progress) % TRACK_LENGTH;
}

function occupantAt(state: LudoState, cell: number): { seat: number; piece: number } | null {
  for (let seat = 0; seat < state.pieces.length; seat++) {
    const piece = state.pieces[seat]!.findIndex(
      (progress) => trackCell(state.corners[seat]!, progress) === cell,
    );
    if (piece >= 0) return { seat, piece };
  }
  return null;
}

/** Đích của quân với số vừa đổ, hoặc `null` nếu không đi được. */
export function targetOf(
  state: LudoState,
  seat: number,
  piece: number,
  value: number,
): number | null {
  const from = state.pieces[seat]![piece]!;
  const corner = state.corners[seat]!;
  const own = state.pieces[seat]!;

  if (from === STABLE) {
    if (value !== 1 && value !== 6) return null;
    return own.includes(0) ? null : 0;
  }

  // Lên nấc đích phải vừa đủ số, và không nhảy qua quân nào trên đường (kể cả quân mình).
  const to = from + value;
  if (to > GOAL) return null;
  for (let p = from + 1; p < to; p++) {
    const cell = trackCell(corner, p);
    if (cell === null ? own.includes(p) : occupantAt(state, cell)) return null;
  }
  if (own.includes(to)) return null;
  const cell = trackCell(corner, to);
  const isShielded = state.isLucky && cell !== null && luckyCell(cell) === "shield";
  return isShielded && occupantAt(state, cell) ? null : to;
}

export function movablePieces(state: LudoState): number[] {
  if (state.phase !== "move" || !state.roll || state.winner !== null) return [];
  const { turn, roll } = state;
  const seen = new Set<number>();
  return state.pieces[turn]!.flatMap((progress, piece) => {
    if (targetOf(state, turn, piece, roll.value) === null) return [];
    // Các quân còn trong chuồng như nhau, chỉ cần một.
    if (progress === STABLE && seen.has(STABLE)) return [];
    seen.add(progress);
    return [piece];
  });
}

function endTurn(state: LudoState, isExtra = false): LudoState {
  const again = isExtra || state.roll?.value === 6;
  return {
    ...state,
    phase: "roll",
    turn: again ? state.turn : (state.turn + 1) % state.pieces.length,
  };
}

export function applyRoll(state: LudoState, value: number): LudoState {
  const rolled: LudoState = {
    ...state,
    phase: "move",
    roll: { seat: state.turn, value, count: (state.roll?.count ?? 0) + 1 },
  };
  return movablePieces(rolled).length > 0 ? rolled : endTurn(rolled);
}

/** Thắng khi các quân chiếm hết những nấc cao nhất: 6, 5 (và 4, 3 khi chơi 4 quân). */
export function hasWon(pieces: readonly number[]): boolean {
  return pieces.every((progress) => progress > GOAL - pieces.length);
}

export function applyStep(state: LudoState, piece: number): LudoState {
  const seat = state.turn;
  const from = state.pieces[seat]![piece]!;
  const to = targetOf(state, seat, piece, state.roll!.value)!;
  const cell = trackCell(state.corners[seat]!, to);
  const landsOnStar = state.isLucky && cell !== null && luckyCell(cell) === "star";
  const kicked = cell === null ? null : occupantAt(state, cell);

  const pieces = state.pieces.map((row) => [...row]);
  if (kicked) pieces[kicked.seat]![kicked.piece] = STABLE;
  pieces[seat]![piece] = to;

  const next: LudoState = { ...state, pieces, lastStep: { seat, piece, from, to, kicked } };
  return hasWon(pieces[seat]!) ? { ...next, winner: seat } : endTurn(next, landsOnStar);
}

/** Xếp hạng khi có người về đích: người thắng trước, còn lại theo tổng quãng đường. */
export function ludoPlaces(state: LudoState): number[] {
  const totals = state.pieces.map((row, seat) =>
    seat === state.winner ? Infinity : row.reduce((sum, progress) => sum + progress, 0),
  );
  return totals.map((total) => 1 + totals.filter((other) => other > total).length);
}
