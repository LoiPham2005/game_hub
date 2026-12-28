import {
  type BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RingGeometry,
  TorusGeometry,
} from "three";
import { teamOf, type Player as MatchPlayer, type Stroke } from "@/games/badminton/rally";
import {
  Athlete,
  STAND,
  mixPose,
  playPose,
  runPose,
  type Kit,
  type Pose,
} from "../../three/athlete";
import { canvasTexture } from "../../three/kit";
import { merge, paint, tube } from "../../three/shapes";

const SIZE = 1.12;
const LOOKS: Pick<Kit, "skin" | "hair" | "hairColor">[] = [
  { skin: "#f0c096", hair: "band", hairColor: "#1d1519" },
  { skin: "#e6ae80", hair: "spiky", hairColor: "#3a2318" },
  { skin: "#f5cfa8", hair: "ponytail", hairColor: "#2b1a14" },
  { skin: "#d99b6c", hair: "bun", hairColor: "#151217" },
];
const kitOf = (index: number): Kit =>
  teamOf(index) === 0
    ? {
        ...LOOKS[index]!,
        shirt: "#e62e2a",
        trim: "#ffd64a",
        shorts: "#2a2f3f",
        socks: "#ffffff",
        shoes: "#ffd64a",
      }
    : {
        ...LOOKS[index]!,
        shirt: "#2272ee",
        trim: "#ffffff",
        shorts: "#f2f4f8",
        socks: "#ffffff",
        shoes: "#ff7a3c",
      };

