import { describe, expect, it } from "vitest";
import { Ghost, Predictor } from "@/components/games/boards/racing/predictor";
import { chooseRacingMove } from "./racing/driver";
import { racing, viewRacing } from "./racing/game";
import {
  createRacingState,
  enqueue,
  hurryRacing,
  orderOf,
  rollItem,
  tickRacing,
  type RacingMove,
  type RacingState,
} from "./racing/logic";
import {
  BOOST_SPEED,
  COASTING,
  TOP_SPEED,
  driftLevel,
  settle,
  speedOf,
  stepCar,
  type Car,
  type RaceInput,
} from "./racing/physics";
import {
  HALF_ROAD,
  LAPS,
  SHOULDER,
  TRACK_IDS,
  WALL,
  locate,
  pointAt,
  trackOf,
  type TrackId,
} from "./racing/tracks";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const GAS: RaceInput = { ...COASTING, gas: 1 };
const steady = () => 0.5;
type Racing = RacingState["cars"][number];

/** Đã qua đếm ngược, đường không có hộp quà. */
function race(playerCount = 2, track: TrackId = "bay"): RacingState {
  const state = createRacingState(playerCount, track, 0);
  return { ...state, tick: 0, boxes: state.boxes.map(() => Infinity) };
}
function withCar(state: RacingState, seat: number, patch: Partial<Racing>): RacingState {
  return { ...state, cars: state.cars.map((car, i) => (i === seat ? { ...car, ...patch } : car)) };
}
/** Đặt xe lên đường ở mét thứ `s`, mũi hướng theo đường, chạy `speed` m/s. */
function put(
  state: RacingState,
  seat: number,
  s: number,
  { lateral = 0, speed = 0, ...patch }: Partial<Racing> & { speed?: number } = {},
): RacingState {
  const track = trackOf(state.track);
  const at = (((s % track.length) + track.length) % track.length) / track.step;
  const index = Math.round(at) % track.count;
  const [tx, tz] = [track.tx[index]!, track.tz[index]!];
  const car = {
    ...state.cars[seat]!,
    ...pointAt(track, s, lateral),
    s: at * track.step,
    heading: Math.atan2(tx, tz),
    vx: tx * speed,
    vz: tz * speed,
  };
  settle(car, track);
  return withCar(state, seat, { ...car, progress: s, ...patch });
}
function run(state: RacingState, ticks: number, inputs: Record<number, RaceInput> = {}) {
  for (let i = 0; i < ticks; i++) {
    for (const [seat, input] of Object.entries(inputs)) {
      const { ack, queue } = state.cars[Number(seat)]!;
      state = enqueue(state, Number(seat), { ...input, seq: (queue.at(-1)?.seq ?? ack) + 1 });
    }
    state = tickRacing(state, steady);
  }
  return state;
}

describe.each(TRACK_IDS)("track %s", (id) => {
  const track = trackOf(id);

  it("is an even closed loop that never comes near itself", () => {
    const reach = HALF_ROAD + SHOULDER;
    for (let i = 0; i < track.count; i++) {
      const next = (i + 1) % track.count;
      const gap = Math.hypot(track.x[next]! - track.x[i]!, track.z[next]! - track.z[i]!);
      expect(Math.abs(gap - track.step)).toBeLessThan(track.step * 0.12);
      for (let j = i + 1; j < track.count; j += 3) {
        const along = Math.min(j - i, track.count - (j - i)) * track.step;
        if (along < 60) continue;
        const apart = Math.hypot(track.x[j]! - track.x[i]!, track.z[j]! - track.z[i]!);
        if (apart < reach * 2) expect.fail(`overlap at ${i} and ${j}`);
      }
    }
  });

  it("finds its own points again", () => {
    for (let s = 3; s < track.length; s += 37) {
      const { x, z } = pointAt(track, s, 4);
      const found = locate(track, { x, z }, s + 5);
      expect(found.lateral).toBeCloseTo(4, 0);
      expect(Math.abs(found.s - s)).toBeLessThan(1.5);
    }
  });
});

