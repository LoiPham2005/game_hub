import type { BotLevel, Rng } from "../types";
import type { RacingMove, RacingView } from "./logic";
import {
  DRIFT_LEVELS,
  TOP_SPEED,
  driftLevel,
  speedOf,
  wrapAngle,
  type Car,
  type RaceInput,
} from "./physics";
import { HALF_ROAD, curveAhead, gapAlong, pointAt, type Track, trackOf } from "./tracks";

type Skill = {
  /** Phần tốc độ tối đa mà máy chịu chạy. */
  pace: number;
  /** Cắt cua sâu tới đâu, 0 là chạy giữa đường. */
  line: number;
  /** Biết drift, và giữ tới cấp mấy mới thả. */
  driftLevel: number;
  /** Mỗi nhịp, khả năng nhìn ra lúc nên dùng đồ. */
  alert: number;
  /** Lái lắc lư bao nhiêu mét. */
  wobble: number;
  dodges: boolean;
};
const SKILLS: Record<BotLevel, Skill> = {
  easy: { pace: 0.84, line: 0.3, driftLevel: 0, alert: 0.02, wobble: 1.6, dodges: false },
  medium: { pace: 0.93, line: 0.7, driftLevel: 1, alert: 0.06, wobble: 0.8, dodges: true },
  hard: { pace: 1, line: 1, driftLevel: 2, alert: 0.2, wobble: 0.2, dodges: true },
};
/** Bám nhau: tụt lại thì nhanh lên chút, dẫn xa thì thả bớt, để cuộc đua không rã sớm. */
const RUBBER = { perMeter: 0.0009, limit: 0.05 } as const;
/** Cua gắt hơn mức này thì đáng drift. */
const DRIFT_CURVE = 0.024;

/** Xe đã về đích chạy nốt một đoạn, không cần tranh giành gì. */
export function autopilot(car: Car, track: Track): RaceInput {
  return steerTo(car, track, 0, 0.6, SKILLS.medium);
}

export function chooseRacingMove(
  view: RacingView,
  seat: number,
  level: BotLevel,
  rng: Rng,
): RacingMove {
  const car = view.cars[seat]!;
  const track = trackOf(view.track);
  const skill = SKILLS[level];
  const average = view.cars.reduce((sum, { progress }) => sum + progress, 0) / view.cars.length;
  const rubber = Math.max(
    -RUBBER.limit,
    Math.min(RUBBER.limit, (average - car.progress) * RUBBER.perMeter),
  );
  const lane = chooseLane(view, seat, track, skill);
  const input = steerTo(car, track, lane, skill.pace + rubber, skill);
  const use = car.item !== null && rng() < skill.alert && isGoodMoment(view, seat, track);
  return { ...input, use, seq: car.ack };
}

