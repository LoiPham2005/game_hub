import { describe, expect, it } from "vitest";
import { GAME_REGISTRY } from "./registry";
import { seededRng } from "./rng";
import {
  FESTIVAL,
  GROUPS,
  JAIL,
  LAND_IDS,
  LOTS,
  STATIONS,
  TILES,
  groupTiles,
  tileOf,
} from "./tycoon/board";
import { tycoon } from "./tycoon/game";
import {
  BAIL,
  HOTEL,
  POT_BASE,
  SALARY,
  applyTycoonMove,
  baseRent,
  buildCost,
  buildableLots,
  createTycoonState,
  isFever,
  netWorth,
  rentOf,
  sellPrice,
  suggestSale,
  takeoverPrice,
  tycoonPlaces,
  type Card,
  type TycoonState,
} from "./tycoon/logic";
import { eventsMs, replay, sceneOf } from "./tycoon/timeline";
import { BOT_LEVELS, type Rng } from "./types";

/** Nguồn ngẫu nhiên đổ ra đúng các mặt xúc xắc cho trước. */
function rolling(...faces: number[]): Rng {
  const queue = [...faces];
  return () => ((queue.shift() ?? 1) - 0.5) / 6;
}
const start = (players = 2) => createTycoonState(players, 0, seededRng(1));

/** Ván đã sửa sẵn vài chỗ. */
function set(
  state: TycoonState,
  change: {
    at?: number[];
    money?: number[];
    lots?: Record<number, [owner: number, level?: number]>;
    card?: Card;
  } & Partial<Omit<TycoonState, "lots">>,
): TycoonState {
  const { at, money, lots, card, ...rest } = change;
  const next = structuredClone({ ...state, ...rest });
  at?.forEach((position, seat) => (next.players[seat]!.position = position));
  money?.forEach((amount, seat) => (next.players[seat]!.money = amount));
  for (const [tile, [owner, level = 0]] of Object.entries(lots ?? {})) {
    next.lots[Number(tile)] = { owner, level };
  }
  if (card) next.deck = [card];
  return next;
}
const roll = (state: TycoonState, a: number, b: number) =>
  applyTycoonMove(state, { type: "roll" }, rolling(a, b));
const types = (state: TycoonState) => state.events.map((event) => event.type);

const HA_NOI = tileOf("haNoi");
const HCM = tileOf("hoChiMinh");
const LAO_CAI = tileOf("laoCai");

describe("tycoon board", () => {
  it("has 16 provinces in pairs, 4 hubs and a corner every seven tiles", () => {
    expect(TILES).toHaveLength(28);
    expect(STATIONS).toHaveLength(4);
    expect(LOTS).toHaveLength(LAND_IDS.length + 4);
    expect([0, JAIL, FESTIVAL, 21].map((index) => TILES[index]!.kind)).toEqual([
      "start",
      "jail",
      "festival",
      "goToJail",
    ]);
    for (const id of LAND_IDS) expect(groupTiles(tileOf(id))).toHaveLength(2);
    expect(GROUPS).toHaveLength(8);
  });
});