describe("driving", () => {
  const track = trackOf("bay");
  const start = put(race(), 0, 5).cars[0]!;
  const drive = (car: Car, input: RaceInput, ticks: number) => {
    let next = car;
    for (let i = 0; i < ticks; i++) next = stepCar(next, input, track);
    return next;
  };

  it("reaches top speed, brakes, then backs up slowly", () => {
    const rolling = drive(start, GAS, 70);
    expect(speedOf(rolling)).toBeGreaterThan(TOP_SPEED * 0.85);
    expect(speedOf(rolling)).toBeLessThanOrEqual(BOOST_SPEED);
    const backing = drive(start, { ...COASTING, gas: -1 }, 40);
    expect(
      backing.vx * Math.sin(backing.heading) + backing.vz * Math.cos(backing.heading),
    ).toBeLessThan(-3);
  });

  it("turns right when steering right", () => {
    const moving = put(race(), 0, 5, { speed: 15 }).cars[0]!;
    expect(drive(moving, { ...GAS, steer: 1 }, 8).lateral).toBeGreaterThan(0.5);
    expect(drive(moving, { ...GAS, steer: -1 }, 8).lateral).toBeLessThan(-0.5);
  });

  it("pays out a boost for a long drift, and nothing for a short one", () => {
    const moving = put(race(), 0, 5, { speed: 28 }).cars[0]!;
    const slide = { ...GAS, steer: 1, drift: true };
    const short = drive(moving, slide, 6);
    expect(short.drift).toBe(1);
    expect(driftLevel(short)).toBe(0);
    expect(drive(short, GAS, 1).boost).toBe(0);
    const charged = { ...short, charge: 31 };
    expect(driftLevel(charged)).toBe(2);
    const released = drive(charged, GAS, 1);
    expect(released.boost).toBeGreaterThan(15);
    expect(released.drift).toBe(0);
  });

  it("never leaves the road past the barrier, whatever the input", () => {
    const rng = seededRng(4);
    for (const id of TRACK_IDS) {
      const road = trackOf(id);
      let car = put(race(2, id), 0, 5).cars[0] as Car;
      let input = GAS;
      for (let i = 0; i < 2_000; i++) {
        if (i % 12 === 0) {
          input = {
            steer: rng() * 2 - 1,
            gas: rng() < 0.9 ? 1 : -1,
            drift: rng() < 0.4,
            use: false,
          };
        }
        car = stepCar(car, input, road);
        expect(Math.abs(car.lateral)).toBeLessThanOrEqual(WALL + 0.05);
        expect(Number.isFinite(car.x + car.z + car.heading)).toBe(true);
      }
    }
  });
});

describe("race rules", () => {
  const { length } = trackOf("bay");

  it("ignores the pedals until the light turns green", () => {
    const state = createRacingState(2, "bay", 0);
    expect(enqueue(state, 0, { ...GAS, seq: 1 })).toBe(state);
  });

  it("runs late commands without letting anyone drive faster than the clock", () => {
    const base = put(race(), 0, 20);
    const honest = run(base, 60, { 0: GAS });
    let flooded = base;
    let seq = 0;
    for (let i = 0; i < 60; i++) {
      for (let n = 0; n < 5; n++) flooded = enqueue(flooded, 0, { ...GAS, seq: ++seq });
      flooded = tickRacing(flooded, steady);
    }
    const gain = flooded.cars[0]!.progress - honest.cars[0]!.progress;
    expect(gain).toBeLessThan(BOOST_SPEED * 0.5);
  });

  it("counts laps only over the full distance", () => {
    const near = put(race(), 0, length - 3, { speed: 30 });
    const crossed = run(near, 6, { 0: GAS });
    expect(crossed.cars[0]!.laps).toBe(1);
    expect(crossed.cars[0]!.finishedAt).toBeNull();
    // Lùi qua vạch rồi tiến lại thì không được thêm vòng.
    const cheat = run(put(race(), 0, 2, { speed: -8 }), 10, { 0: { ...COASTING, gas: -1 } });
    expect(cheat.cars[0]!.progress).toBeLessThan(0);
    expect(run(cheat, 40, { 0: GAS }).cars[0]!.laps).toBe(0);
  });

  it("gives the rest 25 seconds, then ranks them by distance", () => {
    let state = put(race(3), 0, LAPS * length - 2, { speed: 30, laps: 2 });
    state = put(state, 1, 400);
    state = put(state, 2, 700);
    state = run(state, 4, { 0: GAS });
    expect(state.cars[0]!.finishedAt).not.toBeNull();
    expect(racing.isOut!(state, 0)).toBe(true);
    expect(state.deadline! - state.tick).toBeGreaterThan(480);
    expect(racing.result(state)).toBeNull();
    state = run(state, 500);
    expect(racing.result(state)).toEqual({ places: [1, 3, 2] });
    // Xe chạy tiếp cho đẹp mắt cũng không đổi hạng.
    expect(run(state, 80).places).toEqual([1, 3, 2]);
  });

  it("wraps up quickly once no human is left", () => {
    const state = tickRacing(hurryRacing(put(race(), 1, 300)), steady);
    expect(run(state, 55).places).not.toBeNull();
  });
});

