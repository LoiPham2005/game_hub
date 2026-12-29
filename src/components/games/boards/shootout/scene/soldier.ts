import {
  AdditiveBlending,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { ROLL_TICKS } from "@/games/shootout/fighter";
import type { GunId } from "@/games/shootout/guns";
import { clamp } from "@/games/shootout/world";
import { Athlete, HAIRS, STAND, mixPose, runPose, type Pose } from "../../three/athlete";
import { ball, box, merge, round, tube } from "../../three/shapes";
import { Holster, muzzleOf } from "./guns";

export type Stance = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  gun: GunId;
  isGrounded: boolean;
  isAiming: boolean;
  isSprinting: boolean;
  isReloading: boolean;
  isThrowing: boolean;
  roll: number;
  isShielded: boolean;
  hasPower: boolean;
};

const SKINS = [
  "#f3c49b",
  "#e6ab7c",
  "#c98a5c",
  "#f7d3b0",
  "#a96f47",
  "#efbb8d",
  "#d99b6c",
  "#8a5a3b",
];
const HAIR_COLORS = [
  "#2b1c16",
  "#4a2f1d",
  "#1c1c24",
  "#8a5a2b",
  "#c9862f",
  "#3a2a4a",
  "#a33a2a",
  "#e6c27a",
];

const shadeOf = (color: string, by: number) =>
  `#${new Color(color).offsetHSL(0, 0, by).getHexString()}`;

/** Mũ, kính và áo giáp theo màu của ghế, nên nhìn từ xa vẫn biết là ai. */
function outfit(color: string, index: number) {
  const dark = shadeOf(color, -0.16);
  const cloth = "#39414d";
  const helmet = [
    round(0.205, color, 18).scale(1, 0.86, 1.06).translate(0, 1.745, -0.012),
    tube(0.212, 0.218, 0.05, dark, 20).scale(1, 1, 1.05).translate(0, 1.72, -0.012),
    box(0.05, 0.045, 0.36, dark).translate(0, 1.905, -0.02),
    box(0.27, 0.075, 0.05, "#15181e").translate(0, 1.775, 0.19),
    box(0.11, 0.055, 0.03, index % 2 ? "#ffb13c" : "#5fe0ff").translate(0.064, 1.775, 0.212),
    box(0.11, 0.055, 0.03, index % 2 ? "#ffb13c" : "#5fe0ff").translate(-0.064, 1.775, 0.212),
    box(0.05, 0.12, 0.09, dark).translate(0.2, 1.67, 0),
    box(0.05, 0.12, 0.09, dark).translate(-0.2, 1.67, 0),
  ];
  const vest = [
    tube(0.25, 0.225, 0.3, cloth, 14).scale(1, 1, 0.74).translate(0, 1.25, 0),
    box(0.3, 0.2, 0.05, color).translate(0, 1.29, 0.17),
    box(0.12, 0.05, 0.03, "#ffffff").translate(0.06, 1.33, 0.2),
    ...[-0.1, 0, 0.1].map((x) => box(0.08, 0.1, 0.06, "#2a303a").translate(x, 1.13, 0.185)),
    // Ba lô và chiếu cuộn.
    box(0.31, 0.36, 0.15, dark).translate(0, 1.27, -0.23),
    box(0.22, 0.13, 0.06, color).translate(0, 1.2, -0.33),
    tube(0.055, 0.055, 0.34, "#cdb98a", 10)
      .rotateZ(Math.PI / 2)
      .translate(0, 1.49, -0.23),
    ...[-1, 1].flatMap((side) => [
      ball(0.1, color, 2)
        .scale(1, 0.72, 1)
        .translate(side * 0.25, 1.43, 0),
      box(0.05, 0.32, 0.03, "#2a303a").translate(side * 0.12, 1.33, 0.18),
    ]),
  ];
  const place = (parts: typeof helmet) => {
    const mesh = new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = true;
    return mesh;
  };
  return { helmet: place(helmet), vest: place(vest) };
}

const DEATH_SECONDS = 0.55;

/** Một lính: người, đồ, súng, và mọi dáng đứng chạy bắn lăn ngã. */
export class Soldier {
  readonly group = new Group();
  private readonly athlete: Athlete;
  private readonly holster = new Holster();
  private readonly arm = new Group();
  private readonly bubble: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private readonly tip = new Vector3();
  private readonly outfit: ReturnType<typeof outfit>;
  private phase = 0;
  private recoil = 0;
  private flinch = 0;
  private lean = 0;
  /** Đã ngã được bao lâu; `null` là còn sống. */
  private fallen: number | null = null;
  private fallSide = 1;
  private gun: GunId = "rifle";

