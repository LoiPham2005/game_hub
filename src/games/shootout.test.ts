import { describe, expect, it } from "vitest";
import { solidsOf, traceShot } from "./shootout/combat";
import {
  BODY_HEIGHT,
  RADIUS,
  ammoOf,
  createFighter,
  giveGun,
  stepFighter,
  type Buttons,
  type Fighter,
  type ShootoutMove,
} from "./shootout/fighter";
import { shootout } from "./shootout/game";
import { GUNS } from "./shootout/guns";
import {
  DOUBLE_TICKS,
  HEALTH,
  INTRO_TICKS,
  RESPAWN_TICKS,
  createShootoutState,
  tickShootout,
} from "./shootout/logic";
import { ARENAS, MAP_IDS } from "./shootout/maps";
import type { MatchEvent, Mode, ShootoutState } from "./shootout/match";
import { walkDistance } from "./shootout/navigation";
import { aimAt, floorAt, isOver, type Block, type Point } from "./shootout/world";
import { readShootout, type ShootoutFrame } from "./shootout/wire";
import type { BotLevel, Rng } from "./types";

const seeded =
  (seed: number): Rng =>
  () => {
    seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
    return seed / 2 ** 32;
  };
/** Không toả đạn: `scatter` nhân với căn của số này. */
const steady: Rng = () => 0;

const IDLE: Buttons = {
  x: 0,
  y: 0,
  yaw: 0,
  pitch: 0,
  fire: false,
  aim: false,
  jump: false,
  roll: false,
  sprint: false,
  reload: false,
  grenade: false,
  swap: false,
  take: false,
};
const wall = (x: number, z: number, h: number, w = 2, d = 2): Block => ({
  look: "crate",
  x,
  z,
  w,
  d,
  h,
});
const walk = (fighter: Fighter, buttons: Partial<Buttons>, ticks: number, blocks: Block[] = []) => {
  for (let i = 0; i < ticks; i++)
    fighter = stepFighter(fighter, { ...IDLE, ...buttons }, blocks).fighter;
  return fighter;
};

/** Ván đang đánh, mọi người bị bắn được ngay, hai ghế đầu đứng ở góc trống của bến cảng. */
function duel(mode: Mode = "solo", count = 2): ShootoutState {
  let state = createShootoutState(count, "harbor", mode, 3, seeded(1));
  while (state.tick < 60) state = tickShootout(state, steady);
  const spots = [
    { x: -20, z: -13 },
    { x: -20, z: -8 },
    { x: 20, z: 13 },
    { x: 20, z: 8 },
  ];
  state = {
    ...state,
    history: [],
    soldiers: state.soldiers.map((soldier, seat) => ({
      ...soldier,
      body: createFighter(spots[seat]!.x, 0, spots[seat]!.z, 0),
    })),
  };
  return tickShootout(state, steady);
}
const edit = (
  state: ShootoutState,
  seat: number,
  change: Partial<ShootoutState["soldiers"][number]>,
): ShootoutState => ({
  ...state,
  soldiers: state.soldiers.with(seat, { ...state.soldiers[seat]!, ...change }),
});
let seq = 0;
const order = (state: ShootoutState, seat: number, buttons: Partial<Buttons>, at = state.tick) => {
  const { yaw, pitch } = state.soldiers[seat]!.body;
  const move: ShootoutMove = { ...IDLE, yaw, pitch, ...buttons, seq: ++seq, at };
  return tickShootout(shootout.applyMove(state, seat, move, steady), steady);
};
const lookAt = (state: ShootoutState, from: number, to: number, height = 1) => {
  const { x, y, z } = state.soldiers[to]!.body;
  const { body } = state.soldiers[from]!;
  // Nòng súng lệch sang vai phải.
  const eye = { x: body.x - 0.6, y: body.y + 1.68, z: body.z };
  return aimAt(eye, { x, y: y + height, z });
};
const eventsOf = <T extends MatchEvent["type"]>(state: ShootoutState, type: T) =>
  state.events.filter((event): event is Extract<MatchEvent, { type: T }> => event.type === type);

