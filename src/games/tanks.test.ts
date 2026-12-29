import { describe, expect, it } from "vitest";
import { isCoop } from "./catalog";
import { seededRng } from "./rng";
import type { BattleEvent, Mode, TanksState } from "./tanks/battle";
import { BASES, COLUMNS, FIELDS, MAP_IDS, ROWS, blockAt, tileAt, type Spot } from "./tanks/field";
import { tanks, type TanksMove } from "./tanks/game";
import {
  DOUBLE_TICKS,
  RESPAWN_TICKS,
  STRIKE_TICKS,
  choose,
  createTanksState,
  enqueue,
  teamScores,
  tickTanks,
} from "./tanks/logic";
import { driveDistance } from "./tanks/navigation";
import { flyShell } from "./tanks/shells";
import { isHiddenFrom } from "./tanks/sight";
import {
  SPECS,
  createTank,
  reloadOf,
  stepTank,
  type Buttons,
  type Tank,
  type TankKind,
} from "./tanks/tank";
import { WAVES } from "./tanks/waves";
import { NOWHERE, packTanks, readTanks } from "./tanks/wire";
import type { BotLevel } from "./types";

const EAST = 0;
const WEST = Math.PI;
const NORTH = -Math.PI / 2;
const IDLE: Buttons = { x: 0, z: 0, aim: EAST, fire: false, skill: false };
/** Dải cỏ trống dài chín ô ở mép dưới sân bờ sông. */
const LAWN: Spot = { x: 5.5, z: 26.5 };
const right = (by: number): Spot => ({ x: LAWN.x + by, z: LAWN.z });
const rng = seededRng(7);

/** Ván đang đánh, không quà, không khiên; xe đứng cách nhau năm ô trên dải cỏ trống. */
function battle(mode: Mode = "solo", kinds: TankKind[] = ["ranger", "ranger"]): TanksState {
  let state = createTanksState(kinds.length, "meadow", mode, 3, seededRng(1));
  kinds.forEach((kind, seat) => (state = choose(state, seat, kind)));
  while (state.stage !== "play") state = tickTanks(state, rng);
  return {
    ...state,
    gifts: state.gifts.map(() => ({ kind: "star", backAt: 999_999 })),
    siege: state.siege && { ...state.siege, restUntil: 999_999 },
    players: state.players.map((player, seat) => ({
      ...player,
      shieldUntil: 0,
      tank: createTank(kinds[seat]!, right(seat * 5), EAST),
    })),
  };
}
const change = (state: TanksState, seat: number, patch: object, tank: Partial<Tank> = {}) => ({
  ...state,
  players: state.players.with(seat, {
    ...state.players[seat]!,
    ...patch,
    tank: { ...state.players[seat]!.tank, ...tank },
  }),
});
/** Chạy tiếp, mỗi ghế giữ nguyên một lệnh; gom lại mọi chuyện đã xảy ra. */
function run(state: TanksState, ticks: number, orders: Record<number, Partial<Buttons>> = {}) {
  const events = new Map<number, BattleEvent>();
  for (let i = 0; i < ticks; i++) {
    for (const [seat, order] of Object.entries(orders)) {
      const index = Number(seat);
      const seq = state.seats[index]!.ack + 1;
      state = enqueue(state, index, { ...IDLE, ...order, seq });
    }
    state = tickTanks(state, rng);
    for (const event of state.events) events.set(event.id, event);
  }
  return { state, events: [...events.values()] };
}
const typesOf = (events: readonly BattleEvent[]) => events.map(({ type }) => type);

describe("tank battle maps", () => {
  it.each(MAP_IDS)("lets every spawn on %s reach every pickup and both bases", (map) => {
    const { spawns, pickups, tiles } = FIELDS[map];
    expect(tiles).toHaveLength(COLUMNS * ROWS);
    expect(spawns.length).toBeGreaterThanOrEqual(8);
    for (const spawn of spawns)
      for (const spot of [...pickups, ...BASES.map(({ x, z }) => ({ x, z: z < 14 ? 5.5 : 22.5 }))])
        expect(driveDistance(map, spawn, spot)).not.toBeNull();
  });
});