  constructor(index: number, color: string) {
    this.athlete = new Athlete({
      shirt: shadeOf(color, -0.04),
      trim: "#2a303a",
      shorts: "#4a5361",
      socks: "#4a5361",
      shoes: "#23272e",
      skin: SKINS[index % SKINS.length]!,
      hairColor: HAIR_COLORS[index % HAIR_COLORS.length]!,
      hair: HAIRS[index % 2 ? 0 : 5]!,
      gloves: "#2a303a",
      legs: "#4a5361",
    });
    this.outfit = outfit(color, index);
    this.athlete.attach("head", this.outfit.helmet);
    this.athlete.attach("chest", this.outfit.vest);
    this.arm.position.set(-0.13, 1.36, 0.2);
    this.arm.add(this.holster.group);
    this.athlete.attach("chest", this.arm);
    this.bubble = new Mesh(
      new SphereGeometry(1.1, 24, 16),
      new MeshBasicMaterial({
        color: "#7fe3ff",
        transparent: true,
        opacity: 0.2,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.bubble.position.y = 0.95;
    this.ring = new Mesh(
      new RingGeometry(0.42, 0.54, 28).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    this.ring.position.y = 0.03;
    this.group.add(this.athlete.group, this.bubble, this.ring);
  }

  /** Đầu nòng súng trong toạ độ cảnh. */
  get muzzle(): Vector3 {
    this.group.updateMatrixWorld(true);
    return this.holster.group.localToWorld(this.tip.set(0, 0.1, muzzleOf(this.gun)));
  }

  kick(gun: GunId): void {
    this.recoil = { rifle: 0.5, smg: 0.38, shotgun: 1.2, sniper: 1.4, rocket: 1.5 }[gun];
  }
  hit(): void {
    this.flinch = 1;
  }
  fall(): void {
    if (this.fallen !== null) return;
    this.fallen = 0;
    this.fallSide = Math.random() < 0.5 ? -1 : 1;
  }
  rise(): void {
    this.fallen = null;
    this.athlete.group.rotation.set(0, 0, 0);
    this.athlete.group.position.set(0, 0, 0);
  }

  /** Thân mờ khi máy quay áp sát; vòng dưới chân chỉ để nhận ra mình. */
  setShown(isShown: boolean, hasRing: boolean): void {
    this.athlete.group.visible = isShown;
    this.ring.visible = hasRing && this.fallen === null;
  }

  /** Dáng ăn mừng hoặc buồn lúc hết trận. */
  celebrate(
    seconds: number,
    isWinner: boolean,
    x: number,
    y: number,
    z: number,
    yaw: number,
  ): void {
    this.rise();
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.bubble.visible = false;
    this.arm.rotation.x = isWinner ? -1.1 : 0.9;
    const beat = Math.sin(seconds * 8);
    const pose: Pose = isWinner
      ? {
          ...STAND,
          y: Math.max(0, beat) * 0.22,
          rightArmSwing: -2.3 + beat * 0.2,
          rightArmBend: 0.3,
          leftArmSwing: -2.7 - beat * 0.2,
          leftArmOut: 0.5,
          leftLegBend: 0.2 + Math.max(0, beat) * 0.5,
          rightLegBend: 0.2 + Math.max(0, beat) * 0.5,
          nod: -0.2,
        }
      : { ...STAND, chest: 0.4, nod: 0.5, y: -0.03, leftArmSwing: -0.2, rightArmSwing: -0.2 };
    this.athlete.setPose(pose, 0.2);
  }

  update(stance: Stance, elapsed: number, seconds: number): void {
    const { x, y, z, yaw, pitch, vx, vz, gun, isAiming, isGrounded, roll } = stance;
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.gun = gun;
    this.holster.show(gun);
    this.recoil *= Math.exp(-elapsed * 13);
    this.flinch *= Math.exp(-elapsed * 9);
    if (this.fallen !== null) return this.collapse(elapsed);

    // Vận tốc so với hướng nhìn: đi ngang thì hông xoay theo, đi lùi thì chân bước ngược.
    const ahead = vx * Math.sin(yaw) + vz * Math.cos(yaw);
    const side = vx * Math.cos(yaw) - vz * Math.sin(yaw);
    const speed = Math.hypot(ahead, side);
    const isBack = ahead < -0.5;
    const turn =
      speed < 0.6 ? 0 : clamp(Math.atan2(isBack ? -side : side, Math.abs(ahead)), -1.1, 1.1);
    this.lean += (turn - this.lean) * Math.min(1, elapsed * 10);
    const power = clamp(speed / 7.6, 0, 1);
    this.phase += elapsed * (5 + power * 9) * (isBack ? -1 : 1) * (speed > 0.4 ? 1 : 0);

    let pose: Pose = speed > 0.4 ? runPose(this.phase, power * 0.8) : { ...STAND };
    if (speed <= 0.4) {
      pose.y = Math.sin(seconds * 2.4) * 0.008 - 0.035;
      pose.leftLegSwing = -0.22;
      pose.rightLegSwing = 0.2;
      pose.leftLegBend = pose.rightLegBend = 0.16;
    }
    pose = {
      ...pose,
      chest: 0.1 + power * 0.1,
      yaw: this.lean,
      twist: -this.lean,
      roll: 0,
      ...this.armPose(stance),
    };
    if (!isGrounded)
      pose = mixPose(
        pose,
        { leftLegSwing: -0.9, leftLegBend: 1.3, rightLegSwing: 0.1, rightLegBend: 0.8 },
        0.85,
      );
    if (this.flinch > 0.05) pose.chest -= this.flinch * 0.35;
    const isRolling = roll > 0;
    if (isRolling)
      pose = mixPose(
        pose,
        {
          chest: 0.9,
          nod: 0.6,
          leftLegSwing: -1.9,
          rightLegSwing: -1.9,
          leftLegBend: 2.1,
          rightLegBend: 2.1,
          twist: 0,
          yaw: 0,
        },
        0.9,
      );
    this.athlete.setPose(pose, 1 - Math.exp(-elapsed * (isRolling ? 30 : 18)));

    // Lộn một vòng quanh hông, theo hướng đang lao tới.
    const { group } = this.athlete;
    if (isRolling) {
      const part = 1 - roll / ROLL_TICKS;
      const spin = part * Math.PI * 2;
      const heading = Math.atan2(vx, vz) - yaw;
      group.rotation.set(0, 0, 0);
      group.position.set(0, 0, 0);
      group.rotateY(heading);
      group.rotateX(spin);
      const [dy, dz] = [0.5 - 0.62 * Math.cos(spin), -0.62 * Math.sin(spin)];
      group.position.set(Math.sin(heading) * dz, dy, Math.cos(heading) * dz);
    } else {
      group.rotation.set(0, 0, 0);
      group.position.set(0, 0, 0);
    }

    // Súng chĩa đúng theo tâm ngắm, bất kể ngực đang cúi bao nhiêu.
    const isLowered = stance.isSprinting || stance.isReloading || stance.isThrowing;
    const goal = isLowered ? 0.55 : -pitch - pose.chest;
    this.arm.rotation.x += (goal - this.arm.rotation.x) * Math.min(1, elapsed * 20);
    this.arm.rotation.y = stance.isSprinting ? 0.5 : stance.isReloading ? 0.35 : 0;
    this.holster.group.position.set(0, isAiming ? 0.1 : 0, -this.recoil * 0.12);
    this.holster.group.rotation.x = -this.recoil * 0.12;
    this.bubble.visible = stance.isShielded;
    // Khiên của chính mình bọc ngay trước mắt, vẽ đậm thì che hết đường.
    this.bubble.material.opacity = (this.ring.visible ? 0.05 : 0.16) + Math.sin(seconds * 7) * 0.04;
    this.athlete.material.emissive.set(stance.hasPower ? "#7a2cff" : "#000000");
    this.athlete.material.emissiveIntensity = stance.hasPower
      ? 0.4 + Math.sin(seconds * 9) * 0.2
      : 0;
  }

  private armPose(stance: Stance): Partial<Pose> {
    const { pitch, isReloading, isThrowing, isSprinting } = stance;
    const lift = isSprinting ? 0.35 : -pitch * 0.9;
    if (isThrowing)
      return { leftArmSwing: -2.6, leftArmBend: 0.7, rightArmSwing: -0.7, rightArmBend: 1.5 };
    return {
      rightArmSwing: -0.55 + lift * 0.8,
      rightArmOut: 0.1,
      rightArmBend: 1.45,
      leftArmSwing: (isReloading ? -0.75 : -1.05) + lift * 0.8,
      leftArmOut: -0.5,
      leftArmBend: isReloading ? 1.5 : 0.75,
    };
  }

  /** Ngã ngửa ra rồi nằm yên; hết giờ thì cảnh tự cho tan vào khói. */
  private collapse(elapsed: number): void {
    this.fallen! += elapsed;
    const part = Math.min(1, this.fallen! / DEATH_SECONDS);
    const drop = part * part;
    const { group } = this.athlete;
    group.rotation.set(-drop * 1.5, 0, this.fallSide * drop * 0.25);
    group.position.y = drop * 0.16;
    this.bubble.visible = this.ring.visible = false;
    this.athlete.material.emissive.set("#000000");
    this.athlete.setPose(
      {
        ...STAND,
        chest: -0.2,
        nod: -0.3,
        leftArmSwing: -1.2,
        leftArmOut: 1.2,
        rightArmSwing: -0.8,
        rightArmOut: 1,
        leftLegSwing: -0.5,
        leftLegBend: 0.8,
        rightLegOut: 0.3,
      },
      1 - Math.exp(-elapsed * 12),
    );
  }

  dispose(): void {
    this.athlete.dispose();
  }
}