describe("shootout movement", () => {
  it("stops at walls and slides along them", () => {
    const { x, z } = walk(createFighter(0, 0, 0, 0), { x: -1, y: 1 }, 40, [wall(0, 4, 3, 30, 2)]);
    expect(z).toBeCloseTo(3 - RADIUS, 2);
    expect(x).toBeGreaterThan(4);
  });

  it("steps up low ledges, needs a jump for crates and cannot climb walls", () => {
    expect(walk(createFighter(0, 0, 0, 0), { y: 1 }, 10, [wall(0, 2, 0.4)]).y).toBe(0.4);
    expect(walk(createFighter(0, 0, 0, 0), { y: 1 }, 20, [wall(0, 2, 1.1)]).y).toBe(0);
    const jump = { y: 1, jump: true };
    expect(walk(createFighter(0, 0, 0, 0), jump, 20, [wall(0, 3, 1.1, 4, 4)]).z).toBeGreaterThan(2);
    expect(walk(createFighter(0, 0, 0, 0), jump, 60, [wall(0, 3, 2)]).z).toBeLessThan(2);
  });

  it("never leaves the arena even when pushed into corners at full speed", () => {
    const { blocks, halfX, halfZ } = ARENAS.harbor;
    for (const yaw of [0.7, 2.4, -0.7, -2.4]) {
      const buttons = { y: 1, yaw, sprint: true, roll: true };
      const { x, z } = walk(createFighter(0, 1.6, 0, yaw), buttons, 200, [...blocks]);
      expect(Math.abs(x)).toBeLessThan(halfX);
      expect(Math.abs(z)).toBeLessThan(halfZ);
    }
  });

  it("rolls fast, then has to rest before the next roll", () => {
    const rolled = walk(createFighter(0, 0, 0, 0), { y: 1, roll: true }, 8);
    expect(rolled.z).toBeGreaterThan(walk(createFighter(0, 0, 0, 0), { y: 1 }, 8).z + 1);
    expect(rolled.rollRest).toBeGreaterThan(20);
    expect(walk(rolled, { roll: true }, 1).roll).toBe(0);
  });
});

describe("shootout guns", () => {
  it("fires automatic guns while held, single-shot guns once per press", () => {
    const count = (fighter: Fighter) => {
      let shots = 0;
      for (let i = 0; i < 60; i++) {
        const next = stepFighter(fighter, { ...IDLE, fire: true }, []);
        fighter = next.fighter;
        shots += Number(next.shot);
      }
      return shots;
    };
    expect(count(createFighter(0, 0, 0, 0))).toBe(60 / GUNS.rifle.interval);
    expect(count({ ...giveGun(createFighter(0, 0, 0, 0), "sniper"), cooldown: 0 })).toBe(1);
  });

  it("reloads by itself when empty and throws away a gun with nothing left", () => {
    const empty = { ...createFighter(0, 0, 0, 0), ammo: 0 };
    expect(ammoOf(walk(empty, {}, GUNS.rifle.reloadTicks + 1))).toBe(GUNS.rifle.magazine);
    const spent = {
      ...createFighter(0, 0, 0, 0),
      gun: "rocket" as const,
      extra: { gun: "rocket" as const, ammo: 0, reserve: 0 },
    };
    expect(walk(spent, {}, 1)).toMatchObject({ gun: "rifle", extra: null });
  });

  it("hits the body, hurts more on the head and is stopped by walls", () => {
    const shooter = { ...createFighter(-20, 0, -13, 0), isAiming: true };
    const { barrels } = duel();
    const shot = (target: Point, height: number) => {
      const eye = { x: shooter.x - 0.42, y: 1.68, z: shooter.z };
      const aim = aimAt(eye, { ...target, y: target.y + height });
      const spot = [target.x, target.y, target.z, false] as const;
      return traceShot({ ...shooter, ...aim }, [spot], "harbor", barrels, steady).impacts[0]!;
    };
    const near = { x: -20, y: 0, z: -6 };
    expect(shot(near, 1)).toMatchObject({ on: "body", seat: 0, isHead: false, damage: 17 });
    expect(shot(near, 1.7)).toMatchObject({ on: "body", isHead: true });
    // Sau thùng hàng ở (-17.8, -4.6).
    expect(shot({ x: -14, y: 0, z: 0 }, BODY_HEIGHT / 2).on).toBe("wall");
  });
});