describe("items", () => {
  const use = { ...GAS, use: true };

  it("gives one item per box and brings the box back later", () => {
    const track = trackOf("bay");
    const s = track.boxSpots[0]!;
    const open = { ...race(), boxes: track.boxes.map(() => 0) };
    const taken = run(put(open, 0, s - 2, { lateral: track.boxLanes[0]!, speed: 25 }), 5, {
      0: GAS,
    });
    expect(taken.cars[0]!.item).not.toBeNull();
    const waiting = taken.boxes.filter((readyAt) => readyAt > taken.tick);
    expect(waiting).toHaveLength(1);
    expect(waiting[0]! - taken.tick).toBeLessThan(200);
  });

  it("spins whoever drives over a banana, unless a shield blocks it", () => {
    const dropped = run(put(put(race(), 0, 200, { item: "banana" }), 1, 150), 1, { 0: use });
    expect(dropped.cars[0]!.item).toBeNull();
    expect(dropped.bananas).toHaveLength(1);
    const chase = put(dropped, 1, 188, { speed: 25 });
    const slipped = run(put(chase, 0, 260), 8, { 1: GAS });
    expect(slipped.cars[1]!.hit).toMatchObject({ kind: "banana", by: 0, blocked: false });
    expect(slipped.cars[1]!.spin).toBeGreaterThan(0);
    expect(slipped.bananas).toHaveLength(0);
    const guarded = run(withCar(put(chase, 0, 260), 1, { shield: 90 }), 8, { 1: GAS });
    expect(guarded.cars[1]!.hit).toMatchObject({ blocked: true });
    expect(guarded.cars[1]!).toMatchObject({ spin: 0, shield: 0 });
  });

  it("sends the rocket after the car ahead and never at its owner", () => {
    const fired = run(put(put(race(3), 0, 100, { item: "rocket" }), 1, 160, { lateral: 4 }), 1, {
      0: use,
    });
    expect(fired.rockets[0]).toMatchObject({ owner: 0, target: 1 });
    const struck = run(fired, 40);
    expect(struck.cars[1]!.hit).toMatchObject({ kind: "rocket", by: 0 });
    expect(struck.cars[0]!.hit).toBeNull();
    expect(struck.rockets).toHaveLength(0);
  });

  it("strikes only the karts in front with a storm", () => {
    let state = put(put(put(race(3), 0, 200, { item: "storm" }), 1, 300), 2, 100);
    state = run(state, 1, { 0: use });
    expect(state.cars.map(({ slow }) => slow > 0)).toEqual([false, true, false]);
  });

  it("never hands the leader a storm, and favours the last kart", () => {
    const rng = seededRng(9);
    const draw = (place: number) =>
      Array.from({ length: 600 }, () => rollItem(place, 6, rng)).filter((k) => k === "storm")
        .length;
    expect(draw(1)).toBe(0);
    expect(draw(6)).toBeGreaterThan(30);
  });
});

