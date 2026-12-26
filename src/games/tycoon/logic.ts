import { randomInt, shuffle } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import {
  FESTIVAL,
  JAIL,
  LOTS,
  STATIONS,
  TILES,
  TILE_COUNT,
  groupTiles,
  lotTile,
  tileOf,
  type Group,
} from "./board";

/** Ít người thì ít chủ đất khác để đâm vào nhưng cũng ít người chia tiền: cho vốn dày hơn. */
export const START_MONEY: Record<number, number> = { 2: 2600, 3: 2200, 4: 1900 };
export const SALARY = 200;
export const BAIL = 50;
export const POT_BASE = 100;
export const TAX_RATE = 0.1;
/** Ba căn nhà, bậc thứ tư là khách sạn: không ai mua lại được. */
export const HOTEL = 4;
/** Số vòng cuối tiền thuê gấp đôi. */
export const FEVER_ROUNDS = 5;
/** Ngồi tù mất nhiều nhất ngần này lượt. */
export const JAIL_TURNS = 2;

/** Ít người thì mỗi vòng nhanh hơn, nên chơi nhiều vòng hơn cho ván dài như nhau. */
const MAX_ROUNDS: Record<number, number> = { 2: 42, 3: 30, 4: 24 };

const LAND_RENT = [0.15, 0.35, 0.7, 1.1, 1.7] as const;
const STATION_RENT = [50, 100, 200, 350] as const;
export const SET_BONUS = 1.5;
const TAKEOVER_RATE = 2;

export const CARDS = [
  "lottery",
  "tetBonus",
  "scrap",
  "redLight",
  "phone",
  "birthday",
  "treat",
  "racing",
  "pass",
  "homeForTet",
  "toHaNoi",
  "toHoChiMinh",
  "toStation",
  "storm",
  "backThree",
  "sponsor",
  "flood",
  "toFestival",
] as const;
export type Card = (typeof CARDS)[number];

const CARD_MONEY: Partial<Record<Card, number>> = {
  lottery: 200,
  tetBonus: 100,
  scrap: 50,
  redLight: -50,
  phone: -100,
};
export const PARTY_GIFT = 40;
export const STORM_PER_LEVEL = 25;

export type Player = {
  money: number;
  position: number;
  /** 0 là tự do, 1 trở lên là lượt thứ mấy trong tù. */
  jail: number;
  /** Số thẻ ra tù đang giữ. */
  passes: number;
  /** Phá sản thứ mấy, `null` là còn chơi. */
  out: number | null;
};

export type Lot = { owner: number | null; level: number };
/** Nơi tiền đi và đến: ghế, ngân hàng, hoặc hũ vàng ở Lễ hội. */
export type Party = number | "bank" | "pot";
export type PayReason = "rent" | "start" | "tax" | "card" | "bail" | "festival";
type Due = { to: Party; amount: number };

type EventBody =
  | { type: "roll"; seat: number; dice: [number, number] }
  | { type: "move"; seat: number; path: number[] }
  | { type: "pay"; from: Party; to: Party; amount: number; reason: PayReason; tile: number | null }
  | { type: "buy"; seat: number; tile: number; price: number }
  | { type: "takeover"; seat: number; from: number; tile: number; price: number }
  | { type: "build"; seat: number; tile: number; level: number; cost: number }
  | { type: "damage"; seat: number; tile: number; level: number }
  | { type: "set"; seat: number; group: Group }
  | { type: "card"; seat: number; card: Card }
  | { type: "jail"; seat: number }
  | { type: "stay"; seat: number }
  | { type: "freed"; seat: number; how: "double" | "bail" | "pass" | "served" }
  | { type: "sell"; seat: number; tiles: number[]; amount: number }
  | { type: "bankrupt"; seat: number }
  | { type: "fever" };
/** Việc vừa xảy ra, để trình duyệt chiếu lại từng bước. Kèm số tiền SAU việc đó. */
export type TycoonEvent = EventBody & { money: number[]; pot: number };