/** Vợt nối dài theo cẳng tay: cán quấn, thân mảnh, mặt vợt đan dây. */
function createRacket(color: string): Group {
  const group = new Group();
  const parts: BufferGeometry[] = [
    tube(0.017, 0.019, 0.19, "#f4f4f4", 8).translate(0, -0.06, 0),
    tube(0.007, 0.008, 0.24, "#20242f", 6).translate(0, -0.27, 0),
    paint(new TorusGeometry(0.105, 0.0095, 6, 26), color)
      .scale(1, 1.22, 1)
      .translate(0, -0.51, 0),
  ];
  const strings = canvasTexture(64, 64, (ctx) => {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 4; i < 64; i += 8) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 64);
      ctx.moveTo(0, i);
      ctx.lineTo(64, i);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = "destination-in";
    ctx.beginPath();
    ctx.arc(32, 32, 31, 0, 7);
    ctx.fill();
  });
  const frame = new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));
  frame.castShadow = true;
  const face = new Mesh(
    new PlaneGeometry(0.2, 0.25).translate(0, -0.51, 0),
    new MeshBasicMaterial({
      map: strings,
      transparent: true,
      opacity: 0.8,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  group.add(frame, face);
  // Vẽ to hơn thật một chút cho dễ thấy.
  group.scale.setScalar(1.25);
  return group;
}

const READY: Pose = {
  ...STAND,
  y: -0.12,
  chest: 0.26,
  nod: -0.12,
  leftArmSwing: -0.6,
  leftArmOut: 0.45,
  leftArmBend: 0.9,
  rightArmSwing: -0.85,
  rightArmOut: 0.4,
  rightArmBend: 1.25,
  leftLegSwing: -0.45,
  rightLegSwing: -0.35,
  leftLegOut: 0.24,
  rightLegOut: 0.24,
  leftLegBend: 0.75,
  rightLegBend: 0.7,
};
/** Nghiêng người, tay trái chỉ cầu, vợt đưa ra sau gáy. */
const COCKED: Pose = {
  ...STAND,
  y: -0.05,
  chest: -0.2,
  twist: -0.75,
  nod: -0.45,
  look: 0.5,
  leftArmSwing: -2.35,
  leftArmOut: 0.25,
  leftArmBend: 0.15,
  rightArmSwing: -2.1,
  rightArmOut: 0.75,
  rightArmBend: 2.15,
  leftLegSwing: -0.4,
  leftLegBend: 0.3,
  rightLegSwing: 0.3,
  rightLegOut: 0.2,
  rightLegBend: 0.5,
};
const OVERHEAD: Pose = {
  ...STAND,
  y: 0.06,
  chest: 0.12,
  twist: 0.35,
  nod: -0.3,
  leftArmSwing: -0.5,
  leftArmBend: 1.3,
  leftArmOut: 0.3,
  rightArmSwing: -2.95,
  rightArmOut: 0.12,
  rightArmBend: 0.05,
  leftLegSwing: 0.2,
  rightLegSwing: -0.25,
  leftLegBend: 0.35,
  rightLegBend: 0.2,
};
const FOLLOW: Pose = {
  ...STAND,
  y: -0.08,
  chest: 0.5,
  twist: 0.6,
  nod: -0.3,
  leftArmSwing: 0.4,
  leftArmBend: 1.2,
  rightArmSwing: -0.75,
  rightArmOut: -0.25,
  rightArmBend: 0.25,
  leftLegSwing: 0.3,
  leftLegBend: 0.6,
  rightLegSwing: -0.6,
  rightLegBend: 0.5,
};
const LOW_BACK: Pose = {
  ...READY,
  chest: 0.4,
  twist: -0.5,
  rightArmSwing: 0.55,
  rightArmOut: 0.5,
  rightArmBend: 0.5,
};
const LOW_HIT: Pose = {
  ...READY,
  chest: 0.36,
  twist: 0.25,
  rightArmSwing: -1.15,
  rightArmOut: 0.25,
  rightArmBend: 0.05,
  rightLegSwing: -0.85,
};
const LOW_END: Pose = { ...LOW_HIT, chest: 0.05, rightArmSwing: -2.5, rightArmBend: 0.5 };
const TOUCH: Pose = { ...LOW_HIT, rightArmSwing: -1.45, rightArmBend: 0.2 };
const DRIVE_BACK: Pose = {
  ...READY,
  twist: -0.7,
  rightArmSwing: -0.7,
  rightArmOut: 1.15,
  rightArmBend: 1.5,
};
const DRIVE_HIT: Pose = {
  ...READY,
  twist: 0.4,
  rightArmSwing: -1.5,
  rightArmOut: 0.4,
  rightArmBend: 0.1,
};
/** Bước dài với người đỡ cầu sát đất. */
const LUNGE: Pose = {
  ...STAND,
  y: -0.42,
  chest: 0.55,
  nod: -0.35,
  leftArmSwing: 0.9,
  leftArmOut: 0.7,
  leftArmBend: 0.2,
  rightArmSwing: -1.35,
  rightArmOut: 0.2,
  rightArmBend: 0.02,
  leftLegSwing: 0.95,
  leftLegBend: 0.45,
  rightLegSwing: -1.3,
  rightLegBend: 1.05,
};

const SWINGS: Record<"high" | "low" | "touch" | "drive", readonly (readonly [number, Pose])[]> = {
  high: [
    [0, COCKED],
    [0.16, OVERHEAD],
    [0.4, FOLLOW],
    [1, READY],
  ],
  low: [
    [0, LOW_BACK],
    [0.18, LOW_HIT],
    [0.45, LOW_END],
    [1, READY],
  ],
  touch: [
    [0, LOW_HIT],
    [0.2, TOUCH],
    [0.5, TOUCH],
    [1, READY],
  ],
  drive: [
    [0, DRIVE_BACK],
    [0.18, DRIVE_HIT],
    [0.45, DRIVE_HIT],
    [1, READY],
  ],
};
const SWING_OF: Record<Stroke, keyof typeof SWINGS> = {
  smash: "high",
  thunder: "high",
  clear: "high",
  drop: "high",
  lift: "low",
  serve: "low",
  net: "touch",
  block: "touch",
  drive: "drive",
};
const SWING_SECONDS = 0.62;
const SERVING: Pose = {
  ...STAND,
  y: -0.05,
  chest: 0.18,
  leftArmSwing: -1.15,
  leftArmOut: 0.1,
  leftArmBend: 0.2,
  rightArmSwing: 0.35,
  rightArmOut: 0.35,
  rightArmBend: 0.55,
  leftLegSwing: -0.3,
  leftLegBend: 0.2,
  rightLegSwing: 0.25,
  rightLegBend: 0.2,
};

function cheer(index: number, seconds: number): Pose {
  const beat = seconds * 8.5 + index;
  return {
    ...STAND,
    y: Math.abs(Math.sin(beat * 0.5)) * 0.32,
    nod: -0.3,
    rightArmSwing: -2.9 + Math.sin(beat) * 0.25,
    rightArmBend: 0.15,
    rightArmOut: 0.25,
    leftArmSwing: index % 2 ? -2.7 : -0.7,
    leftArmOut: 0.3,
    leftArmBend: index % 2 ? 0.3 : 1.9,
  };
}
const SAD: Pose = {
  ...STAND,
  chest: 0.34,
  nod: 0.55,
  leftArmSwing: -0.1,
  rightArmSwing: -0.1,
  leftArmBend: 0.1,
  rightArmBend: 0.1,
};

export type Mood = "play" | "serving" | "cheer" | "sad";
export type Shown = { x: number; z: number; vx: number; vz: number };

export class PlayerModel {
  readonly group = new Group();
  private readonly athlete: Athlete;
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private swing: { kind: keyof typeof SWINGS; age: number; lift: number } | null = null;
  private phase: number;
  private readonly facing: number;

  constructor(private readonly index: number) {
    this.athlete = new Athlete(kitOf(index));
    this.athlete.group.scale.setScalar(SIZE);
    this.athlete.hand.add(createRacket(teamOf(index) === 0 ? "#ffd23c" : "#39e0c0"));
    this.phase = index * 1.7;
    this.facing = teamOf(index) === 0 ? Math.PI / 2 : -Math.PI / 2;
    const shade = new Mesh(
      new CylinderGeometry(0.34, 0.34, 0.01, 20),
      new MeshBasicMaterial({
        color: "#030a14",
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    shade.position.y = 0.025;
    this.ring = new Mesh(
      new RingGeometry(0.46, 0.56, 36).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.ring.position.y = 0.03;
    this.group.add(this.athlete.group, shade, this.ring);
  }

  setRing(color: string | null): void {
    this.ring.visible = color !== null;
    if (color) this.ring.material.color.set(color);
  }

  /** Chạm cầu ở độ cao `height`: cầu cao hơn tầm với thì bật nhảy. */
  strike(stroke: Stroke, height: number): void {
    this.swing = { kind: SWING_OF[stroke], age: 0.05, lift: Math.max(0, height - 2.25) * 0.9 };
  }

  update(
    spot: Shown,
    { act, swing: pending }: Pick<MatchPlayer, "act" | "swing">,
    {
      seconds,
      elapsed,
      mood,
      shuttleHeight,
    }: {
      seconds: number;
      elapsed: number;
      mood: Mood;
      shuttleHeight: number;
    },
  ): void {
    const { athlete, group, index } = this;
    group.position.set(spot.x, 0, spot.z);
    const speed = Math.hypot(spot.vx, spot.vz);
    const forward = spot.vx * Math.sign(Math.sin(this.facing));
    this.phase += (2.4 + speed * 1.9) * elapsed * Math.min(1, speed * 2) * (forward < -1 ? -1 : 1);
    // Chạy ngang thì xoay người một phần theo hướng chạy, mặt vẫn nhìn về lưới.
    const lean = Math.max(-0.7, Math.min(0.7, -spot.vz * 0.16 * Math.sin(this.facing)));
    const turn = this.facing + (mood === "cheer" ? Math.sin(seconds) * 0.5 : lean);
    group.rotation.y += (turn - group.rotation.y) * (1 - Math.exp(-10 * elapsed));

    let hop = 0;
    if (this.swing) {
      this.swing.age += elapsed;
      const part = this.swing.age / SWING_SECONDS;
      hop = this.swing.lift * Math.max(0, Math.cos(Math.min(1, part * 1.6) * (Math.PI / 2)));
      if (part >= 1) this.swing = null;
    }
    let pose: Pose;
    let rate = 15;
    if (this.swing) {
      pose = playPose(this.swing.age / SWING_SECONDS, SWINGS[this.swing.kind]);
      if (act === "lunge") pose = mixPose(LUNGE, pose, this.swing.age > 0.3 ? 0.4 : 0.15);
      rate = 46;
    } else if (act === "lunge") {
      pose = LUNGE;
      rate = 20;
    } else if (act === "whiff") {
      pose = FOLLOW;
      rate = 24;
    } else if (mood === "cheer") pose = cheer(index, seconds);
    else if (mood === "sad") pose = mixPose(SAD, { nod: 0.55 + Math.sin(seconds * 2) * 0.1 }, 1);
    else if (mood === "serving") pose = SERVING;
    else {
      const sway = Math.sin(seconds * 6 + index) * 0.03;
      const legs = runPose(this.phase, Math.min(1, speed / 5.5));
      const isRunning = speed > 0.5;
      pose = { ...READY, y: READY.y + sway };
      if (isRunning)
        pose = {
          ...pose,
          y: legs.y - 0.05,
          chest: 0.2,
          leftLegSwing: legs.leftLegSwing,
          rightLegSwing: legs.rightLegSwing,
          leftLegBend: legs.leftLegBend + 0.1,
          rightLegBend: legs.rightLegBend + 0.1,
          leftArmSwing: legs.leftArmSwing * 0.5 - 0.4,
        };
      if (pending) {
        // Đã bấm, đang chờ cầu tới tầm: lấy đà sẵn.
        const wind = shuttleHeight > 1.8 ? COCKED : LOW_BACK;
        const { leftLegSwing, rightLegSwing, leftLegBend, rightLegBend, y } = pose;
        pose = { ...wind, leftLegSwing, rightLegSwing, leftLegBend, rightLegBend, y };
        rate = 28;
      }
    }
    athlete.setPose(pose, 1 - Math.exp(-rate * elapsed));
    athlete.group.position.y = hop;
  }

  dispose(): void {
    this.athlete.dispose();
  }
}
