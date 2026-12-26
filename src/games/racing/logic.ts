import { randomInt } from "../rng";
import type { Rng } from "../types";
import { autopilot } from "./driver";
import {
  COASTING,
  settle,
  speedOf,
  stepCar,
  type Car,
  type ItemKind,
  type RaceInput,
} from "./physics";
import { HALF_ROAD, LAPS, gapAlong, gridSpot, pointAt, trackOf, type TrackId } from "./tracks";

/** Đếm ngược trước khi chạy; `tick` âm là chưa được đi. Đủ lâu để máy yếu dựng xong cảnh. */
export const COUNTDOWN_TICKS = 100;
/** Người đầu tiên về đích xong, những người còn lại có thêm ngần này để về nốt. */
const FINISH_WINDOW = 500;
const HURRY_WINDOW = 50;
/** Ván kẹt vì lý do gì đó thì vẫn phải kết thúc. */
const RACE_LIMIT = 20 * 60 * 6;

const CAR_RADIUS = 1.35;
const BOX_REACH = 2.1;
const BOX_RESPAWN = 70;
const BANANA_REACH = 1.9;
const BANANA_LIMIT = 14;
const BANANA_LIFE = 1_200;
const ROCKET_SPEED = 62;
const ROCKET_REACH = 2.6;
const ROCKET_LIFE = 110;
const SPIN_TICKS = 24;
const SAFE_TICKS = 40;
const STORM_TICKS = 44;
const SHIELD_TICKS = 140;
const DRAFT = { near: 3, far: 15, side: 1.8 } as const;

const QUEUE_MAX = 8;
/** Mạng dồn lệnh thì chạy bù, nhưng không nhanh hơn số nhịp đã qua. */
const CREDIT_MAX = 8;
const STEPS_PER_TICK = 4;
/** Mất lệnh quá ngần này nhịp thì xe tự trôi, không đứng khựng giữa đường. */
const PATIENCE = 6;

/** Lệnh cho một nhịp. `seq` để trình duyệt biết server đã chạy tới lệnh nào. */
export type RacingMove = RaceInput & { seq: number };

export type HitKind = "banana" | "rocket" | "storm";
export type Hit = { kind: HitKind; by: number; at: number; blocked: boolean };

export type Racer = Car & {
  ack: number;
  /** Nhịp về đích, có phần lẻ. */
  finishedAt: number | null;
  /** Số vòng đã chạy xong. */
  laps: number;
  /** Nhịp bắt đầu vòng đang chạy và vòng nhanh nhất, tính bằng nhịp. */
  lapSince: number;
  bestLap: number | null;
  hit: Hit | null;
};
type Queued = { queue: RacingMove[]; credit: number; missed: number };
export type Banana = { id: number; x: number; z: number; owner: number; at: number };
export type Rocket = {
  id: number;
  owner: number;
  target: number | null;
  s: number;
  lateral: number;
  x: number;
  z: number;
  at: number;
};

export type RacingState = {
  track: TrackId;
  tick: number;
  cars: (Racer & Queued)[];
  /** Nhịp mà từng hộp quà hiện lại. */
  boxes: number[];
  bananas: Banana[];
  rockets: Rocket[];
  /** Ván đóng lại ở nhịp này, `null` khi chưa ai về đích. */
  deadline: number | null;
  overAt: number | null;
  /** Hạng chốt lúc ván đóng; sau đó xe vẫn chạy cho đẹp mắt nhưng hạng không đổi. */
  places: number[] | null;
  nextId: number;
};
export type RacingView = Omit<RacingState, "cars" | "nextId"> & { cars: Racer[] };

