import { attackOf, isAttack, type AttackKind, type FighterId } from "@/games/brawl/moves";
import type { ActionKind } from "@/games/brawl/fighter";

/**
 * Một dáng người. Góc tính bằng độ so với phương thẳng đứng xuống: 0 là buông thõng, 90 là chĩa tới
 * trước, 180 là chĩa lên trời, số âm là ra sau. Mỗi tay chân có hai góc: khúc trên và khúc dưới.
 */
export type Pose = {
  lean: number;
  head: number;
  /** Tay, chân phía xa người xem. */
  armB: Limb;
  legB: Limb;
  /** Tay, chân phía gần người xem. */
  armF: Limb;
  legF: Limb;
  /** Dướn người tới trước, và nhấc khỏi sàn. */
  dx: number;
  lift: number;
  /** Lật cả người: -90 là nằm ngửa. */
  turn: number;
  /** Tay chân đang ra đòn vươn dài hơn thường. */
  stretch: number;
};
type Limb = readonly [number, number];

const pose = (change: Partial<Pose>): Pose => ({
  lean: 8,
  head: 0,
  armB: [48, 128],
  legB: [36, 2],
  armF: [22, 118],
  legF: [-20, -44],
  dx: 0,
  lift: 0,
  turn: 0,
  stretch: 1,
  ...change,
});

const GUARD = pose({});
const CROUCH = pose({
  lean: 18,
  legB: [84, -18],
  legF: [34, -66],
  armB: [55, 140],
  armF: [35, 130],
});
const LUNGE = { legB: [58, 6], legF: [-46, -54] } as const;

/** Dáng lấy đà rồi dáng ra đòn. */
const STRIKES: Record<Exclude<AttackKind, "special" | "super">, [Pose, Pose]> = {
  jab1: [
    pose({ lean: 0, armB: [-20, 112] }),
    pose({ lean: 15, armB: [89, 90], armF: [15, 125], dx: 10, stretch: 1.14 }),
  ],
  jab2: [
    pose({ lean: 4, armF: [-55, 80] }),
    pose({ lean: 22, armF: [90, 90], armB: [30, 130], dx: 14, stretch: 1.16, legF: [-34, -48] }),
  ],
  jab3: [
    pose({ lean: -8, armF: [-80, 30], dx: -6 }),
    pose({ ...LUNGE, lean: 32, armF: [96, 88], armB: [-30, 40], dx: 20, stretch: 1.24 }),
  ],
  kick: [
    pose({ lean: -12, legF: [70, -30], legB: [8, -6], armB: [60, 130], armF: [-10, 80] }),
    pose({
      lean: -34,
      head: 14,
      legB: [2, -8],
      legF: [112, 108],
      armF: [-46, -20],
      armB: [70, 120],
      dx: 16,
      stretch: 1.2,
    }),
  ],
  sweep: [
    { ...CROUCH, legF: [40, -40], lean: 4 },
    pose({
      lean: -20,
      head: 12,
      legB: [70, -64],
      legF: [66, 82],
      armF: [-50, -30],
      armB: [70, 110],
      stretch: 1.24,
      dx: 8,
    }),
  ],
  upper: [
    { ...CROUCH, armF: [-40, 60], lean: 26 },
    pose({
      lean: -8,
      head: -10,
      legB: [18, -4],
      legF: [-16, -30],
      armF: [160, 176],
      armB: [20, 70],
      stretch: 1.24,
      lift: 6,
      dx: 14,
    }),
  ],
  airkick: [
    pose({ lean: 0, legF: [70, -20], legB: [60, -60], armF: [-40, 20], armB: [70, 120] }),
    pose({
      lean: -16,
      legF: [70, 66],
      legB: [64, -58],
      armF: [-50, -10],
      armB: [80, 120],
      stretch: 1.18,
    }),
  ],
};

const SPECIALS: Record<FighterId, [Pose, Pose]> = {
  dragon: [
    pose({ ...LUNGE, lean: -10, armF: [-60, 40], armB: [-44, 50], dx: -8 }),
    pose({ ...LUNGE, lean: 24, armF: [88, 92], armB: [92, 88], dx: 16, stretch: 1.12 }),
  ],
  tiger: [
    { ...CROUCH, lean: 40, armF: [-60, -20], armB: [-40, 0] },
    pose({
      lean: 66,
      head: -44,
      armF: [118, 84],
      armB: [96, 64],
      legF: [-62, -84],
      legB: [-30, -74],
      lift: 26,
      dx: 8,
      stretch: 1.14,
    }),
  ],
  monkey: [
    pose({ ...LUNGE, lean: -8, armF: [-20, 80], armB: [30, 100], dx: -8 }),
    pose({ ...LUNGE, lean: 22, armF: [82, 88], armB: [96, 90], dx: 14 }),
  ],
  crane: [
    { ...CROUCH, armF: [-70, -60], armB: [-60, -50] },
    pose({
      lean: -26,
      head: 10,
      legF: [122, 118],
      legB: [10, -30],
      armF: [-104, -112],
      armB: [104, 118],
      stretch: 1.2,
    }),
  ],
};

