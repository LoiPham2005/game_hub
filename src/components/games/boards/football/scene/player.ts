import {
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  type Texture,
} from "three";
import type { Runner } from "@/games/football/match";
import { isKeeper, slotOf, teamOf } from "@/games/football/match";
import {
  Athlete,
  HAIRS,
  STAND,
  mixPose,
  playPose,
  runPose,
  type Kit,
  type Pose,
} from "../../three/athlete";
import { canvasTexture } from "../../three/kit";
import { SHIRT_NUMBERS } from "../shirts";

/** Cầu thủ to hơn người thật một chút, để nhìn từ khán đài vẫn rõ. */
const SIZE = 1.28;
const SKINS = ["#f0c096", "#d99b6c", "#f5cfa8", "#b97a4c", "#e6ae80"];
const HAIR_COLORS = ["#1d1519", "#3a2318", "#151217", "#5b3a1e", "#c98a2e"];

function kitOf(index: number): Kit {
  const isRed = teamOf(index) === 0;
  const look = {
    skin: SKINS[(index * 3) % SKINS.length]!,
    hairColor: HAIR_COLORS[(index * 2 + (isRed ? 0 : 1)) % HAIR_COLORS.length]!,
    hair: HAIRS[(index * 5 + 1) % HAIRS.length]!,
  };
  if (isKeeper(index))
    return {
      ...look,
      shirt: isRed ? "#f4c21f" : "#39c06b",
      trim: isRed ? "#7a3b00" : "#0c4a2a",
      shorts: isRed ? "#2b2b33" : "#17352a",
      socks: isRed ? "#f4c21f" : "#39c06b",
      shoes: "#17171c",
      gloves: "#ffffff",
    };
  return isRed
    ? {
        ...look,
        shirt: "#e02a26",
        trim: "#ffd64a",
        shorts: "#ffffff",
        socks: "#e02a26",
        shoes: "#ffd64a",
      }
    : {
        ...look,
        shirt: "#1f68e6",
        trim: "#ffffff",
        shorts: "#12306f",
        socks: "#1f68e6",
        shoes: "#ff7a3c",
      };
}

function numberTexture(index: number): Texture {
  return canvasTexture(96, 96, (ctx) => {
    ctx.font = "900 78px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 8;
    ctx.strokeStyle = "rgb(0 0 0 / 0.35)";
    ctx.fillStyle = "#ffffff";
    const text = String(SHIRT_NUMBERS[slotOf(index)]);
    ctx.strokeText(text, 48, 52);
    ctx.fillText(text, 48, 52);
  });
}