describe("tank battle driving and shooting", () => {
  it("drives at its own speed, turns its hull and stops at walls", () => {
    const around = { ground: battle(), bases: [], others: [] };
    const go = (kind: TankKind) => {
      let tank = createTank(kind, LAWN, EAST);
      for (let i = 0; i < 20; i++) ({ tank } = stepTank(tank, { ...IDLE, x: 1 }, around));
      return tank.x - LAWN.x;
    };
    expect(go("scout")).toBeGreaterThan(go("ranger"));
    expect(go("ranger")).toBeGreaterThan(go("heavy"));

    let tank = createTank("ranger", { x: 1.5, z: 26.5 }, EAST);
    for (let i = 0; i < 30; i++) ({ tank } = stepTank(tank, { ...IDLE, x: -1 }, around));
    expect(tank.x).toBeGreaterThan(0.5);
    // Xích chạy lùi được nên quay ngược lại không phải xoay thân, rẽ ngang thì phải xoay.
    expect(Math.cos(tank.hull)).toBeGreaterThan(0.9);
    for (let i = 0; i < 20; i++) ({ tank } = stepTank(tank, { ...IDLE, z: -1 }, around));
    expect(Math.abs(Math.sin(tank.hull))).toBeGreaterThan(0.9);
  });

  it("hits a rival, waits for the reload, and never hurts a teammate", () => {
    const { state, events } = run(battle(), 24, { 0: { fire: true } });
    expect(state.players[1]!.health).toBeLessThan(SPECS.ranger.health);
    const shots = events.filter(({ type }) => type === "shot").map(({ tick }) => tick);
    expect(shots[1]! - shots[0]!).toBeGreaterThanOrEqual(reloadOf("ranger", 0, false) - 1);

    // Ghế 1 và 3 cùng đội Đỏ: đạn bay xuyên qua.
    const mates = change(battle("team", ["ranger", "ranger", "ranger"]), 1, {}, { x: 30, z: 3 });
    const passed = run({ ...mates }, 24, { 0: { fire: true } });
    expect(passed.state.players[2]!.health).toBe(SPECS.ranger.health);
  });

  it("breaks brick, bounces off steel once and lets shells cross water", () => {
    const state = battle();
    const find = (tile: string) => {
      const index = FIELDS.meadow.tiles.findIndex((each) => each === tile);
      return { x: (index % COLUMNS) + 0.5, z: Math.floor(index / COLUMNS) + 0.5 };
    };
    const brick = find("brick");
    const shell = (at: Spot, bounces: number) => ({
      ...at,
      vx: 0,
      vz: 14,
      bounces,
    });
    const crash = (at: Spot, bounces = 1) => {
      let flying = shell({ x: at.x, z: at.z - 1.5 }, bounces);
      const hits: (string | null)[] = [];
      let turned = false;
      for (let i = 0; i < 8; i++) {
        const flight = flyShell(state, flying);
        if (flight.bounced) turned = true;
        hits.push(flight.hit);
        if (flight.hit) break;
        flying = flight.shell;
      }
      return { hits, turned };
    };
    expect(crash(find("steel")).turned).toBe(true);
    expect(crash(find("steel"), 0).hits).toContain("steel");
    expect(crash(find("water")).hits).not.toContain("water");

    // Bắn trúng gạch thì ô đó trống, một lúc sau mọc lại.
    const { x, z } = brick;
    const column = Math.floor(x);
    const row = Math.floor(z);
    const facing = change(state, 0, {}, { x: x - 1.6, z, aim: EAST });
    const after = run(facing, 12, { 0: { fire: true } });
    expect(blockAt(state, column, row)).toBe("brick");
    expect(blockAt(after.state, column, row)).toBeNull();
    const parked = change(after.state, 0, {}, { ...right(0) });
    expect(blockAt(run(parked, 640).state, column, row)).toBe("brick");
  });

  it("destroys both shells when opposite sides hit each other's shot", () => {
    const { state, events } = run(battle(), 8, {
      0: { fire: true, aim: EAST },
      1: { fire: true, aim: WEST },
    });
    expect(events.some((event) => event.type === "spark" && event.on === "shell")).toBe(true);
    expect(state.players.map(({ health }) => health)).toEqual([115, 115]);
  });

  it("gives each tank its own skill", () => {
    const scout = run(battle("solo", ["scout", "ranger"]), 16, { 0: { x: 1, skill: true } });
    expect(typesOf(scout.events)).toContain("skill");
    expect(scout.state.players[1]!.health).toBeLessThan(SPECS.ranger.health);

    const mined = run(battle(), 2, { 0: { skill: true } }).state;
    expect(mined.mines).toHaveLength(1);
    const moved = change(change(mined, 0, {}, { x: 25 }), 1, {}, { ...right(0.4) });
    const boom = run(moved, 30);
    expect(boom.events.some((event) => event.type === "blast" && event.cause === "mine")).toBe(
      true,
    );
    expect(boom.state.players[1]!.health).toBeLessThan(SPECS.ranger.health);

    const heavy = run(battle("solo", ["heavy", "ranger"]), 14, { 0: { skill: true } });
    expect(heavy.events.some((event) => event.type === "blast" && event.cause === "heavy")).toBe(
      true,
    );
  });
});