const wave = (at: number, period: number) => Math.sin((at / period) * Math.PI * 2);

/** Dáng của một động tác lúc đã ở trong nó `at` nhịp. */
export function poseOf(fighter: FighterId, action: ActionKind, at: number, vy: number): Pose {
  if (isAttack(action)) {
    const isSpecial = action === "special" || action === "super";
    const [wind, strike] = isSpecial ? SPECIALS[fighter] : STRIKES[action];
    const { startup, active, recover } = attackOf(fighter, action);
    if (at < startup - 0.7) return wind;
    return at < startup + active + recover * 0.4 ? strike : action === "sweep" ? CROUCH : GUARD;
  }
  switch (action) {
    case "idle": {
      const breath = wave(at, 18);
      return pose({
        lean: 8 + breath * 2,
        armB: [48 + breath * 5, 128],
        armF: [22 - breath * 5, 118],
        legB: [37 + breath * 3, 1 - breath * 3],
        legF: [-21 - breath * 2, -45 - breath * 3],
      });
    }
    case "walk":
    case "retreat": {
      const step = wave(at, 11) * (action === "walk" ? 1 : -1);
      return pose({
        lean: action === "walk" ? 13 : 1,
        legB: [12 + step * 30, -6 + step * 14 - Math.max(0, -step) * 26],
        legF: [2 - step * 30, -14 - step * 14 - Math.max(0, step) * 26],
        armB: [48 - step * 8, 126],
        armF: [22 + step * 8, 118],
      });
    }
    case "crouch":
      return CROUCH;
    case "block":
    case "guarded": {
      const back = action === "guarded" ? -14 : -4;
      return pose({
        lean: back,
        head: 12,
        armB: [66, 172],
        armF: [54, 164],
        legB: [44, 8],
        legF: [-26, -46],
        dx: action === "guarded" ? -8 : 0,
      });
    }
    case "jump":
      return vy > 8
        ? pose({ lean: 6, legB: [52, -30], legF: [-6, -58], armB: [120, 150], armF: [100, 140] })
        : pose({ lean: 12, legB: [66, -34], legF: [26, -62], armB: [70, 120], armF: [-20, 40] });
    case "land":
      return CROUCH;
    case "dash": {
      const step = wave(at, 5);
      return pose({
        lean: 36,
        head: -20,
        legB: [30 + step * 46, -20 + step * 20],
        legF: [-10 - step * 46, -50 - step * 20],
        armB: [40 - step * 50, 100],
        armF: [10 + step * 50, 90],
      });
    }
    case "backdash":
      return pose({
        lean: -20,
        head: 14,
        legB: [70, 30],
        legF: [24, -36],
        armB: [70, 130],
        armF: [50, 130],
        lift: 9,
      });
    case "hurt":
      return pose({
        lean: -26,
        head: -26,
        armB: [66, 40],
        armF: [-30, 24],
        legB: [34, 14],
        legF: [-10, -34],
        dx: -6,
      });
    case "flung":
      return pose({
        lean: -14,
        head: -18,
        armB: [118, 140],
        armF: [96, 122],
        legB: [62, 30],
        legF: [30, 6],
        turn: vy > 6 ? -52 : -78,
      });
    case "down":
      return pose({
        lean: 0,
        head: -6,
        armB: [150, 172],
        armF: [4, 12],
        legB: [26, -16],
        legF: [2, -4],
        turn: -90,
      });
    case "rise":
      return { ...CROUCH, lean: 34 };
    case "dizzy": {
      const sway = wave(at, 14);
      return pose({
        lean: 10 + sway * 12,
        head: 16 + wave(at + 3, 14) * 14,
        armB: [24 + sway * 8, 14],
        armF: [2 + sway * 8, 6],
        legB: [24, -10],
        legF: [-12, -24],
      });
    }
    case "win": {
      const bounce = Math.abs(wave(at, 16));
      return pose({
        lean: -5,
        head: -8,
        armF: [168, 178],
        armB: [36, -42],
        legB: [15 + bounce * 10, 2 - bounce * 16],
        legF: [-13 - bounce * 2, -16 - bounce * 12],
        stretch: 1.04,
      });
    }
  }
}

/** Dáng đổi nhanh hay chậm (ms): ra đòn thì bật cái một, về thủ thì từ từ. */
export function easeOf(fighter: FighterId, action: ActionKind, at: number): number {
  if (action === "hurt" || action === "guarded") return 18;
  if (!isAttack(action)) return action === "down" ? 40 : 52;
  const { startup, active } = attackOf(fighter, action);
  if (at < startup - 0.7) return 42;
  return at < startup + active + 1 ? 15 : 70;
}

