import { NET_HEIGHT, POST, STEP, clamp } from "./court";

export type Flight = { x: number; y: number; z: number; vx: number; vy: number; vz: number };
export type Spot = { x: number; z: number };

const GRAVITY = 9.4;
/** Cầu lông vũ cản gió rất mạnh: lực cản theo bình phương tốc độ, rơi đều ở khoảng 6,4 m/s. */
const DRAG = GRAVITY / 6.4 ** 2;
const SUBSTEPS = 4;
/** Sượt mép lưới trong khoảng này thì cầu lăn qua, thấp hơn là vướng. */
const TAPE = 0.07;

export type Knock = "net" | "tape" | "floor";

/** Một nhịp bay. Server, máy chơi và trình duyệt chạy chung hàm này. */
export function stepShuttle(flight: Flight): { flight: Flight; knock: Knock | null } {
  const now = { ...flight };
  let knock: Knock | null = null;
  const h = STEP / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i++) {
    const speed = Math.hypot(now.vx, now.vy, now.vz);
    const fade = 1 / (1 + DRAG * speed * h);
    now.vx *= fade;
    now.vz *= fade;
    now.vy = now.vy * fade - GRAVITY * h;
    const before = now.x;
    now.x += now.vx * h;
    now.y += now.vy * h;
    now.z += now.vz * h;
    if (
      before * now.x <= 0 &&
      before !== 0 &&
      now.y < NET_HEIGHT + TAPE &&
      Math.abs(now.z) < POST
    ) {
      if (now.y > NET_HEIGHT - 0.02) {
        // Chạm mép lưới: mất gần hết đà, lật sang bên kia rồi rơi.
        now.vx = Math.sign(now.vx) * 0.9;
        now.vz *= 0.3;
        now.vy = 0.6;
        knock = "tape";
      } else {
        now.x = Math.sign(before) * 0.06;
        now.vx *= -0.06;
        now.vz *= 0.2;
        now.vy = Math.min(now.vy, 0) * 0.3;
        knock = "net";
      }
    }
    if (now.y <= 0) {
      Object.assign(now, { y: 0, vx: 0, vy: 0, vz: 0 });
      return { flight: now, knock: "floor" };
    }
  }
  return { flight: now, knock };
}

export type Path = Flight[];
/** Cả đường bay tới lúc chạm đất, mỗi nhịp một điểm; điểm cuối là chỗ rơi. */
export function pathOf(flight: Flight, limit = 90): Path {
  const path: Path = [];
  let now = flight;
  for (let i = 0; i < limit; i++) {
    const step = stepShuttle(now);
    now = step.flight;
    path.push(now);
    if (step.knock === "floor") break;
  }
  return path;
}

type Tried = { reach: number; clearance: number };
/** Bay thử không tính lưới, trên mặt phẳng dọc: rơi cách bao xa, qua lưới cao hơn mép bao nhiêu. */
function fly(height: number, speed: number, angle: number, toNet: number): Tried {
  let [x, y] = [0, height];
  let [vx, vy] = [Math.cos(angle) * speed, Math.sin(angle) * speed];
  const h = STEP / SUBSTEPS;
  let clearance = -Infinity;
  for (let i = 0; i < 480; i++) {
    const fade = 1 / (1 + DRAG * Math.hypot(vx, vy) * h);
    vx *= fade;
    vy = vy * fade - GRAVITY * h;
    if (x < toNet && x + vx * h >= toNet) clearance = y + vy * h - NET_HEIGHT;
    x += vx * h;
    y += vy * h;
    if (y <= 0) break;
  }
  return { reach: x, clearance };
}

function aimed(from: Flight, to: Spot, speed: number, angle: number): Flight {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const far = Math.hypot(dx, dz) || 1;
  const flat = Math.cos(angle) * speed;
  return {
    ...from,
    vx: (dx / far) * flat,
    vz: (dz / far) * flat,
    vy: Math.sin(angle) * speed,
  };
}

const rangeOf = (from: Spot, to: Spot) => {
  const far = Math.hypot(to.x - from.x, to.z - from.z);
  const toNet = from.x * to.x < 0 ? (far * Math.abs(from.x)) / Math.abs(to.x - from.x) : 0;
  return { far, toNet };
};

/** Đánh bổng hoặc bỏ nhỏ: giữ góc, tìm lực để rơi đúng chỗ; vướng lưới thì nâng góc lên. */
export function loft(from: Flight, to: Spot, angle: number, clearance = 0.18): Flight {
  const { far, toNet } = rangeOf(from, to);
  for (let up = angle; ; up += 0.07) {
    let [low, high] = [0.5, 130];
    for (let i = 0; i < 20; i++) {
      const middle = (low + high) / 2;
      if (fly(from.y, middle, up, toNet).reach < far) low = middle;
      else high = middle;
    }
    if (up > 1.35 || fly(from.y, high, up, toNet).clearance >= clearance)
      return aimed(from, to, high, up);
  }
}

/** Đập cầu: giữ lực, tìm góc cắm để rơi đúng chỗ; vướng lưới thì đánh sâu hơn. */
export function strike(from: Flight, to: Spot, speed: number, clearance = 0.1): Flight {
  const target = { ...to };
  for (let tries = 0; tries < 12; tries++) {
    const { far, toNet } = rangeOf(from, target);
    let [low, high] = [-1.2, 0.5];
    for (let i = 0; i < 16; i++) {
      const middle = (low + high) / 2;
      if (fly(from.y, speed, middle, toNet).reach < far) low = middle;
      else high = middle;
    }
    if (fly(from.y, speed, high, toNet).clearance >= clearance)
      return aimed(from, target, speed, high);
    target.x += Math.sign(target.x) * 0.45;
  }
  return loft(from, { x: clamp(to.x, -6, 6), z: to.z }, 0.12);
}