export function createRacingState(
  playerCount: number,
  track: TrackId,
  startSeat: number,
): RacingState {
  const road = trackOf(track);
  return {
    track,
    tick: -COUNTDOWN_TICKS,
    cars: Array.from({ length: playerCount }, (_, seat) => {
      const { x, z, heading, progress } = gridSpot(road, (seat + startSeat) % playerCount);
      const car: RacingState["cars"][number] = {
        x,
        z,
        heading,
        vx: 0,
        vz: 0,
        steer: 0,
        drift: 0,
        charge: 0,
        boost: 0,
        spin: 0,
        slow: 0,
        shield: 0,
        safe: 0,
        draft: false,
        item: null,
        s: road.length + progress,
        lateral: 0,
        progress,
        scrape: 0,
        ack: 0,
        finishedAt: null,
        laps: 0,
        lapSince: 0,
        bestLap: null,
        hit: null,
        queue: [],
        credit: 0,
        missed: 0,
      };
      settle(car, road);
      return { ...car, progress };
    }),
    boxes: road.boxes.map(() => -COUNTDOWN_TICKS),
    bananas: [],
    rockets: [],
    deadline: null,
    overAt: null,
    places: null,
    nextId: 1,
  };
}

/** Ghi nhận lệnh của một người; tới nhịp sau mới chạy. */
export function enqueue(state: RacingState, seat: number, move: RacingMove): RacingState {
  if (state.tick < 0 || state.overAt !== null) return state;
  const cars = state.cars.map((car, index) =>
    index === seat && car.finishedAt === null
      ? { ...car, queue: [...car.queue, move].slice(-QUEUE_MAX) }
      : car,
  );
  return { ...state, cars };
}

/** Ghế theo thứ tự dẫn đầu: ai về đích trước đứng trước, chưa về thì so quãng đường. */
export function orderOf(cars: readonly Pick<Racer, "finishedAt" | "progress">[]): number[] {
  return cars
    .map((_, seat) => seat)
    .sort(
      (a, b) =>
        (cars[a]!.finishedAt ?? Infinity) - (cars[b]!.finishedAt ?? Infinity) ||
        cars[b]!.progress - cars[a]!.progress ||
        a - b,
    );
}

export function placesOf(cars: readonly Pick<Racer, "finishedAt" | "progress">[]): number[] {
  const order = orderOf(cars);
  return cars.map((_, seat) => order.indexOf(seat) + 1);
}

export function tickRacing(previous: RacingState, rng: Rng): RacingState {
  const now = previous.tick + 1;
  const state: RacingState = {
    ...previous,
    tick: now,
    cars: previous.cars.map((car) => ({ ...car })),
    boxes: [...previous.boxes],
    bananas: previous.bananas.filter(({ at }) => now - at < BANANA_LIFE),
    rockets: previous.rockets.map((rocket) => ({ ...rocket })),
  };
  if (now <= 0) return state;

  state.cars.forEach((_, seat) => drive(state, seat));
  collide(state);
  if (state.overAt !== null) return state;
  flyRockets(state);
  touchBananas(state);
  openBoxes(state, rng);
  findDrafts(state);
  finish(state, previous);
  return state;
}

/** Chạy các lệnh đang chờ của một xe. Xe đã về đích thì máy lái tiếp cho đẹp mắt. */
function drive(state: RacingState, seat: number): void {
  const car = state.cars[seat]!;
  const track = trackOf(state.track);
  if (car.finishedAt !== null || state.overAt !== null) {
    Object.assign(car, stepCar(car, autopilot(car, track), track), { queue: [] });
    return;
  }
  car.credit = Math.min(CREDIT_MAX, car.credit + 1);
  const steps = Math.min(car.queue.length, car.credit, STEPS_PER_TICK);
  const [due, queue] = [car.queue.slice(0, steps), car.queue.slice(steps)];
  car.queue = queue;
  car.credit -= steps;
  car.missed = steps > 0 ? 0 : car.missed + 1;
  for (const move of due) {
    if (move.use) launch(state, seat);
    Object.assign(car, stepCar(car, move, track));
    car.ack = move.seq;
  }
  if (car.missed > PATIENCE) Object.assign(car, stepCar(car, COASTING, track));
}