export type TycoonState = {
  players: Player[];
  /** Theo số ô; ô không mua được thì luôn vô chủ. */
  lots: Lot[];
  pot: number;
  turn: number;
  phase: "roll" | "buy" | "takeover" | "debt";
  dice: [number, number] | null;
  /** Số lần đã đổ từ đầu ván. */
  rolls: number;
  /** Số lần đổ đôi liên tiếp trong lượt này. */
  doubles: number;
  /** Mỗi lần tới lượt đổ chỉ được xây một căn. */
  built: boolean;
  dues: Due[];
  dueReason: PayReason;
  round: number;
  maxRounds: number;
  startSeat: number;
  finished: boolean;
  /** Các lá còn lại trong bộ Cơ hội. BÍ MẬT, không gửi xuống trình duyệt. */
  deck: Card[];
  events: TycoonEvent[];
  /** Tăng sau mỗi nước, để biết `events` là của nước mới. */
  seq: number;
};
/** Mọi thứ trừ bộ bài úp. */
export type TycoonView = Omit<TycoonState, "deck">;

export function createTycoonState(playerCount: number, startSeat: number, rng: Rng): TycoonState {
  return {
    players: Array.from({ length: playerCount }, () => ({
      money: START_MONEY[playerCount] ?? 1900,
      position: 0,
      jail: 0,
      passes: 0,
      out: null,
    })),
    lots: TILES.map(() => ({ owner: null, level: 0 })),
    pot: POT_BASE,
    turn: startSeat,
    phase: "roll",
    dice: null,
    rolls: 0,
    doubles: 0,
    built: false,
    dues: [],
    dueReason: "rent",
    round: 1,
    maxRounds: MAX_ROUNDS[playerCount] ?? 24,
    startSeat,
    finished: false,
    deck: shuffle(CARDS, rng),
    events: [],
    seq: 0,
  };
}

// --- Giá cả -------------------------------------------------------------------

const roundTen = (amount: number) => Math.round(amount / 10) * 10;

export const buildCost = (tile: number): number => roundTen(lotTile(tile)!.price * 0.5);

/** Tiền đã bỏ vào một ô: giá đất cộng tiền xây. */
export function lotValue(state: TycoonView, tile: number): number {
  const { level } = state.lots[tile]!;
  return lotTile(tile)!.price + (level > 0 ? level * buildCost(tile) : 0);
}

export const takeoverPrice = (state: TycoonView, tile: number): number =>
  lotValue(state, tile) * TAKEOVER_RATE;
/** Bán lại cho ngân hàng được một nửa. */
export const sellPrice = (state: TycoonView, tile: number): number =>
  Math.floor(lotValue(state, tile) / 2);

export const isFever = (state: Pick<TycoonView, "round" | "maxRounds">): boolean =>
  state.round > state.maxRounds - FEVER_ROUNDS;

export const ownsGroup = (state: TycoonView, seat: number, tile: number): boolean => {
  const tiles = groupTiles(tile);
  return tiles.length > 0 && tiles.every((index) => state.lots[index]!.owner === seat);
};

/** Tiền thuê của ô nếu thuộc về `seat` ở bậc `level`; không tính Sốt đất. */
export function baseRent(state: TycoonView, tile: number, seat: number, level: number): number {
  const info = lotTile(tile)!;
  if (info.kind === "station") {
    const count = STATIONS.filter(
      (index) => index === tile || state.lots[index]!.owner === seat,
    ).length;
    return STATION_RENT[count - 1]!;
  }
  const full = groupTiles(tile).every(
    (index) => index === tile || state.lots[index]!.owner === seat,
  );
  return roundTen(info.price * LAND_RENT[level]! * (full ? SET_BONUS : 1));
}

export function rentOf(state: TycoonView, tile: number): number {
  const { owner, level } = state.lots[tile]!;
  if (owner === null) return 0;
  return baseRent(state, tile, owner, level) * (isFever(state) ? 2 : 1);
}