describe("tycoon turns", () => {
  it("offers a free lot, sells it and passes the turn", () => {
    const landed = roll(start(), 1, 2);
    expect(landed).toMatchObject({ phase: "buy", turn: 0, dice: [1, 2] });
    const bought = applyTycoonMove(landed, { type: "buy" }, rolling());
    expect(bought.lots[LAO_CAI]).toEqual({ owner: 0, level: 0 });
    expect(bought.players[0]!.money).toBe(start().players[0]!.money - 80);
    expect(bought).toMatchObject({ phase: "roll", turn: 1 });

    const skipped = applyTycoonMove(landed, { type: "skip" }, rolling());
    expect(skipped.lots[LAO_CAI]!.owner).toBeNull();
    expect(skipped.turn).toBe(1);
  });

  it("does not offer what the player cannot afford", () => {
    expect(roll(set(start(), { money: [79] }), 1, 2)).toMatchObject({ phase: "roll", turn: 1 });
  });

  it("gives another roll for a double and jail for the third", () => {
    const first = roll(set(start(), { card: "scrap" }), 1, 1);
    expect(first).toMatchObject({ turn: 0, phase: "roll", doubles: 1 });
    const third = roll(set(first, { doubles: 2 }), 2, 2);
    expect(third.players[0]).toMatchObject({ position: JAIL, jail: 1 });
    expect(third).toMatchObject({ turn: 1, doubles: 0 });
  });

  it("pays the salary while passing the start", () => {
    const state = roll(set(start(), { at: [26] }), 1, 2);
    expect(state.players[0]).toMatchObject({ position: 1 });
    expect(state.events.map((event) => event.type)).toEqual(["roll", "move", "pay", "move"]);
    expect(state.players[0]!.money).toBe(start().players[0]!.money + SALARY);
  });

  it("charges rent, then lets the visitor take the land over for double", () => {
    const before = set(start(), { lots: { [LAO_CAI]: [1, 2] } });
    const rent = rentOf(before, LAO_CAI);
    const state = roll(before, 1, 2);
    expect(state.players.map((p, i) => p.money - before.players[i]!.money)).toEqual([-rent, rent]);
    expect(state.phase).toBe("takeover");

    const price = takeoverPrice(state, LAO_CAI);
    expect(price).toBe(2 * (80 + 2 * buildCost(LAO_CAI)));
    const taken = applyTycoonMove(state, { type: "takeover" }, rolling());
    expect(taken.lots[LAO_CAI]).toEqual({ owner: 0, level: 2 });
    expect(taken.players[1]!.money).toBe(state.players[1]!.money + price);
  });

  it("never sells a hotel to a visitor", () => {
    const state = roll(set(start(), { lots: { [LAO_CAI]: [1, HOTEL] } }), 1, 2);
    expect(state).toMatchObject({ phase: "roll", turn: 1 });
  });

  it("builds once per roll, only on your own land", () => {
    const before = set(start(), { lots: { [HA_NOI]: [0], [HCM]: [1], 4: [0] } });
    expect(buildableLots(before)).toEqual([HA_NOI]);
    const built = applyTycoonMove(before, { type: "build", tile: HA_NOI }, rolling());
    expect(built.lots[HA_NOI]!.level).toBe(1);
    expect(built).toMatchObject({ turn: 0, phase: "roll" });
    expect(() => applyTycoonMove(built, { type: "build", tile: HA_NOI }, rolling())).toThrow();
    expect(() => applyTycoonMove(before, { type: "build", tile: HCM }, rolling())).toThrow();
    // Đổ đôi được đi thêm thì cũng được xây thêm.
    expect(roll(set(built, { card: "scrap" }), 1, 1).built).toBe(false);
  });

  it("raises rent for a full set, more hubs and the final rounds", () => {
    const alone = set(start(), { lots: { [HA_NOI]: [0, 1] } });
    const pair = set(alone, { lots: { [HCM]: [0] } });
    expect(rentOf(pair, HA_NOI)).toBeGreaterThan(rentOf(alone, HA_NOI));
    const hubs = set(start(), { lots: { 4: [0], 11: [0], 18: [1] } });
    expect([rentOf(hubs, 4), rentOf(hubs, 18), baseRent(hubs, 25, 0, 0)]).toEqual([100, 50, 200]);
    const fever = set(alone, { round: alone.maxRounds });
    expect(isFever(fever)).toBe(true);
    expect(rentOf(fever, HA_NOI)).toBe(2 * rentOf(alone, HA_NOI));
  });
});

describe("tycoon jail and pot", () => {
  const jailed = () => {
    const state = set(start(), { at: [JAIL] });
    state.players[0]!.jail = 1;
    return state;
  };

  it("lets you pay, use a card or roll a double to leave", () => {
    const paid = applyTycoonMove(jailed(), { type: "bail" }, rolling());
    expect(paid).toMatchObject({ turn: 0, phase: "roll", pot: POT_BASE + BAIL });
    expect(paid.players[0]!.jail).toBe(0);

    expect(() => applyTycoonMove(jailed(), { type: "pass" }, rolling())).toThrow();
    const holder = jailed();
    holder.players[0]!.passes = 1;
    expect(applyTycoonMove(holder, { type: "pass" }, rolling()).players[0]).toMatchObject({
      jail: 0,
      passes: 0,
    });

    const lucky = roll(jailed(), 3, 3);
    expect(lucky.players[0]).toMatchObject({ jail: 0, position: JAIL + 6 });
    expect(lucky.doubles).toBe(0);
  });

  it("frees you after two failed rolls", () => {
    const once = roll(jailed(), 1, 2);
    expect(once.players[0]).toMatchObject({ jail: 2, position: JAIL });
    const twice = roll(set(once, { turn: 0 }), 1, 2);
    expect(twice.players[0]).toMatchObject({ jail: 0, position: JAIL });
    expect(twice.turn).toBe(1);
  });

  it("collects tax in the pot and pays it all out at the festival", () => {
    const taxed = roll(set(start(), { at: [JAIL - 1], money: [1000] }), 1, 2);
    expect(taxed).toMatchObject({ pot: POT_BASE + 100 });
    expect(taxed.players[0]!.money).toBe(900);
    const lucky = roll(set(taxed, { turn: 0, at: [FESTIVAL - 3] }), 1, 2);
    expect(lucky.players[0]!.money).toBe(900 + POT_BASE + 100);
    expect(lucky.pot).toBe(POT_BASE);
  });
});