/** Dùng món đồ đang cầm. Tăng tốc thì `stepCar` tự lo, vì trình duyệt cũng phải tính trước được. */
function launch(state: RacingState, seat: number): void {
  const car = state.cars[seat]!;
  if (car.item === null || car.item === "turbo" || car.spin > 0) return;
  const track = trackOf(state.track);
  const { item } = car;
  car.item = null;
  if (item === "shield") car.shield = SHIELD_TICKS;
  if (item === "banana") {
    const spot = pointAt(track, car.s - 4, car.lateral);
    state.bananas = [
      ...state.bananas.slice(-(BANANA_LIMIT - 1)),
      { id: state.nextId++, ...spot, owner: seat, at: state.tick },
    ];
  }
  if (item === "rocket") {
    const order = orderOf(state.cars);
    const ahead = order[order.indexOf(seat) - 1];
    const target = ahead !== undefined && state.cars[ahead]!.finishedAt === null ? ahead : null;
    const s = car.s + 3;
    state.rockets.push({
      id: state.nextId++,
      owner: seat,
      target,
      s,
      lateral: car.lateral,
      ...pointAt(track, s, car.lateral),
      at: state.tick,
    });
  }
  if (item === "storm") {
    state.cars.forEach((other, index) => {
      if (index === seat || other.finishedAt !== null || other.progress < car.progress) return;
      if (strike(state, index, "storm", seat)) other.slow = STORM_TICKS;
    });
  }
}

/** Trúng đòn; trả `false` nếu khiên đỡ được hoặc vừa mới trúng xong. */
function strike(state: RacingState, seat: number, kind: HitKind, by: number): boolean {
  const car = state.cars[seat]!;
  if (car.finishedAt !== null || car.safe > 0) return false;
  const blocked = car.shield > 0;
  car.hit = { kind, by, at: state.tick, blocked };
  car.safe = SAFE_TICKS;
  if (blocked) {
    car.shield = 0;
    return false;
  }
  Object.assign(car, { boost: 0, drift: 0, charge: 0 });
  if (kind !== "storm") car.spin = SPIN_TICKS;
  return true;
}

function collide(state: RacingState): void {
  const { cars } = state;
  const track = trackOf(state.track);
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) {
      const [one, two] = [cars[a]!, cars[b]!];
      const [dx, dz] = [two.x - one.x, two.z - one.z];
      const distance = Math.hypot(dx, dz);
      if (distance >= CAR_RADIUS * 2 || distance < 1e-6) continue;
      const [nx, nz] = [dx / distance, dz / distance];
      const overlap = (CAR_RADIUS * 2 - distance) / 2;
      const closing = (one.vx - two.vx) * nx + (one.vz - two.vz) * nz;
      const push = Math.max(0, closing) * 0.65;
      // Xe đang tăng tốc nặng hơn: húc văng người khác mà mình ít mất đà.
      const weight = one.boost > 0 === two.boost > 0 ? 0.5 : one.boost > 0 ? 0.25 : 0.75;
      for (const [car, sign, share] of [
        [one, -1, weight],
        [two, 1, 1 - weight],
      ] as const) {
        car.x += nx * overlap * sign;
        car.z += nz * overlap * sign;
        car.vx += nx * push * sign * share * 2;
        car.vz += nz * push * sign * share * 2;
        if (closing > 2) car.scrape = Math.max(car.scrape, closing);
        settle(car, track);
      }
    }
  }
}

function flyRockets(state: RacingState): void {
  const track = trackOf(state.track);
  state.rockets = state.rockets.filter((rocket) => {
    if (state.tick - rocket.at > ROCKET_LIFE) return false;
    const target = rocket.target === null ? undefined : state.cars[rocket.target];
    // Đường cong thì phía trong ngắn hơn; bỏ qua được vì tên lửa nhanh gần gấp đôi xe.
    rocket.s = (rocket.s + ROCKET_SPEED * 0.05) % track.length;
    const wanted = target && gapAlong(track, rocket.s, target.s) < 40 ? target.lateral : 0;
    rocket.lateral += Math.max(-0.7, Math.min(0.7, wanted - rocket.lateral));
    Object.assign(rocket, pointAt(track, rocket.s, rocket.lateral));
    const struck = state.cars.findIndex(
      (car, seat) =>
        seat !== rocket.owner &&
        car.finishedAt === null &&
        Math.abs(gapAlong(track, rocket.s, car.s)) < ROCKET_REACH &&
        Math.abs(car.lateral - rocket.lateral) < ROCKET_REACH,
    );
    if (struck < 0) return true;
    strike(state, struck, "rocket", rocket.owner);
    return false;
  });
}