export const lotsOf = (state: TycoonView, seat: number): number[] =>
  LOTS.filter((tile) => state.lots[tile]!.owner === seat);

/** Tài sản để xếp hạng lúc hết giờ: tiền mặt cộng tiền đã bỏ vào đất. */
export const netWorth = (state: TycoonView, seat: number): number =>
  state.players[seat]!.money +
  lotsOf(state, seat).reduce((sum, tile) => sum + lotValue(state, tile), 0);

export const totalDue = (state: TycoonView): number =>
  state.dues.reduce((sum, due) => sum + due.amount, 0);

/** Những ô người đang tới lượt xây được ngay lúc này. */
export function buildableLots(state: TycoonView): number[] {
  if (state.finished || state.phase !== "roll" || state.built) return [];
  const { money } = state.players[state.turn]!;
  return lotsOf(state, state.turn).filter(
    (tile) =>
      TILES[tile]!.kind === "land" && state.lots[tile]!.level < HOTEL && money >= buildCost(tile),
  );
}

/** Nhóm đất nên bán để đủ trả nợ: mất ít tiền thuê nhất. */
export function suggestSale(state: TycoonView, seat: number): number[] {
  const need = totalDue(state) - state.players[seat]!.money;
  const loss = (tile: number) => baseRent(state, tile, seat, state.lots[tile]!.level);
  const lots = lotsOf(state, seat).sort((a, b) => loss(a) - loss(b));
  const single = lots.find((tile) => sellPrice(state, tile) >= need);
  const chosen: number[] = [];
  let raised = 0;
  for (const tile of lots) {
    if (raised >= need) break;
    chosen.push(tile);
    raised += sellPrice(state, tile);
  }
  // Ô thêm sau cùng có thể đủ to để giữ lại được ô thêm trước.
  for (const tile of [...chosen].reverse()) {
    if (raised - sellPrice(state, tile) < need) continue;
    chosen.splice(chosen.indexOf(tile), 1);
    raised -= sellPrice(state, tile);
  }
  const total = (tiles: number[]) => tiles.reduce((sum, tile) => sum + loss(tile), 0);
  return single !== undefined && loss(single) < total(chosen) ? [single] : chosen;
}

// --- Diễn biến ------------------------------------------------------------------
// Từ đây `state` là bản sao riêng của nước đang đi nên được sửa tại chỗ.

function emit(state: TycoonState, event: EventBody): void {
  state.events.push({ ...event, money: state.players.map((p) => p.money), pot: state.pot });
}

function transfer(
  state: TycoonState,
  from: Party,
  to: Party,
  amount: number,
  reason: PayReason,
  tile: number | null = null,
): void {
  if (amount <= 0) return;
  if (typeof from === "number") state.players[from]!.money -= amount;
  if (from === "pot") state.pot -= amount;
  if (typeof to === "number") state.players[to]!.money += amount;
  if (to === "pot") state.pot += amount;
  emit(state, { type: "pay", from, to, amount, reason, tile });
}

const alive = (state: TycoonState) =>
  state.players.flatMap((player, seat) => (player.out === null ? [seat] : []));

/** Trả các khoản nợ. `true` nếu phải dừng lại chờ người chơi bán đất. */
function charge(state: TycoonState, dues: Due[], reason: PayReason): boolean {
  const seat = state.turn;
  const player = state.players[seat]!;
  state.dues = dues;
  state.dueReason = reason;
  const total = totalDue(state);
  if (player.money >= total) {
    settleDues(state);
    return false;
  }
  const lots = lotsOf(state, seat);
  const reach = player.money + lots.reduce((sum, tile) => sum + sellPrice(state, tile), 0);
  if (reach >= total) {
    state.phase = "debt";
    return true;
  }
  goBankrupt(state, seat, lots);
  return false;
}

function settleDues(state: TycoonState): void {
  const tile = state.dueReason === "rent" ? state.players[state.turn]!.position : null;
  for (const { to, amount } of state.dues) {
    transfer(state, state.turn, to, amount, state.dueReason, tile);
  }
  state.dues = [];
}