describe("tycoon cards", () => {
  /** Đứng cách ô Lì xì đầu tiên 3 ô. */
  const draw = (card: Card, change: Parameters<typeof set>[1] = {}) =>
    roll(set(start(3), { at: [27], card, ...change }), 1, 2);
  const cash = 2200 + SALARY;

  it("moves money between players", () => {
    const base = set(start(3), { money: [1000, 1000, 10] });
    const gifts = roll(set(base, { at: [27], card: "birthday" }), 1, 2);
    expect(gifts.players.map((p) => p.money)).toEqual([1000 + SALARY + 50, 960, 0]);
    const treat = roll(set(base, { at: [27], card: "treat" }), 1, 2);
    expect(treat.players.map((p) => p.money)).toEqual([1000 + SALARY - 80, 1040, 50]);
    expect(draw("lottery").players[0]!.money).toBe(cash + 200);
    expect(draw("phone").pot).toBe(POT_BASE + 100);
  });

  it("moves the player and resolves the new tile", () => {
    expect(draw("toHaNoi")).toMatchObject({ phase: "buy" });
    expect(draw("toHaNoi").players[0]!.position).toBe(HA_NOI);
    expect(draw("toStation").players[0]!.position).toBe(4);
    expect(draw("homeForTet").players[0]).toMatchObject({ position: 0, money: cash + SALARY });
    expect(draw("racing").players[0]).toMatchObject({ position: JAIL, jail: 1 });
    expect(draw("toFestival").players[0]!.money).toBe(cash + POT_BASE);
    expect(draw("pass").players[0]!.passes).toBe(1);
    // Lùi 3 ô từ ô 2 về ô 27, không lĩnh lương khi đi ngược qua Xuất phát.
    expect(draw("backThree").players[0]).toMatchObject({ position: 27, money: cash });
  });

  it("builds for free, floods the richest rival and bills storm repairs", () => {
    const lots = { [HA_NOI]: [0, 1], [HCM]: [1, 3], [LAO_CAI]: [2, 1] } as const;
    const change = { lots: lots as unknown as Record<number, [number, number]> };
    expect(draw("sponsor", change).lots[HA_NOI]!.level).toBe(2);
    expect(draw("flood", change).lots[HCM]!.level).toBe(2);
    expect(draw("storm", change).pot).toBe(POT_BASE + 25);
  });
});