/** Chọn lệch ngang để nhắm tới: ôm cua, nhặt đồ, né chuối, lách xe chậm. */
function chooseLane(view: RacingView, seat: number, track: Track, skill: Skill): number {
  const car = view.cars[seat]!;
  const bend = curveAhead(track, car.s + 12, 28);
  let lane = Math.max(-1, Math.min(1, bend / 0.03)) * (HALF_ROAD - 2.2) * skill.line;
  // Mỗi xe một thói quen riêng, để không dính chùm thành một hàng.
  lane += ((seat % 3) - 1) * 1.6 + Math.sin(view.tick / 37 + seat * 2.1) * skill.wobble;

  const wants = (spot: { s: number; lateral: number }, reach: number) => {
    const gap = gapAlong(track, car.s, spot.s);
    return gap > 2 && gap < reach && Math.abs(spot.lateral - car.lateral) < 4.5;
  };
  const boxes = track.boxes.map((_, index) => ({
    s: track.boxSpots[Math.floor(index / track.boxLanes.length)]!,
    lateral: track.boxLanes[index % track.boxLanes.length]!,
    isReady: view.tick >= view.boxes[index]!,
  }));
  const prizes = [
    ...track.pads,
    ...(car.item === null ? boxes.filter(({ isReady }) => isReady) : []),
  ].filter((spot) => wants(spot, 34));
  const prize = prizes.sort(
    (a, b) => Math.abs(a.lateral - car.lateral) - Math.abs(b.lateral - car.lateral),
  )[0];
  if (prize && skill.line > 0.5) lane = prize.lateral;

  if (skill.dodges) {
    for (const other of view.cars) {
      if (other === car) continue;
      const gap = gapAlong(track, car.s, other.s);
      if (gap < 1 || gap > 9 || speedOf(other) > speedOf(car) - 1) continue;
      if (Math.abs(other.lateral - lane) < 2.6) {
        lane = other.lateral + (other.lateral > 0 ? -3 : 3);
      }
    }
    for (const banana of view.bananas) {
      const ahead = pointAt(track, car.s + 14, lane);
      const near = Math.hypot(banana.x - car.x, banana.z - car.z);
      if (near > 26) continue;
      // Khoảng cách từ vỏ chuối tới đường định đi.
      const [dx, dz] = [ahead.x - car.x, ahead.z - car.z];
      const size = Math.hypot(dx, dz) || 1;
      const [bx, bz] = [banana.x - car.x, banana.z - car.z];
      const along = (bx * dx + bz * dz) / size;
      const aside = (-bx * dz + bz * dx) / size;
      if (along > 1 && Math.abs(aside) < 2.4) lane += aside > 0 ? -3.2 : 3.2;
    }
  }
  return Math.max(-HALF_ROAD + 1, Math.min(HALF_ROAD - 1, lane));
}

function steerTo(car: Car, track: Track, lane: number, pace: number, skill: Skill): RaceInput {
  const speed = speedOf(car);
  const target = pointAt(track, car.s + 7 + speed * 0.42, lane);
  const wanted = Math.atan2(target.x - car.x, target.z - car.z);
  const turn = -wrapAngle(wanted - car.heading);
  const bend = curveAhead(track, car.s + 4, 22);
  const sharp = Math.abs(bend);

  const isDrifting = car.drift !== 0;
  let holds = false;
  if (skill.driftLevel > 0) {
    if (!isDrifting) holds = sharp > DRIFT_CURVE && speed > 20 && turn * bend > 0;
    else {
      const enough = car.charge >= DRIFT_LEVELS[skill.driftLevel - 1]!;
      const isTurning = bend * car.drift > 0.01;
      holds = isTurning && turn * car.drift > -0.25 && !(enough && sharp < DRIFT_CURVE);
      if (driftLevel(car) >= 3) holds = false;
    }
  }
  const steer = isDrifting
    ? Math.max(-1, Math.min(1, turn * 3.4 - car.drift * 0.55))
    : Math.max(-1, Math.min(1, holds ? Math.sign(bend) * Math.max(0.5, turn * 3) : turn * 3));

  // Cua gắt mà không drift thì phải nhấc ga, không là văng ra lề.
  const limit = isDrifting || holds ? Infinity : Math.min(60, 0.98 / Math.max(0.001, sharp));
  const top = Math.min(TOP_SPEED * pace, limit);
  const gas = speed > top + 6 && car.boost === 0 ? -1 : speed > top ? 0 : 1;
  return { steer, gas, drift: holds, use: false };
}

function isGoodMoment(view: RacingView, seat: number, track: Track): boolean {
  const car = view.cars[seat]!;
  const gaps = view.cars
    .filter((other, index) => index !== seat && other.finishedAt === null)
    .map((other) => other.progress - car.progress);
  const nearestAhead = Math.min(Infinity, ...gaps.filter((gap) => gap > 0));
  const nearestBehind = Math.min(Infinity, ...gaps.filter((gap) => gap <= 0).map((gap) => -gap));
  switch (car.item) {
    case "turbo":
      return Math.abs(curveAhead(track, car.s, 45)) < 0.012 && car.boost === 0;
    case "banana":
      return nearestBehind > 3 && nearestBehind < 22;
    case "rocket":
      return nearestAhead < 90;
    case "shield":
      return (
        nearestBehind < 25 ||
        view.rockets.some(({ target, owner }) => target === seat && owner !== seat)
      );
    case "storm":
      return nearestAhead < 160;
    default:
      return false;
  }
}