/** Bán hết cho ngân hàng, còn bao nhiêu trả chủ nợ bấy nhiêu; đất thành vô chủ. */
function goBankrupt(state: TycoonState, seat: number, lots: number[]): void {
  if (lots.length > 0) sell(state, seat, lots);
  const player = state.players[seat]!;
  const share = Math.floor(player.money / state.dues.length);
  const tile = state.dueReason === "rent" ? player.position : null;
  for (const { to } of state.dues) transfer(state, seat, to, share, state.dueReason, tile);
  player.money = 0;
  player.jail = 0;
  player.passes = 0;
  player.out = state.players.filter((p) => p.out !== null).length;
  state.dues = [];
  emit(state, { type: "bankrupt", seat });
}

function sell(state: TycoonState, seat: number, tiles: number[]): void {
  const amount = tiles.reduce((sum, tile) => sum + sellPrice(state, tile), 0);
  for (const tile of tiles) state.lots[tile] = { owner: null, level: 0 };
  state.players[seat]!.money += amount;
  emit(state, { type: "sell", seat, tiles, amount });
}

function sendToJail(state: TycoonState): void {
  const player = state.players[state.turn]!;
  player.position = JAIL;
  player.jail = 1;
  state.doubles = 0;
  emit(state, { type: "jail", seat: state.turn });
}

/** Đi tới từng ô; qua Xuất phát thì dừng lại lĩnh lương rồi đi tiếp. */
function walk(state: TycoonState, steps: number): void {
  const seat = state.turn;
  const player = state.players[seat]!;
  const direction = Math.sign(steps);
  let path: number[] = [];
  for (let i = 0; i < Math.abs(steps); i++) {
    player.position = (player.position + direction + TILE_COUNT) % TILE_COUNT;
    path.push(player.position);
    if (player.position === 0 && direction > 0) {
      emit(state, { type: "move", seat, path });
      path = [];
      transfer(state, "bank", seat, SALARY, "start");
    }
  }
  if (path.length > 0) emit(state, { type: "move", seat, path });
}

const walkTo = (state: TycoonState, tile: number) =>
  walk(state, (tile - state.players[state.turn]!.position + TILE_COUNT) % TILE_COUNT);

/** Xử lý ô vừa tới. `true` nếu phải dừng lại chờ người chơi quyết định. */
function land(state: TycoonState, rng: Rng): boolean {
  const seat = state.turn;
  const player = state.players[seat]!;
  const { position } = player;
  switch (TILES[position]!.kind) {
    case "land":
    case "station": {
      const { owner, level } = state.lots[position]!;
      if (owner === seat) return false;
      if (owner === null) {
        if (player.money < lotTile(position)!.price) return false;
        state.phase = "buy";
        return true;
      }
      if (charge(state, [{ to: owner, amount: rentOf(state, position) }], "rent")) return true;
      if (player.out !== null || level === HOTEL) return false;
      if (player.money < takeoverPrice(state, position)) return false;
      state.phase = "takeover";
      return true;
    }
    case "tax":
      transfer(state, seat, "pot", roundTen(player.money * TAX_RATE), "tax");
      return false;
    case "festival": {
      transfer(state, "pot", seat, state.pot, "festival");
      state.pot = POT_BASE;
      return false;
    }
    case "goToJail":
      sendToJail(state);
      return false;
    case "chance":
      return drawCard(state, rng);
    default:
      return false;
  }
}