describe("tycoon debt", () => {
  /** Ghế 0 tới khách sạn TP.HCM của ghế 1 với 100 trong túi. */
  const visitHotel = (lots: Record<number, [number, number?]> = {}, players = 2) =>
    roll(
      set(start(players), {
        at: [HCM - 3],
        money: [100],
        lots: { [HCM]: [1, HOTEL], ...lots },
      }),
      1,
      2,
    );

  it("waits for a sale that covers the rent", () => {
    const state = visitHotel({ [HA_NOI]: [0, 3], [LAO_CAI]: [0], 4: [0] });
    expect(state).toMatchObject({ phase: "debt", turn: 0 });
    expect(() => applyTycoonMove(state, { type: "sell", tiles: [LAO_CAI] }, rolling())).toThrow();
    expect(() => applyTycoonMove(state, { type: "sell", tiles: [HCM] }, rolling())).toThrow();
    expect(() =>
      applyTycoonMove(state, { type: "sell", tiles: [HA_NOI, HA_NOI] }, rolling()),
    ).toThrow();

    const tiles = suggestSale(state, 0);
    const paid = applyTycoonMove(state, { type: "sell", tiles }, rolling());
    const raised = tiles.reduce((sum, tile) => sum + sellPrice(state, tile), 0);
    expect(paid.players[0]!.money).toBe(100 + raised - rentOf(state, HCM));
    expect(paid.lots[tiles[0]!]).toEqual({ owner: null, level: 0 });
    expect(paid).toMatchObject({ turn: 1, phase: "roll", dues: [] });
  });

  it("goes bankrupt when everything is not enough, and the game goes on", () => {
    const state = visitHotel({ [LAO_CAI]: [0] }, 3);
    expect(types(state)).toEqual(["roll", "move", "sell", "pay", "bankrupt"]);
    expect(state.players[0]).toMatchObject({ money: 0, out: 0 });
    expect(state.players[1]!.money).toBe(2200 + 100 + 40);
    expect(state.lots[LAO_CAI]!.owner).toBeNull();
    expect(state).toMatchObject({ finished: false, turn: 1 });
    expect(tycoon.isOut!(state, 0)).toBe(true);
    // Vòng sau bỏ qua người đã phá sản.
    expect(roll(set(state, { turn: 2, at: [0, 0, 26] }), 1, 1).turn).toBe(2);
    expect(roll(set(state, { turn: 2, at: [0, 0, JAIL - 3] }), 1, 2).turn).toBe(1);
  });

  it("ends when one player is left", () => {
    const state = visitHotel();
    expect(state.finished).toBe(true);
    expect(tycoonPlaces(state)).toEqual([2, 1]);
  });
});

describe("tycoon ending", () => {
  it("announces the land rush, then ranks by worth when the rounds run out", () => {
    const calm = set(start(), { turn: 1, at: [0, JAIL - 3] });
    const rush = roll({ ...calm, round: calm.maxRounds - 5 }, 1, 2);
    expect(rush.round).toBe(calm.maxRounds - 4);
    expect(types(rush)).toContain("fever");

    const last = set(calm, { round: calm.maxRounds, money: [500, 600], lots: { [HA_NOI]: [0] } });
    const over = roll(last, 1, 2);
    expect(over.finished).toBe(true);
    expect(netWorth(over, 0)).toBe(500 + 360);
    expect(tycoon.result(over)).toEqual({ places: [1, 2] });
    expect(tycoon.currentSeat(over)).toBeNull();
  });

  it("ranks later bankruptcies above earlier ones", () => {
    const state = set(start(4), { money: [0, 700, 0, 900] });
    state.players[0]!.out = 1;
    state.players[2]!.out = 0;
    expect(tycoonPlaces(state)).toEqual([3, 2, 4, 1]);
  });
});

describe("tycoon game definition", () => {
  it("hides the card deck from everyone", () => {
    expect(tycoon.viewFor(start(), 0)).not.toHaveProperty("deck");
    expect(tycoon.viewFor(start(), null)).not.toHaveProperty("deck");
  });

  it("plays whole games legally, and the events replay to the same scene", () => {
    const game = GAME_REGISTRY.tycoon;
    for (let seed = 1; seed <= 24; seed++) {
      const rng = seededRng(seed);
      const playerCount = 2 + (seed % 3);
      let state = game.createState({ playerCount, options: {}, startSeat: 1, rng }) as TycoonState;
      let moves = 0;
      while (!game.result(state)) {
        const seat = game.currentSeat(state)!;
        const level = BOT_LEVELS[(seed + seat) % 3]!;
        const move = game.moveSchema.parse(game.chooseMove({ state, seat, level, rng }));
        const frozen = JSON.stringify(state);
        const next = game.applyMove(state, seat, move, rng) as TycoonState;
        expect(JSON.stringify(state)).toBe(frozen);

        const scene = next.events.reduce((at, e) => replay(at, e, JAIL), sceneOf(state));
        const { pot, ...rest } = sceneOf(next);
        expect(scene).toMatchObject(rest);
        // Hũ vàng vừa bị lấy thì được đổ lại vốn sau khi chiếu xong.
        if (!next.events.some((e) => e.type === "pay" && e.reason === "festival")) {
          expect(scene.pot).toBe(pot);
        }
        expect(next.players.every((player) => player.money >= 0)).toBe(true);
        expect(eventsMs(next.events)).toBeLessThan(20_000);
        state = next;
        expect(++moves).toBeLessThan(2_000);
      }
      expect(game.result(state)!.places).toContain(1);
    }
  });
});
