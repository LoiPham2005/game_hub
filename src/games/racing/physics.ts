import { HALF_ROAD, WALL, gapAlong, locate, type Track } from "./tracks";

/**
 * Vật lý một chiếc xe, mỗi lần gọi là một nhịp. Trình duyệt chạy lại đúng hàm này để xe của mình
 * phản ứng ngay khi bấm, nên mọi thứ cần để tính nằm trong `Car`; thời gian đếm bằng số nhịp còn lại
 * của riêng xe đó chứ không theo đồng hồ của ván.
 */
export const TICK_MS = 50;
const DT = TICK_MS / 1000;
export const TOP_SPEED = 33;
export const BOOST_SPEED = 45;
const REVERSE_SPEED = 9;
const DRIFT_MIN_SPEED = 13;
/** Giữ drift đủ ngần này nhịp thì lên cấp, thả ra được tăng tốc tương ứng. */
export const DRIFT_LEVELS = [14, 30, 50] as const;
const DRIFT_BOOST = [12, 22, 34] as const;
export const TURBO_TICKS = 36;
const PAD_TICKS = 18;
const PAD_REACH = 2.8;

export const ITEM_KINDS = ["turbo", "banana", "rocket", "shield", "storm"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export type RaceInput = {
  /** -1 là hết lái sang trái, 1 là sang phải. */
  steer: number;
  /** 1 ga, 0 thả, -1 phanh rồi lùi. */
  gas: -1 | 0 | 1;
  drift: boolean;
  /** Dùng món đồ đang cầm. */
  use: boolean;
};
export const COASTING: RaceInput = { steer: 0, gas: 0, drift: false, use: false };

export type Car = {
  x: number;
  z: number;
  /** Hướng mũi xe: 0 là +z, tăng dần về phía trái của người lái. */
  heading: number;
  vx: number;
  vz: number;
  steer: number;
  /** -1 trái, 1 phải, 0 là không drift. */
  drift: -1 | 0 | 1;
  charge: number;
  boost: number;
  /** Đang xoay vì trúng đòn. */
  spin: number;
  /** Bị sét làm chậm. */
  slow: number;
  shield: number;
  /** Vừa trúng đòn xong, chưa trúng tiếp được. */
  safe: number;
  /** Đang núp gió sau xe khác. */
  draft: boolean;
  item: ItemKind | null;
  /** Chỗ trên đường (0 tới hết một vòng), lệch ngang, và tổng quãng đường từ vạch xuất phát. */
  s: number;
  lateral: number;
  progress: number;
  /** Lực đập vào rào ở nhịp vừa rồi, để phát tiếng và rung hình. */
  scrape: number;
};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const countdown = (ticks: number) => Math.max(0, ticks - 1);

export const speedOf = ({ vx, vz }: Pick<Car, "vx" | "vz">) => Math.hypot(vx, vz);
/** Cấp drift đang có: 0 là chưa đủ, tối đa 3. */
export const driftLevel = ({ charge }: Pick<Car, "charge">) =>
  DRIFT_LEVELS.filter((needed) => charge >= needed).length;

export function stepCar(previous: Car, input: RaceInput, track: Track): Car {
  const car: Car = {
    ...previous,
    boost: countdown(previous.boost),
    spin: countdown(previous.spin),
    slow: countdown(previous.slow),
    shield: countdown(previous.shield),
    safe: countdown(previous.safe),
    scrape: 0,
  };
  const isSpinning = car.spin > 0;
  const wanted = isSpinning ? 0 : clamp(input.steer, -1, 1);
  const gas = isSpinning ? 0 : input.gas;
  car.steer += clamp(wanted - car.steer, -0.3, 0.3);
  if (input.use && car.item === "turbo" && !isSpinning) {
    car.item = null;
    car.boost = Math.max(car.boost, TURBO_TICKS);
  }

  let forward = car.vx * Math.sin(car.heading) + car.vz * Math.cos(car.heading);
  drift(car, input.drift && !isSpinning, wanted, forward);

  // Càng nhanh lái càng nặng; drift thì xe quay gấp hơn về phía đã chọn.
  const grip = clamp(forward / 7, -1, 1);
  const rate =
    car.drift === 0
      ? car.steer * (2.1 - 1 * clamp(Math.abs(forward) / TOP_SPEED, 0, 1))
      : car.drift * (1.02 + 0.68 * car.steer * car.drift);
  car.heading -= rate * grip * DT;

  const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
  forward = car.vx * sin + car.vz * cos;
  let side = -car.vx * cos + car.vz * sin;
  side *= isSpinning ? 0.9 : car.drift === 0 ? 0.45 : 0.78;
  forward = isSpinning ? forward * 0.93 : accelerate(car, forward, gas);
  car.vx = sin * forward - cos * side;
  car.vz = cos * forward + sin * side;
  car.x += car.vx * DT;
  car.z += car.vz * DT;

  settle(car, track);
  const pad = track.pads.find(
    ({ s, lateral }) =>
      Math.abs(gapAlong(track, s, car.s)) < PAD_REACH &&
      Math.abs(lateral - car.lateral) < PAD_REACH,
  );
  if (pad) car.boost = Math.max(car.boost, PAD_TICKS);
  return car;
}

function drift(car: Car, isHeld: boolean, steer: number, forward: number): void {
  if (car.drift === 0) {
    if (isHeld && Math.abs(steer) > 0.3 && forward > DRIFT_MIN_SPEED) {
      car.drift = steer > 0 ? 1 : -1;
      car.charge = 0;
    }
    return;
  }
  if (isHeld && forward > DRIFT_MIN_SPEED * 0.7) {
    // Ôm cua càng gắt tích càng nhanh.
    car.charge += 0.85 + 0.45 * Math.max(0, car.steer * car.drift);
    return;
  }
  const level = driftLevel(car);
  if (level > 0 && car.spin === 0) car.boost = Math.max(car.boost, DRIFT_BOOST[level - 1]!);
  car.drift = 0;
  car.charge = 0;
}

function accelerate(car: Car, forward: number, gas: RaceInput["gas"]): number {
  const isBoosted = car.boost > 0;
  const isOffRoad = Math.abs(car.lateral) > HALF_ROAD;
  let top = isBoosted ? BOOST_SPEED : TOP_SPEED;
  if (isOffRoad) top *= isBoosted ? 0.85 : 0.55;
  if (car.slow > 0) top *= 0.62;
  if (car.draft && !isBoosted) top *= 1.07;

  if (forward > top) return Math.max(top, forward - (isOffRoad ? 34 : 13) * DT);
  if (isBoosted) return Math.min(top, forward + 46 * DT);
  if (gas > 0) return Math.min(top, forward + 17 * (1.08 - Math.max(0, forward) / top) * DT);
  if (gas < 0) return Math.max(-REVERSE_SPEED, forward - (forward > 0 ? 34 : 11) * DT);
  return forward > 0 ? Math.max(0, forward - 6 * DT) : Math.min(0, forward + 6 * DT);
}

/** Cập nhật chỗ trên đường, và chặn xe lại ở rào. */
export function settle(car: Car, track: Track): void {
  const before = car.s;
  let spot = locate(track, car, car.s);
  if (Math.abs(spot.lateral) > WALL) {
    const side = Math.sign(spot.lateral);
    const [nx, nz] = [-spot.tz * side, spot.tx * side];
    const excess = Math.abs(spot.lateral) - WALL;
    car.x -= nx * excess;
    car.z -= nz * excess;
    const outward = car.vx * nx + car.vz * nz;
    if (outward > 0) {
      const keep = 1 - Math.min(0.3, outward * 0.018);
      car.vx = (car.vx - nx * outward * 1.15) * keep;
      car.vz = (car.vz - nz * outward * 1.15) * keep;
      car.scrape = outward;
    }
    // Tự nắn mũi xe theo rào, để người mới không bị kẹt đầu vào tường.
    const along = Math.atan2(spot.tx, spot.tz);
    const turn = wrapAngle(along - car.heading);
    if (Math.abs(turn) < Math.PI * 0.6) car.heading += turn * 0.14;
    spot = locate(track, car, spot.s);
  }
  car.s = spot.s;
  car.lateral = spot.lateral;
  car.progress += gapAlong(track, before, spot.s);
}

export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