describe("shootout rules", () => {
  it("counts down before anyone can act", () => {
    const state = createShootoutState(2, "harbor", "solo", 3, seeded(1));
    expect(state.tick).toBe(-INTRO_TICKS);
    expect(shootout.realtime!.idleSeats(state)).toEqual([]);
    const move = { ...IDLE, seq: 1, at: 0 };
    expect(shootout.applyMove(state, 0, move, steady)).toBe(state);
  });

  it("takes health, scores the kill, heals the killer and brings the loser back", () => {
    let state = edit(edit(duel(), 1, { health: 10 }), 0, { health: 50 });
    state = order(state, 0, { fire: true, ...lookAt(state, 0, 1) });
    expect(eventsOf(state, "kill")[0]).toMatchObject({ seat: 1, by: 0, points: 1, feat: "first" });
    expect(state.soldiers[0]).toMatchObject({ kills: 1, score: 1, health: 75.8 });
    expect(state.soldiers[1]).toMatchObject({ deaths: 1, health: 0, nemesis: 0 });
    for (let i = 0; i < RESPAWN_TICKS; i++) state = tickShootout(state, steady);
    expect(state.soldiers[1]).toMatchObject({ backAt: null, health: HEALTH });
  });

  it("judges hits by what the shooter saw, not where the target is now", () => {
    let state = duel();
    const seen = state.tick;
    const aim = lookAt(state, 0, 1);
    const { body } = state.soldiers[1]!;
    state = edit(state, 1, { body: { ...body, x: body.x + 2 } });
    state = tickShootout(state, steady);
    expect(eventsOf(order(state, 0, { fire: true, ...aim }, seen), "hurt")).toHaveLength(1);
    expect(eventsOf(order(state, 0, { fire: true, ...aim }), "hurt")).toHaveLength(0);
  });

  it("protects fresh spawns until they shoot", () => {
    let state = duel();
    state = edit(state, 1, { shieldUntil: state.tick + 40 });
    const aim = lookAt(state, 0, 1);
    expect(eventsOf(order(state, 0, { fire: true, ...aim }), "hurt")).toHaveLength(0);
    state = tickShootout(order(state, 1, { fire: true, yaw: 1.5 }), steady);
    expect(eventsOf(order(state, 0, { fire: true, ...aim }), "hurt")).toHaveLength(1);
  });

  it("does not hurt teammates in team mode", () => {
    let state = duel("team", 4);
    const { body } = state.soldiers[1]!;
    state = tickShootout(
      edit(edit(state, 2, { body }), 1, { body: state.soldiers[2]!.body }),
      steady,
    );
    const next = order(state, 0, { fire: true, ...lookAt(state, 0, 2) });
    expect(eventsOf(next, "shot")).toHaveLength(1);
    expect(eventsOf(next, "hurt")).toHaveLength(0);
  });

  it("blows up barrels, which hurt whoever stands close and respawn later", () => {
    let state = duel();
    const index = ARENAS.harbor.barrels.findIndex(({ x, z }) => x < -14 && z < -14);
    const { x, z } = ARENAS.harbor.barrels[index]!;
    state = edit(state, 1, { body: createFighter(x + 1.5, 0, z, 0) });
    state = { ...state, barrels: state.barrels.with(index, { health: 1, backAt: 0 }) };
    state = edit(state, 0, { body: createFighter(-20, 0, -15, 0) });
    const aim = { yaw: Math.PI / 2, pitch: -0.18 };
    const next = order(state, 0, { fire: true, ...aim });
    expect(solidsOf("harbor", next.barrels)).toHaveLength(
      solidsOf("harbor", state.barrels).length - 1,
    );
    expect(next.barrels[index]!.backAt).toBeGreaterThan(next.tick);
    expect(eventsOf(next, "blast")[0]).toMatchObject({ kind: "barrel" });
    expect(eventsOf(next, "hurt")[0]).toMatchObject({ seat: 1, by: 0 });
  });

  it("throws grenades that bounce and explode after the fuse", () => {
    let state = order(duel(), 0, { grenade: true, yaw: 0, pitch: 0.2 });
    expect(state.shells).toHaveLength(1);
    expect(state.soldiers[0]!.body.grenades).toBe(1);
    let blasts = 0;
    for (let i = 0; i < 45; i++) {
      state = tickShootout(state, steady);
      blasts = Math.max(blasts, eventsOf(state, "blast").length);
    }
    expect(blasts).toBe(1);
    expect(state.shells).toHaveLength(0);
  });

  it("picks up guns by walking over them but keeps the one already held", () => {
    const { pickups } = ARENAS.harbor;
    const at = pickups.findIndex(({ kind }) => kind === "shotgun");
    const { x, z } = pickups[at]!;
    let state = edit(duel(), 0, { body: createFighter(x, 0, z, 0) });
    state = tickShootout(state, steady);
    expect(state.soldiers[0]!.body.gun).toBe("shotgun");
    expect(state.pickups[at]).toBeGreaterThan(state.tick);

    const armed = giveGun(createFighter(x, 0, z, 0), "sniper");
    let other = tickShootout(edit(duel(), 0, { body: armed }), steady);
    expect(other.soldiers[0]!.body.gun).toBe("sniper");
    other = order(other, 0, { take: true });
    expect(other.soldiers[0]!.body.gun).toBe("shotgun");
  });

  it("doubles points in the last half minute and for the wanted leader", () => {
    let state = edit(duel(), 1, { health: 5, kills: 4, score: 4 });
    state = { ...state, wanted: 1, tick: state.length - DOUBLE_TICKS + 10 };
    state = { ...state, history: [] };
    state = order(state, 0, { fire: true, ...lookAt(state, 0, 1) });
    expect(eventsOf(state, "kill")[0]).toMatchObject({ points: 4, feat: "bounty" });
  });

  it("ranks by score, then by fewer deaths, and shares the team result", () => {
    const end = (mode: Mode, count: number, rows: [number, number][]) => {
      let state = duel(mode, count);
      rows.forEach(([score, deaths], seat) => (state = edit(state, seat, { score, deaths })));
      return tickShootout({ ...state, tick: state.length - 1 }, steady).places;
    };
    expect(
      end("solo", 4, [
        [5, 2],
        [5, 1],
        [9, 9],
        [5, 2],
      ]),
    ).toEqual([3, 2, 1, 3]);
    const teams: [number, number][] = [
      [1, 0],
      [4, 0],
      [2, 0],
      [0, 0],
    ];
    expect(end("team", 4, teams)).toEqual([3, 1, 3, 1]);
  });

  it("packs frames small and reads them back unchanged", () => {
    const state = order(duel(), 0, { fire: true, yaw: 0.3 });
    const frame = JSON.parse(JSON.stringify(shootout.viewFor(state, null))) as ShootoutFrame;
    const view = readShootout(frame);
    expect(view.soldiers).toEqual(state.soldiers);
    expect(view.acks).toEqual(state.seats.map(({ ack }) => ack));
    expect(view).not.toHaveProperty("history");
  });
});