function drawCard(state: TycoonState, rng: Rng): boolean {
  const seat = state.turn;
  const player = state.players[seat]!;
  if (state.deck.length === 0) state.deck = shuffle(CARDS, rng);
  const card = state.deck.pop()!;
  emit(state, { type: "card", seat, card });

  const others = alive(state).filter((other) => other !== seat);
  switch (card) {
    case "birthday":
      for (const other of others) {
        const gift = Math.min(PARTY_GIFT, state.players[other]!.money);
        transfer(state, other, seat, gift, "card");
      }
      return false;
    case "treat":
      return charge(
        state,
        others.map((to) => ({ to, amount: PARTY_GIFT })),
        "card",
      );
    case "racing":
      sendToJail(state);
      return false;
    case "pass":
      player.passes++;
      return false;
    case "homeForTet":
      walkTo(state, 0);
      return false;
    case "toHaNoi":
      walkTo(state, tileOf("haNoi"));
      return land(state, rng);
    case "toHoChiMinh":
      walkTo(state, tileOf("hoChiMinh"));
      return land(state, rng);
    case "toStation":
      walkTo(state, STATIONS.find((tile) => tile > player.position) ?? STATIONS[0]!);
      return land(state, rng);
    case "toFestival":
      walkTo(state, FESTIVAL);
      return land(state, rng);
    case "backThree":
      walk(state, -3);
      return land(state, rng);
    case "storm": {
      const levels = lotsOf(state, seat).reduce((sum, tile) => sum + state.lots[tile]!.level, 0);
      if (levels === 0) return false;
      return charge(state, [{ to: "pot", amount: levels * STORM_PER_LEVEL }], "card");
    }
    case "sponsor": {
      const best = lotsOf(state, seat)
        .filter((tile) => TILES[tile]!.kind === "land" && state.lots[tile]!.level < HOTEL)
        .at(-1);
      if (best === undefined) transfer(state, "bank", seat, 50, "card");
      else raise(state, best, 0);
      return false;
    }
    case "flood": {
      const richest = [...others].sort((a, b) => netWorth(state, b) - netWorth(state, a))[0];
      const target = lotsOf(state, richest!)
        .filter((tile) => state.lots[tile]!.level > 0)
        .sort((a, b) => rentOf(state, b) - rentOf(state, a))[0];
      if (target === undefined) return false;
      const lot = state.lots[target]!;
      lot.level--;
      emit(state, { type: "damage", seat: lot.owner!, tile: target, level: lot.level });
      return false;
    }
    default: {
      const amount = CARD_MONEY[card]!;
      if (amount < 0) return charge(state, [{ to: "pot", amount: -amount }], "card");
      transfer(state, "bank", seat, amount, "card");
      return false;
    }
  }
}

function raise(state: TycoonState, tile: number, cost: number): void {
  const lot = state.lots[tile]!;
  lot.level++;
  state.players[lot.owner!]!.money -= cost;
  emit(state, { type: "build", seat: lot.owner!, tile, level: lot.level, cost });
}

function take(state: TycoonState, tile: number): void {
  const seat = state.turn;
  state.lots[tile]!.owner = seat;
  if (ownsGroup(state, seat, tile)) {
    const info = TILES[tile]!;
    if (info.kind === "land") emit(state, { type: "set", seat, group: info.group });
  }
}

/** Hết việc ở ô này: đổ đôi thì đi tiếp, không thì sang người sau. */
function endTurn(state: TycoonState): void {
  const player = state.players[state.turn]!;
  state.phase = "roll";
  state.built = false;
  const left = alive(state);
  if (left.length <= 1) {
    state.finished = true;
    return;
  }
  if (player.out === null && player.jail === 0 && state.doubles > 0) return;

  state.doubles = 0;
  const count = state.players.length;
  const order = (seat: number) => (seat - state.startSeat + count) % count;
  const previous = state.turn;
  do state.turn = (state.turn + 1) % count;
  while (state.players[state.turn]!.out !== null);
  if (order(state.turn) > order(previous)) return;
  if (state.round === state.maxRounds) {
    state.finished = true;
    return;
  }
  const before = isFever(state);
  state.round++;
  if (!before && isFever(state)) emit(state, { type: "fever" });
}