const mix = (a: number, b: number, share: number) => a + (b - a) * share;
const mixLimb = (a: Limb, b: Limb, share: number): Limb => [
  mix(a[0], b[0], share),
  mix(a[1], b[1], share),
];

export const blend = (a: Pose, b: Pose, share: number): Pose => ({
  lean: mix(a.lean, b.lean, share),
  head: mix(a.head, b.head, share),
  armB: mixLimb(a.armB, b.armB, share),
  legB: mixLimb(a.legB, b.legB, share),
  armF: mixLimb(a.armF, b.armF, share),
  legF: mixLimb(a.legF, b.legF, share),
  dx: mix(a.dx, b.dx, share),
  lift: mix(a.lift, b.lift, share),
  turn: mix(a.turn, b.turn, share),
  stretch: mix(a.stretch, b.stretch, share),
});

export type Point = readonly [number, number];
export type Joints = {
  hip: Point;
  neck: Point;
  head: Point;
  /** Vai, khuỷu, bàn tay. */
  armB: [Point, Point, Point];
  armF: [Point, Point, Point];
  /** Háng, gối, cổ chân. */
  legB: [Point, Point, Point];
  legF: [Point, Point, Point];
  /** Góc đầu và thân, tính cả lúc bị lật (radian, chiều kim đồng hồ trên màn hình). */
  headTurn: number;
  bodyTurn: number;
};

const THIGH = 37;
const SHIN = 34;
const TORSO = 46;
const ARM = 27;
const FOOT = 9;
const RAD = Math.PI / 180;

/** Từ góc ra toạ độ: gốc ở giữa hai bàn chân, mặt sàn y = 0, y âm là lên trên, mặt quay sang phải. */
export function jointsOf(shape: Pose): Joints {
  const [cos, sin] = [Math.cos(shape.turn * RAD), Math.sin(shape.turn * RAD)];
  const spin = ([x, y]: Point): Point => [x * cos - y * sin, x * sin + y * cos];
  const go = ([x, y]: Point, angle: number, length: number): Point => [
    x + Math.sin(angle * RAD) * length,
    y + Math.cos(angle * RAD) * length,
  ];
  const limb = (from: Point, [upper, lower]: Limb, a: number, b: number) => {
    const middle = go(from, upper, a);
    return [from, middle, go(middle, lower, b)] as [Point, Point, Point];
  };
  const up = 180 - shape.lean;
  const neck = go([0, 0], up, TORSO);
  const across = (from: Point, by: number): Point => [
    from[0] + Math.cos(shape.lean * RAD) * by,
    from[1] + Math.sin(shape.lean * RAD) * by,
  ];
  const shoulder = go([0, 0], up, TORSO - 6);
  // Chỉ tay chân đang duỗi thẳng ra đòn mới dài thêm.
  const long = ([upper, lower]: Limb) => (Math.abs(upper - lower) < 30 ? shape.stretch : 1);
  const [armB, armF, legB, legF] = [shape.armB, shape.armF, shape.legB, shape.legF];
  const raw = {
    armB: limb(across(shoulder, 9), armB, ARM * long(armB), ARM * long(armB)),
    armF: limb(across(shoulder, -9), armF, ARM * long(armF), ARM * long(armF)),
    legB: limb([5, 0], legB, THIGH, SHIN),
    legF: limb([-5, 0], legF, THIGH * long(legF), SHIN * long(legF)),
  };
  const spun = Object.fromEntries(
    Object.entries(raw).map(([key, points]) => [key, points.map(spin)]),
  ) as Pick<Joints, "armB" | "armF" | "legB" | "legF">;
  const hip: Point = [0, 0];
  const top = spin(neck);
  const head = spin(go(neck, up - shape.head * 0.5, 22));
  // Điểm thấp nhất của người chạm sàn.
  const lowest = Math.max(
    spun.legB[2][1] + FOOT,
    spun.legF[2][1] + FOOT,
    spun.legB[1][1] + FOOT,
    spun.legF[1][1] + FOOT,
    head[1] + 22,
    top[1] + 17,
    13,
  );
  const place = ([x, y]: Point): Point => [x + shape.dx, y - lowest - shape.lift];
  const placeAll = (points: [Point, Point, Point]) => points.map(place) as [Point, Point, Point];
  return {
    hip: place(hip),
    neck: place(top),
    head: place(head),
    armB: placeAll(spun.armB),
    armF: placeAll(spun.armF),
    legB: placeAll(spun.legB),
    legF: placeAll(spun.legF),
    headTurn: (shape.turn + shape.lean * 0.55 + shape.head) * RAD,
    bodyTurn: (shape.turn + shape.lean) * RAD,
  };
}