function touchBananas(state: RacingState): void {
  state.bananas = state.bananas.filter((banana) => {
    const struck = state.cars.findIndex(
      (car, seat) =>
        car.finishedAt === null &&
        // Vừa thả ra thì chưa trúng chính mình.
        (seat !== banana.owner || state.tick - banana.at > 20) &&
        Math.hypot(car.x - banana.x, car.z - banana.z) < BANANA_REACH,
    );
    if (struck < 0) return true;
    strike(state, struck, "banana", banana.owner);
    return false;
  });
}

function openBoxes(state: RacingState, rng: Rng): void {
  const track = trackOf(state.track);
  const places = placesOf(state.cars);
  track.boxes.forEach((box, index) => {
    if (state.tick < state.boxes[index]!) return;
    const seat = state.cars.findIndex(
      (car) => car.finishedAt === null && Math.hypot(car.x - box.x, car.z - box.z) < BOX_REACH,
    );
    if (seat < 0) return;
    state.boxes[index] = state.tick + BOX_RESPAWN;
    const car = state.cars[seat]!;
    car.item ??= rollItem(places[seat]!, state.cars.length, rng);
  });
}

/** Dẫn đầu thì hay được đồ thủ, tụt lại thì được đồ đuổi: cuộc đua giữ được căng tới cuối. */
export function rollItem(place: number, total: number, rng: Rng): ItemKind {
  const behind = total > 1 ? (place - 1) / (total - 1) : 0;
  const weights: [ItemKind, number][] = [
    ["banana", 40 - 25 * behind],
    ["shield", 30 - 15 * behind],
    ["turbo", 20 + 25 * behind],
    ["rocket", place === 1 ? 0 : 28],
    ["storm", place === 1 ? 0 : 4 + 18 * behind],
  ];
  let left = randomInt(rng, 1_000) / 1_000;
  left *= weights.reduce((sum, [, weight]) => sum + weight, 0);
  return weights.find(([, weight]) => (left -= weight) < 0)?.[0] ?? "turbo";
}

function findDrafts(state: RacingState): void {
  const track = trackOf(state.track);
  for (const car of state.cars) {
    car.draft =
      speedOf(car) > 22 &&
      Math.abs(car.lateral) < HALF_ROAD &&
      state.cars.some((other) => {
        const gap = gapAlong(track, car.s, other.s);
        return (
          gap > DRAFT.near &&
          gap < DRAFT.far &&
          Math.abs(other.lateral - car.lateral) < DRAFT.side &&
          speedOf(other) > 18
        );
      });
  }
}

function finish(state: RacingState, before: RacingState): void {
  const { length } = trackOf(state.track);
  state.cars.forEach((car, seat) => {
    // Lùi qua vạch rồi tiến lại thì không tính thêm vòng: `laps` chỉ tăng.
    if (car.finishedAt !== null || car.progress < (car.laps + 1) * length) return;
    car.laps++;
    const moved = Math.max(1e-6, car.progress - before.cars[seat]!.progress);
    const crossedAt = state.tick - Math.min(1, (car.progress - car.laps * length) / moved);
    car.bestLap = Math.min(car.bestLap ?? Infinity, crossedAt - car.lapSince);
    car.lapSince = crossedAt;
    if (car.laps < LAPS) return;
    Object.assign(car, { finishedAt: crossedAt, item: null, queue: [], spin: 0 });
    state.deadline ??= state.tick + FINISH_WINDOW;
  });
  const isDone = state.cars.every(({ finishedAt }) => finishedAt !== null);
  if (!isDone && state.tick < (state.deadline ?? RACE_LIMIT)) return;
  state.overAt = state.tick;
  state.places = placesOf(state.cars);
}

/** Mọi người thật đã về đích: chờ thêm chút cho đẹp rồi chốt hạng theo quãng đường. */
export function hurryRacing(state: RacingState): RacingState {
  const deadline = Math.min(state.deadline ?? Infinity, Math.max(state.tick, 0) + HURRY_WINDOW);
  return state.overAt === null ? { ...state, deadline } : state;
}