function rollDice(state: TycoonState, rng: Rng): boolean {
  const seat = state.turn;
  const player = state.players[seat]!;
  const dice: [number, number] = [1 + randomInt(rng, 6), 1 + randomInt(rng, 6)];
  const isDouble = dice[0] === dice[1];
  state.dice = dice;
  state.rolls++;
  emit(state, { type: "roll", seat, dice });

  if (player.jail > 0) {
    if (!isDouble) {
      if (player.jail >= JAIL_TURNS) {
        player.jail = 0;
        emit(state, { type: "freed", seat, how: "served" });
      } else {
        player.jail++;
        emit(state, { type: "stay", seat });
      }
      return false;
    }
    player.jail = 0;
    emit(state, { type: "freed", seat, how: "double" });
    // Đổ đôi để ra tù thì không được đi thêm lượt.
    state.doubles = 0;
  } else {
    state.doubles = isDouble ? state.doubles + 1 : 0;
    if (state.doubles === 3) {
      sendToJail(state);
      return false;
    }
  }
  walk(state, dice[0] + dice[1]);
  return land(state, rng);
}

export type TycoonMove =
  | { type: "roll" }
  | { type: "bail" }
  | { type: "pass" }
  | { type: "build"; tile: number }
  | { type: "buy" }
  | { type: "takeover" }
  | { type: "skip" }
  | { type: "sell"; tiles: number[] };

export function applyTycoonMove(previous: TycoonState, move: TycoonMove, rng: Rng): TycoonState {
  // Chép tay phần sẽ sửa; `structuredClone` cả ván chậm gấp nhiều lần.
  const state: TycoonState = {
    ...previous,
    players: previous.players.map((player) => ({ ...player })),
    lots: previous.lots.map((lot) => ({ ...lot })),
    deck: [...previous.deck],
    dues: [],
    events: [],
    seq: previous.seq + 1,
  };
  const seat = state.turn;
  const player = state.players[seat]!;
  const need = (condition: boolean) => {
    if (!condition) throw new IllegalMoveError("invalidMove");
  };

  switch (move.type) {
    case "roll":
      need(state.phase === "roll");
      if (!rollDice(state, rng)) endTurn(state);
      return state;
    case "bail":
    case "pass":
      need(state.phase === "roll" && player.jail > 0);
      if (move.type === "bail") {
        need(player.money >= BAIL);
        transfer(state, seat, "pot", BAIL, "bail");
      } else {
        need(player.passes > 0);
        player.passes--;
      }
      player.jail = 0;
      emit(state, { type: "freed", seat, how: move.type });
      return state;
    case "build":
      need(buildableLots(state).includes(move.tile));
      raise(state, move.tile, buildCost(move.tile));
      state.built = true;
      return state;
    case "buy": {
      need(state.phase === "buy");
      const tile = player.position;
      const { price } = lotTile(tile)!;
      player.money -= price;
      emit(state, { type: "buy", seat, tile, price });
      take(state, tile);
      break;
    }
    case "takeover": {
      need(state.phase === "takeover");
      const tile = player.position;
      const from = state.lots[tile]!.owner!;
      const price = takeoverPrice(state, tile);
      player.money -= price;
      state.players[from]!.money += price;
      emit(state, { type: "takeover", seat, from, tile, price });
      take(state, tile);
      break;
    }
    case "skip":
      need(state.phase === "buy" || state.phase === "takeover");
      break;
    case "sell": {
      need(state.phase === "debt" && new Set(move.tiles).size === move.tiles.length);
      need(move.tiles.every((tile) => state.lots[tile]?.owner === seat));
      const raised = move.tiles.reduce((sum, tile) => sum + sellPrice(state, tile), 0);
      state.dues = previous.dues;
      need(player.money + raised >= totalDue(state));
      sell(state, seat, move.tiles);
      settleDues(state);
      break;
    }
  }
  endTurn(state);
  return state;
}

/** Còn sống thì xếp theo tài sản, trên mọi người đã phá sản; ai phá sản sau thì hơn. */
export function tycoonPlaces(state: TycoonState): number[] {
  const scores = state.players.map((player, seat) =>
    player.out === null ? netWorth(state, seat) : player.out - state.players.length,
  );
  return scores.map((score) => 1 + scores.filter((other) => other > score).length);
}