describe("bots", () => {
  it.each(TRACK_IDS)("finish %s in a reasonable time, harder ones ahead", (id) => {
    const rng = seededRng(12);
    const levels: BotLevel[] = ["easy", "easy", "medium", "medium", "hard", "hard"];
    const total = [0, 0, 0];
    for (let round = 0; round < 3; round++) {
      let state = createRacingState(6, id, round);
      while (!state.places && state.tick < 4_000) {
        const view = viewRacing(state);
        for (const [seat, level] of levels.entries()) {
          const move = chooseRacingMove(view, seat, level, rng);
          if (move) state = enqueue(state, seat, move);
        }
        state = tickRacing(state, rng);
      }
      const won = Math.min(...state.cars.map(({ finishedAt }) => finishedAt ?? Infinity)) / 20;
      expect(won).toBeGreaterThan(75);
      expect(won).toBeLessThan(120);
      state.places!.forEach((place, seat) => (total[Math.floor(seat / 2)]! += place));
    }
    expect(total[2]!).toBeLessThan(total[0]!);
  });
});

describe("smooth drawing over a slow network", () => {
  /** Lái 6 giây với độ trễ `lag` nhịp mỗi chiều; trả quãng nhảy của xe trên từng khung vẽ. */
  function watch(lag: number) {
    const rng = seededRng(3);
    let state = put(put(race(), 0, 60, { speed: 20 }), 1, 90, { lateral: 4, speed: 20 });
    const me = new Predictor(0);
    const other = new Ghost();
    const up: RacingMove[][] = Array.from({ length: lag }, () => []);
    const down: RacingState[] = [];
    let view = viewRacing(state);
    me.receive(view);
    other.receive(view.cars[1]!, view.tick, view.tick);
    const jumps = { me: 0, other: 0 };
    let last: { x: number; z: number }[] | null = null;
    for (let tick = 0; tick < 120; tick++) {
      const steer = Math.sin(tick / 9);
      up.push([me.step({ ...GAS, steer, drift: tick % 40 > 25 }, view)]);
      for (const move of up.shift()!) state = enqueue(state, 0, move);
      const bot = chooseRacingMove(viewRacing(state), 1, "hard", rng);
      if (bot) state = enqueue(state, 1, bot);
      state = tickRacing(state, rng);
      down.push(state);
      if (down.length > lag) {
        view = viewRacing(down.shift()!);
        me.receive(view);
        other.receive(view.cars[1]!, view.tick, state.tick + lag);
      }
      for (let frame = 0; frame < 3; frame++) {
        const alpha = (frame + 1) / 3;
        const now = [me.place(alpha, 17), other.place(state.tick + lag + alpha, 17)];
        if (last && tick > 12) {
          const [mine, theirs] = now.map(({ x, z }, i) =>
            Math.hypot(x - last![i]!.x, z - last![i]!.z),
          );
          jumps.me = Math.max(jumps.me, mine!);
          jumps.other = Math.max(jumps.other, theirs!);
        }
        last = now;
      }
    }
    return { jumps, me, state };
  }

  it("keeps only the commands the server has not run yet", () => {
    const { me, state } = watch(2);
    const pending = me.lag;
    expect(pending).toBeGreaterThan(0);
    expect(pending).toBeLessThanOrEqual(5);
    expect(state.cars[0]!.ack).toBeGreaterThan(100);
  });

  it.each([0, 2, 4])("never makes a kart jump with %i ticks of delay each way", (lag) => {
    const { jumps } = watch(lag);
    // Mỗi khung vẽ xe đi tối đa BOOST_SPEED / 60 mét; chừa chỗ cho phần sửa lệch.
    expect(jumps.me).toBeLessThan((BOOST_SPEED / 60) * 1.35);
    expect(jumps.other).toBeLessThan((BOOST_SPEED / 60) * 2);
  });

  it("orders karts by finish time first, then distance", () => {
    const cars = [
      { finishedAt: null, progress: 90 },
      { finishedAt: 50, progress: 10 },
      { finishedAt: null, progress: 95 },
    ];
    expect(orderOf(cars)).toEqual([1, 2, 0]);
  });
});