const WIND_UP: Pose = {
  ...STAND,
  y: -0.03,
  chest: 0.05,
  twist: 0.4,
  rightLegSwing: 1.05,
  rightLegBend: 1.35,
  leftLegSwing: -0.25,
  leftLegBend: 0.25,
  leftArmSwing: -0.9,
  leftArmOut: 0.9,
  rightArmSwing: 0.7,
  rightArmOut: 0.6,
};
const STRIKE: Pose = {
  ...STAND,
  chest: -0.16,
  twist: -0.4,
  rightLegSwing: -1.35,
  rightLegBend: 0.08,
  leftLegSwing: 0.25,
  leftLegBend: 0.12,
  leftArmSwing: 0.7,
  leftArmOut: 0.8,
  rightArmSwing: -0.6,
  rightArmOut: 0.9,
};
const KICK = [
  [0, WIND_UP],
  [0.38, STRIKE],
  [0.62, STRIKE],
  [1, STAND],
] as const;
const JUMP_BACK: Pose = {
  ...STAND,
  y: 0.5,
  chest: -0.42,
  nod: -0.3,
  leftLegSwing: 0.4,
  rightLegSwing: 0.4,
  leftLegBend: 0.9,
  rightLegBend: 0.9,
  leftArmOut: 1.2,
  rightArmOut: 1.2,
};
const NOD: Pose = {
  ...JUMP_BACK,
  y: 0.44,
  chest: 0.55,
  nod: 0.35,
  leftLegSwing: -0.2,
  rightLegSwing: -0.2,
};
const HEADER = [
  [0, STAND],
  [0.28, JUMP_BACK],
  [0.5, NOD],
  [0.72, NOD],
  [1, STAND],
] as const;
const SLIDE: Pose = {
  ...STAND,
  y: -0.7,
  pitch: -1.02,
  chest: 0.45,
  nod: 0.3,
  rightLegSwing: -0.5,
  rightLegBend: 0.05,
  leftLegSwing: -0.2,
  leftLegBend: 1.2,
  leftArmOut: 1.1,
  leftArmSwing: 0.8,
  rightArmOut: 0.7,
  rightArmSwing: 0.9,
};
const FLAT: Pose = {
  ...STAND,
  y: -0.76,
  pitch: 1.5,
  chest: -0.2,
  nod: -0.4,
  leftArmSwing: -2.5,
  rightArmSwing: -2.2,
  leftArmOut: 0.5,
  rightArmOut: 0.6,
  leftLegBend: 0.5,
  rightLegBend: 0.2,
};
const CROUCH: Pose = {
  ...STAND,
  y: -0.13,
  chest: 0.34,
  nod: -0.2,
  leftArmSwing: -0.55,
  rightArmSwing: -0.55,
  leftArmOut: 0.62,
  rightArmOut: 0.62,
  leftArmBend: 0.7,
  rightArmBend: 0.7,
  leftLegSwing: -0.5,
  rightLegSwing: -0.5,
  leftLegOut: 0.2,
  rightLegOut: 0.2,
  leftLegBend: 0.85,
  rightLegBend: 0.85,
};
const HOLD: Pose = {
  ...STAND,
  leftArmSwing: -0.85,
  rightArmSwing: -0.85,
  leftArmOut: 0.05,
  rightArmOut: 0.05,
  leftArmBend: 1.1,
  rightArmBend: 1.1,
};
const SAD: Pose = {
  ...STAND,
  chest: 0.3,
  nod: 0.55,
  leftArmSwing: -2.5,
  rightArmSwing: -2.5,
  leftArmOut: 0.45,
  rightArmOut: 0.45,
  leftArmBend: 2.1,
  rightArmBend: 2.1,
};
const WAIT: Pose = {
  ...STAND,
  leftArmOut: 0.62,
  rightArmOut: 0.62,
  leftArmBend: 1.6,
  rightArmBend: 1.6,
  leftArmSwing: 0.35,
  rightArmSwing: 0.35,
};

function diveSide(side: number, part: number): Pose {
  // Bay lên rồi đáp xuống nằm nghiêng, hai tay vươn hết cỡ.
  const height = Math.sin(Math.min(1, part * 1.35) * Math.PI) * 0.42;
  return {
    ...STAND,
    y: height - 0.62 * Math.min(1, part * 1.7),
    roll: -side * 1.42 * Math.min(1, part * 3.2),
    leftArmSwing: -2.95,
    rightArmSwing: -2.95,
    leftArmOut: 0.12,
    rightArmOut: 0.12,
    leftArmBend: 0.1,
    rightArmBend: 0.1,
    leftLegSwing: side > 0 ? -0.3 : 0.2,
    rightLegSwing: side > 0 ? 0.2 : -0.3,
    leftLegBend: side > 0 ? 0.9 : 0.25,
    rightLegBend: side > 0 ? 0.25 : 0.9,
  };
}

/** Ba kiểu ăn mừng: máy bay, đấm tay lên trời, nhảy tưng. */
function cheer(style: number, seconds: number, speed: number, phase: number): Pose {
  const beat = seconds * 9 + style;
  const hop = Math.abs(Math.sin(beat * 0.5));
  if (style % 3 === 0 && speed > 1)
    return {
      ...runPose(phase, 0.6),
      leftArmSwing: 0,
      rightArmSwing: 0,
      leftArmOut: 1.5,
      rightArmOut: 1.5,
      leftArmBend: 0,
      rightArmBend: 0,
      roll: Math.sin(seconds * 4) * 0.25,
    };
  const base = speed > 1 ? runPose(phase, 0.6) : { ...STAND, y: hop * 0.36 };
  if (style % 3 === 1)
    return {
      ...base,
      rightArmSwing: -2.8 + Math.sin(beat) * 0.35,
      rightArmBend: 0.3,
      leftArmBend: 1.2,
      nod: -0.25,
    };
  return {
    ...base,
    leftArmSwing: -2.7,
    rightArmSwing: -2.7,
    leftArmOut: 0.4 + Math.sin(beat) * 0.2,
    rightArmOut: 0.4 - Math.sin(beat) * 0.2,
    leftArmBend: 0.2,
    rightArmBend: 0.2,
    nod: -0.3,
  };
}

export type Shown = { x: number; z: number; heading: number; vx: number; vz: number };
export type Scene = "wait" | "play" | "cheer" | "sad";