describe("tank battle scoring", () => {
  const weak = (mode: Mode = "solo") => change(battle(mode), 1, { health: 1 });

  it("scores a kill, drops a gun level and brings the loser back with a shield", () => {
    const { state, events } = run(change(weak(), 1, {}, { level: 2 }), 12, { 0: { fire: true } });
    expect(events.find((event) => event.type === "kill")).toMatchObject({
      by: 0,
      target: 1,
      points: 1,
      feat: "first",
    });
    expect(state.players[0]).toMatchObject({ score: 1, kills: 1 });
    expect(state.players[1]).toMatchObject({ deaths: 1 });
    const back = run(state, RESPAWN_TICKS + 1).state;
    expect(back.players[1]).toMatchObject({ backAt: null, health: SPECS.ranger.health });
    expect(back.players[1]!.tank.level).toBe(1);
    expect(back.players[1]!.shieldUntil).toBeGreaterThan(back.tick);
  });

  it("doubles points near the end and finishes on time", () => {
    const state = weak();
    const late = run({ ...state, tick: state.length! - DOUBLE_TICKS }, 12, { 0: { fire: true } });
    expect(late.state.players[0]!.score).toBe(2);
    const end = run({ ...late.state, tick: late.state.length! - 1 }, 1).state;
    expect(end).toMatchObject({ stage: "over", places: [1, 2] });
    expect(tanks.result(end)).toEqual({ places: [1, 2] });
  });

  it("opens gifts and drops strikes on rivals only", () => {
    const base = battle();
    const gift = FIELDS.meadow.pickups[0]!;
    const take = (kind: TanksState["gifts"][number]["kind"], patch: object = {}) =>
      run(
        change({ ...base, gifts: base.gifts.with(0, { kind, backAt: 0 }) }, 0, patch, { ...gift }),
        1,
      ).state;
    expect(take("star").players[0]!.tank.level).toBe(1);
    expect(take("repair", { health: 20 }).players[0]!.health).toBeGreaterThan(80);
    expect(take("shield").players[0]!.shieldUntil).toBeGreaterThan(base.tick + 60);
    const strike = take("strike");
    expect(strike.strikes).toMatchObject([{ by: 0, x: right(5).x }]);
    const after = run(strike, STRIKE_TICKS + 1).state;
    expect(after.players[1]!.health).toBeLessThan(SPECS.ranger.health);
    expect(after.players[0]!.health).toBe(SPECS.ranger.health);
  });

  it("ends a team match at once when a base falls", () => {
    const state = battle("team");
    const { x, z } = BASES[1];
    const close = change(
      { ...state, bases: state.bases.map((base) => ({ ...base, health: 1 })) },
      0,
      {},
      { x, z: z + 3, aim: Math.PI / 2 },
    );
    const { state: end, events } = run({ ...close, broken: close.broken.map(() => 1) }, 14, {
      0: { fire: true, aim: NORTH },
    });
    expect(typesOf(events)).toContain("fallen");
    expect(end).toMatchObject({ stage: "over", places: [1, 2] });
    expect(teamScores(end)).toHaveLength(2);
  });
});