describe("shootout maps", () => {
  it.each(MAP_IDS)("keeps every spawn and pickup on %s reachable and clear", (map) => {
    const { spawns, pickups, blocks, barrels } = ARENAS[map];
    const from = { ...spawns[0]!, y: 0 };
    for (const spot of [...spawns, ...pickups])
      expect(walkDistance(map, from, spot)).not.toBeNull();
    for (const { x, z } of spawns) expect(floorAt(blocks, x, z, RADIUS, 99)).toBe(0);
    for (const { x, z } of barrels)
      expect(blocks.some((block) => isOver(block, x, z, 0.3))).toBe(false);
  });
});

describe("shootout bots", () => {
  const { realtime, moveSchema } = shootout;
  const play = (levels: BotLevel[], map: (typeof MAP_IDS)[number], seed: number) => {
    const rng = seeded(seed);
    let state = shootout.createState({
      playerCount: levels.length,
      options: { map, mode: "solo", minutes: 3 },
      startSeat: 0,
      rng,
    });
    while (!shootout.result(state)) {
      for (const seat of realtime!.idleSeats(state)) {
        const move = shootout.chooseMove({ state, seat, level: levels[seat]!, rng });
        state = shootout.applyMove(state, seat, moveSchema.parse(move), rng);
      }
      state = realtime!.tick(state, rng);
    }
    return state;
  };

  it.each(MAP_IDS)("fights a whole lively match on %s and better bots win", (map) => {
    const { soldiers, places } = play(["easy", "hard", "medium", "easy", "hard", "medium"], map, 5);
    const sum = (...seats: number[]) =>
      seats.reduce((total, seat) => total + soldiers[seat]!.kills, 0);
    expect(sum(0, 1, 2, 3, 4, 5)).toBeGreaterThan(30);
    expect(sum(1, 4)).toBeGreaterThan(sum(2, 5));
    expect(sum(2, 5)).toBeGreaterThan(sum(0, 3));
    expect(places).toHaveLength(6);
  });
});