export class Player {
  readonly group = new Group();
  private readonly athlete: Athlete;
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private phase = 0;
  private act: Runner["act"] = "run";
  /** Giây đã trôi trong `act` hiện tại. */
  private age = 0;

  constructor(private readonly index: number) {
    this.athlete = new Athlete(kitOf(index));
    this.athlete.group.scale.setScalar(SIZE);
    this.athlete.setNumber(numberTexture(index));
    this.phase = index * 1.3;
    const shade = new Mesh(
      new CylinderGeometry(0.42, 0.42, 0.01, 20),
      new MeshBasicMaterial({
        color: "#04140a",
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    );
    shade.position.y = 0.02;
    this.ring = new Mesh(
      new RingGeometry(0.62, 0.8, 32).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.ring.position.y = 0.045;
    this.group.add(this.athlete.group, shade, this.ring);
    this.setRing(null);
  }

  setRing(color: string | null, isFaint = false): void {
    this.ring.visible = color !== null;
    if (!color) return;
    this.ring.material.color.set(color);
    this.ring.material.opacity = isFaint ? 0.55 : 0.95;
    this.ring.scale.setScalar(isFaint ? 0.86 : 1);
  }

  /** Bấm sút là vung chân ngay, không đợi server trả lời. */
  startKick(): void {
    this.act = "kick";
    this.age = 0;
  }

  update(
    spot: Shown,
    { act, left }: Pick<Runner, "act" | "left">,
    {
      seconds,
      elapsed,
      scene,
      isHolding,
    }: { seconds: number; elapsed: number; scene: Scene; isHolding: boolean },
  ): void {
    const { athlete, group, index } = this;
    group.position.set(spot.x, 0, spot.z);
    group.rotation.y = Math.PI / 2 - spot.heading;
    this.ring.rotation.y = seconds * 1.5;
    const speed = Math.hypot(spot.vx, spot.vz);
    this.phase += (2.2 + speed * 1.55) * elapsed * Math.min(1, speed * 2);
    // Cú đá trên màn hình dài hơn mấy nhịp của server: diễn cho trọn.
    const isActing =
      (this.act === "kick" && this.age < 0.36) || (this.act === "header" && this.age < 0.6);
    if (act !== this.act && !(act === "run" && isActing)) {
      this.act = act;
      this.age = 0;
    }
    this.age += elapsed;

    let pose: Pose;
    let rate = 16;
    if (this.act === "kick") {
      pose = playPose(this.age / 0.36, KICK);
      rate = 40;
    } else if (this.act === "header") {
      pose = playPose(this.age / 0.6, HEADER);
      rate = 34;
    } else if (this.act === "slide") {
      pose = left < 3 ? mixPose(SLIDE, CROUCH, 0.6) : SLIDE;
      rate = 24;
    } else if (this.act === "down") {
      pose = left < 5 ? CROUCH : FLAT;
      rate = left < 5 ? 9 : 14;
    } else if (this.act === "dive") {
      const side =
        Math.sign(spot.vx * Math.sin(spot.heading) - spot.vz * Math.cos(spot.heading)) || 1;
      pose = left < 3 ? CROUCH : diveSide(side, Math.min(1, this.age / 0.6));
      rate = left < 3 ? 10 : 30;
    } else if (scene === "cheer") pose = cheer(index, seconds, speed, this.phase);
    else if (scene === "sad")
      pose = mixPose(SAD, { nod: 0.55 + Math.sin(seconds * 2 + index) * 0.08 }, 1);
    else if (speed > 0.6) {
      pose = runPose(this.phase, Math.min(1, (speed - 0.6) / 7));
      if (isHolding) pose = { ...pose, ...armsOf(HOLD) };
    } else if (isHolding) pose = HOLD;
    else if (isKeeper(index))
      pose = mixPose(CROUCH, { y: -0.13 + Math.sin(seconds * 5) * 0.025 }, 1);
    else if (scene === "wait" && index % 2) pose = WAIT;
    else pose = mixPose(STAND, CROUCH, 0.35 + Math.sin(seconds * 3 + index) * 0.08);
    athlete.setPose(pose, 1 - Math.exp(-rate * elapsed));
  }

  dispose(): void {
    this.athlete.dispose();
  }
}

const armsOf = (pose: Pose) => ({
  leftArmSwing: pose.leftArmSwing,
  rightArmSwing: pose.rightArmSwing,
  leftArmOut: pose.leftArmOut,
  rightArmOut: pose.rightArmOut,
  leftArmBend: pose.leftArmBend,
  rightArmBend: pose.rightArmBend,
});