describe("holding the base together", () => {
  it("makes the whole room win or lose as one", () => {
    expect(isCoop("tanks", { mode: "defend" })).toBe(true);
    expect(isCoop("tanks", { mode: "team" })).toBe(false);
    expect(isCoop("shootout", { mode: "team" })).toBe(false);

    const state = battle("defend");
    const last = { ...state.siege!, wave: WAVES[3]!, queue: [], restUntil: 0 };
    expect(run({ ...state, siege: last, foes: [] }, 2).state.places).toEqual([1, 1]);

    const doomed = {
      ...state,
      bases: [{ ...state.bases[0]!, health: 1 }],
      broken: state.broken.map(() => 1),
      siege: { ...state.siege!, wave: 1, restUntil: 0, queue: [] },
      foes: [
        {
          id: 100,
          tank: { ...createTank("grunt", { x: BASES[0].x, z: BASES[0].z - 5 }, -NORTH) },
          health: 50,
          healthMax: 50,
          readyAt: 0,
          isHunter: false,
        },
      ],
    } as TanksState;
    expect(run(doomed, 60).state).toMatchObject({ stage: "over", places: [2, 2] });
  });

  it("sends waves that grow and ends with a boss", () => {
    let state = battle("defend");
    state = { ...state, siege: { ...state.siege!, restUntil: 1 } };
    const first = run(state, 3);
    expect(first.events).toContainEqual(expect.objectContaining({ type: "wave", wave: 1 }));
    const last = { ...state, siege: { ...state.siege!, wave: WAVES[3]! - 1, restUntil: 1 } };
    const boss = run(last, 3);
    expect(boss.events).toContainEqual(expect.objectContaining({ type: "wave", hasBoss: true }));
  });
});

describe("tank battle frames", () => {
  it("round-trips a frame and keeps bush hiders out of rivals' frames", () => {
    const bush = FIELDS.meadow.tiles.findIndex((tile) => tile === "bush");
    const spot = { x: (bush % COLUMNS) + 0.5, z: Math.floor(bush / COLUMNS) + 0.5 };
    const state = change(battle(), 1, { seenUntil: 0 }, spot);
    expect(tileAt("meadow", spot.x, spot.z)).toBe("bush");
    expect(isHiddenFrom(state, 1, 0)).toBe(true);
    const seen = readTanks(JSON.parse(JSON.stringify(packTanks(state, 0))) as never);
    expect(seen.players[1]).toMatchObject({ isHidden: true, tank: { x: NOWHERE } });
    expect(readTanks(packTanks(state, 1)).players[1]!.tank.x).toBeCloseTo(spot.x);
    expect(readTanks(packTanks(state, null)).players[1]!.isHidden).toBe(false);
    // Vừa bắn thì lộ.
    const shown = change(state, 1, { seenUntil: state.tick + 5 });
    expect(isHiddenFrom(shown, 1, 0)).toBe(false);
  });

  it("rejects late picks and out-of-range commands, and ignores stale ones", () => {
    const state = battle();
    expect(() => choose(state, 0, "heavy")).toThrow();
    const parse = (move: unknown) => tanks.moveSchema.safeParse(move).success;
    const drive: TanksMove = { type: "drive", seq: 1, ...IDLE };
    expect(parse(drive)).toBe(true);
    expect(parse({ ...drive, x: 4 })).toBe(false);
    expect(parse({ type: "pick", kind: "boss" })).toBe(false);
    const queued = enqueue(state, 0, { ...IDLE, seq: 5 });
    expect(enqueue(queued, 0, { ...IDLE, seq: 5 })).toBe(queued);
  });
});

describe("tank battle bots", () => {
  const play = (mode: Mode, map: (typeof MAP_IDS)[number], levels: BotLevel[], minutes = 2) => {
    const random = seededRng(levels.length * 31 + map.length);
    let state = tanks.createState({
      playerCount: levels.length,
      options: { map, mode, minutes },
      startSeat: 0,
      rng: random,
    });
    for (let i = 0; i < 9_000 && !tanks.result(state); i++) {
      for (const seat of tanks.realtime!.idleSeats(state)) {
        const move = tanks.chooseMove({ state, seat, level: levels[seat]!, rng: random });
        state = tanks.applyMove(state, seat, tanks.moveSchema.parse(move), random);
      }
      state = tanks.realtime!.tick(state, random);
    }
    return state;
  };

  it("finishes full matches, and hard bots beat easy ones", () => {
    const state = play("solo", "desert", ["easy", "hard", "easy", "hard"]);
    expect(state.stage).toBe("over");
    const kills = state.players.map((player) => player.kills);
    expect(kills[1]! + kills[3]!).toBeGreaterThan(kills[0]! + kills[2]!);
    expect(play("team", "snow", ["medium", "medium", "medium", "medium"]).places).not.toBeNull();
  }, 30_000);

  it("clears a short siege with bot teammates", () => {
    const state = play("defend", "meadow", ["medium", "medium", "medium"]);
    expect(state.places).toEqual([1, 1, 1]);
    expect(state.siege!.wave).toBe(WAVES[2]);
  }, 30_000);
});
