import {
  Bone,
  type BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  PlaneGeometry,
  Skeleton,
  SkinnedMesh,
  type Texture,
  TorusGeometry,
  Uint16BufferAttribute,
  Float32BufferAttribute,
} from "three";
import { ball, box, merge, paint, round, tube } from "./shapes";

/**
 * Góc các khớp, tính bằng radian. Tay và chân: `Swing` âm là đưa ra trước, `Out` dương là dang ra
 * ngoài; `Bend` dương là gập khuỷu hoặc gập gối.
 */
export type Pose = {
  y: number;
  pitch: number;
  roll: number;
  yaw: number;
  chest: number;
  twist: number;
  nod: number;
  look: number;
  leftArmSwing: number;
  leftArmOut: number;
  leftArmBend: number;
  rightArmSwing: number;
  rightArmOut: number;
  rightArmBend: number;
  leftLegSwing: number;
  leftLegOut: number;
  leftLegBend: number;
  rightLegSwing: number;
  rightLegOut: number;
  rightLegBend: number;
};

export const STAND: Pose = {
  y: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  chest: 0.06,
  twist: 0,
  nod: 0,
  look: 0,
  leftArmSwing: 0,
  leftArmOut: 0.16,
  leftArmBend: 0.25,
  rightArmSwing: 0,
  rightArmOut: 0.16,
  rightArmBend: 0.25,
  leftLegSwing: 0,
  leftLegOut: 0.05,
  leftLegBend: 0.04,
  rightLegSwing: 0,
  rightLegOut: 0.05,
  rightLegBend: 0.04,
};
const JOINTS = Object.keys(STAND) as (keyof Pose)[];

/** Dáng chạy: `phase` là bước chân đang tới đâu, `power` từ 0 (đi bộ) tới 1 (nước rút). */
export function runPose(phase: number, power: number): Pose {
  const [sin, cos] = [Math.sin(phase), Math.cos(phase)];
  const reach = 0.35 + power * 0.75;
  // Chân đưa về trước thì gập gối, chân đạp ra sau thì duỗi.
  const knee = (side: number) => 0.18 + Math.max(0, side) * (0.6 + power * 1.1);
  return {
    ...STAND,
    y: Math.abs(cos) * 0.05 * (0.5 + power) - 0.03,
    chest: 0.08 + power * 0.24,
    nod: -power * 0.14,
    twist: sin * 0.16 * (0.5 + power),
    roll: sin * 0.03,
    leftLegSwing: -sin * reach - power * 0.12,
    rightLegSwing: sin * reach - power * 0.12,
    leftLegBend: knee(cos),
    rightLegBend: knee(-cos),
    leftArmSwing: sin * reach * 0.95,
    rightArmSwing: -sin * reach * 0.95,
    leftArmOut: 0.14,
    rightArmOut: 0.14,
    leftArmBend: 0.6 + power * 0.95,
    rightArmBend: 0.6 + power * 0.95,
  };
}

export const mixPose = (from: Pose, to: Partial<Pose>, part: number): Pose => {
  const mixed = { ...from };
  for (const joint of JOINTS) {
    const goal = to[joint];
    if (goal !== undefined) mixed[joint] = from[joint] + (goal - from[joint]) * part;
  }
  return mixed;
};

/** Diễn theo mốc: mỗi mốc là [lúc, dáng], `part` từ 0 tới 1. */
export function playPose(part: number, marks: readonly (readonly [number, Pose])[]): Pose {
  const next = marks.findIndex(([at]) => at >= part);
  if (next < 0) return marks.at(-1)![1];
  if (next === 0) return marks[0]![1];
  const [from, before] = marks[next - 1]!;
  const [to, after] = marks[next]!;
  const share = (part - from) / (to - from);
  return mixPose(before, after, share * share * (3 - 2 * share));
}

export type Hair = "short" | "spiky" | "bun" | "ponytail" | "bald" | "band";
export const HAIRS: readonly Hair[] = ["short", "spiky", "ponytail", "band", "bun", "bald"];
export type Kit = {
  shirt: string;
  trim: string;
  shorts: string;
  socks: string;
  shoes: string;
  skin: string;
  hairColor: string;
  hair: Hair;
  gloves?: string;
  /** Quần dài: màu phần chân dưới quần đùi, bỏ trống thì để lộ da. */
  legs?: string;
};

const HIP = 0.92;
const CHEST = 1.02;
const NECK = 1.52;
const SHOULDER = 1.42;
const THIGH = 0.42;
const UPPER_ARM = 0.27;

const BONES = [
  "hips",
  "chest",
  "head",
  "leftArm",
  "leftFore",
  "rightArm",
  "rightFore",
  "leftLeg",
  "leftShin",
  "rightLeg",
  "rightShin",
] as const;
type BoneName = (typeof BONES)[number];

/** Gắn cả khối vào một xương: khớp cứng, đủ đẹp với nhân vật tối giản mà chỉ tốn một lần vẽ. */
function pin(geometry: BufferGeometry, bone: BoneName): BufferGeometry {
  const count = geometry.getAttribute("position").count;
  const index = BONES.indexOf(bone);
  const indices = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    indices[i * 4] = index;
    weights[i * 4] = 1;
  }
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  return geometry;
}

function hairParts(hair: Hair, color: string, trim: string): BufferGeometry[] {
  const cap = () => round(0.186, color, 18).scale(1, 0.92, 1.02).translate(0, 1.71, -0.028);
  if (hair === "bald") return [];
  const parts = [cap()];
  if (hair === "spiky")
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      parts.push(
        tube(0.005, 0.055, 0.14, color, 5)
          .rotateX(Math.sin(angle) * 0.7)
          .rotateZ(-Math.cos(angle) * 0.7)
          .translate(Math.cos(angle) * 0.09, 1.88, Math.sin(angle) * 0.09 - 0.02),
      );
    }
  if (hair === "bun") parts.push(ball(0.09, color, 2).translate(0, 1.86, -0.12));
  if (hair === "ponytail")
    parts.push(
      ball(0.055, trim, 1).translate(0, 1.76, -0.2),
      tube(0.055, 0.015, 0.3, color, 8).rotateX(0.45).translate(0, 1.61, -0.28),
    );
  if (hair === "band")
    parts.push(tube(0.188, 0.188, 0.045, trim, 20).rotateX(-0.12).translate(0, 1.735, -0.005));
  return parts;
}

function bodyGeometry(kit: Kit): BufferGeometry {
  const { shirt, trim, shorts, socks, shoes, skin, legs = skin } = kit;
  const parts: BufferGeometry[] = [];
  const add = (bone: BoneName, ...geometries: BufferGeometry[]) =>
    parts.push(...geometries.map((geometry) => pin(geometry, bone)));

  add(
    "hips",
    tube(0.165, 0.19, 0.2, shorts, 14)
      .scale(1, 1, 0.78)
      .translate(0, HIP + 0.02, 0),
  );
  add(
    "chest",
    tube(0.225, 0.17, 0.4, shirt, 16).scale(1, 1, 0.66).translate(0, 1.22, 0),
    round(0.225, shirt, 16).scale(1, 0.42, 0.66).translate(0, 1.42, 0),
    tube(0.176, 0.176, 0.03, trim, 16).scale(1, 1, 0.68).translate(0, 1.035, 0),
    paint(new TorusGeometry(0.075, 0.022, 6, 14), trim)
      .rotateX(Math.PI / 2)
      .translate(0, 1.495, 0),
    tube(0.062, 0.068, 0.12, skin, 10).translate(0, 1.53, 0),
  );
  add(
    "head",
    round(0.175, skin, 20).scale(0.96, 1.06, 1).translate(0, 1.68, 0),
    ...[-1, 1].flatMap((side) => [
      ball(0.034, skin, 1).translate(side * 0.17, 1.66, -0.005),
      ball(0.028, "#ffffff", 2)
        .scale(1, 1.25, 0.5)
        .translate(side * 0.063, 1.69, 0.158),
      ball(0.017, "#21161a", 2)
        .scale(1, 1.25, 0.6)
        .translate(side * 0.06, 1.69, 0.171),
      box(0.055, 0.013, 0.015, "#2b1c1c")
        .rotateZ(side * -0.12)
        .translate(side * 0.063, 1.742, 0.158),
    ]),
    ball(0.026, skin, 1).translate(0, 1.655, 0.178),
    box(0.062, 0.014, 0.012, "#a8443f").translate(0, 1.6, 0.156),
    ...hairParts(kit.hair, kit.hairColor, trim),
  );
  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? 1 : -1;
    const x = sign * 0.235;
    add(
      `${side}Arm`,
      round(0.078, shirt, 12).translate(x, SHOULDER, 0),
      tube(0.074, 0.07, 0.15, shirt, 10).translate(x, SHOULDER - 0.08, 0),
      tube(0.072, 0.072, 0.022, trim, 10).translate(x, SHOULDER - 0.155, 0),
      tube(0.046, 0.042, 0.16, skin, 9).translate(x, SHOULDER - 0.21, 0),
      ball(0.044, skin, 1).translate(x, SHOULDER - UPPER_ARM, 0),
    );
    add(
      `${side}Fore`,
      tube(0.042, 0.032, 0.22, skin, 9).translate(x, SHOULDER - UPPER_ARM - 0.11, 0),
      ball(kit.gloves ? 0.068 : 0.046, kit.gloves ?? skin, 2).translate(
        x,
        SHOULDER - UPPER_ARM - 0.25,
        0,
      ),
    );
    const legX = sign * 0.095;
    add(
      `${side}Leg`,
      tube(0.098, 0.108, 0.24, shorts, 12).translate(legX, HIP - 0.13, 0),
      tube(0.07, 0.055, 0.24, legs, 10).translate(legX, HIP - 0.31, 0),
      ball(0.056, legs, 1).translate(legX, HIP - THIGH, 0),
    );
    add(
      `${side}Shin`,
      tube(0.057, 0.062, 0.12, legs, 10).translate(legX, HIP - THIGH - 0.06, 0),
      tube(0.064, 0.044, 0.28, socks, 10).translate(legX, HIP - THIGH - 0.24, 0),
      tube(0.067, 0.067, 0.03, trim, 10).translate(legX, HIP - THIGH - 0.11, 0),
      box(0.086, 0.07, 0.24, shoes).translate(legX, 0.045, 0.045),
      box(0.09, 0.02, 0.25, "#f4f4f4").translate(legX, 0.01, 0.045),
    );
  }
  return merge(parts);
}

/** Vận động viên có khớp, mặt nhìn về +z. Mỗi game tự đưa dáng vào `setPose`. */
export class Athlete {
  readonly group = new Group();
  /** Điểm giữa bàn tay phải, để gắn vợt. */
  readonly hand = new Group();
  readonly material = new MeshLambertMaterial({ vertexColors: true });
  private readonly bones: Record<BoneName, Bone>;
  private readonly skeleton: Skeleton;
  private pose: Pose = STAND;

  constructor(kit: Kit) {
    const at: Record<BoneName, [BoneName | null, number, number]> = {
      hips: [null, 0, HIP],
      chest: ["hips", 0, CHEST],
      head: ["chest", 0, NECK],
      leftArm: ["chest", 0.235, SHOULDER],
      leftFore: ["leftArm", 0.235, SHOULDER - UPPER_ARM],
      rightArm: ["chest", -0.235, SHOULDER],
      rightFore: ["rightArm", -0.235, SHOULDER - UPPER_ARM],
      leftLeg: ["hips", 0.095, HIP],
      leftShin: ["leftLeg", 0.095, HIP - THIGH],
      rightLeg: ["hips", -0.095, HIP],
      rightShin: ["rightLeg", -0.095, HIP - THIGH],
    };
    const bones = {} as Record<BoneName, Bone>;
    for (const name of BONES) {
      const [parent, x, y] = at[name];
      const bone = new Bone();
      const [px, py] = parent ? [at[parent][1], at[parent][2]] : [0, 0];
      bone.position.set(x - px, y - py, 0);
      if (parent) bones[parent].add(bone);
      bones[name] = bone;
    }
    this.bones = bones;
    const mesh = new SkinnedMesh(bodyGeometry(kit), this.material);
    mesh.add(bones.hips);
    this.skeleton = new Skeleton(BONES.map((name) => bones[name]));
    mesh.bind(this.skeleton);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.hand.position.set(0, -0.25, 0);
    bones.rightFore.add(this.hand);
  }

  /** Dán số áo sau lưng. */
  setNumber(texture: Texture): void {
    const plate = new Mesh(
      new PlaneGeometry(0.25, 0.25),
      new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    plate.rotation.y = Math.PI;
    plate.position.set(0, 0.24, -0.152);
    this.bones.chest.add(plate);
  }

  /** Gắn thêm đồ vào một xương. Vật vẫn đặt theo toạ độ lúc đứng thẳng, gốc ở giữa hai bàn chân. */
  attach(name: "chest" | "head", item: Object3D): void {
    const holder = new Group();
    holder.position.set(0, name === "chest" ? -CHEST : -NECK, 0);
    holder.add(item);
    this.bones[name].add(holder);
  }

  /** `ease` từ 0 tới 1: phần dịch về dáng mới ở khung hình này. */
  setPose(goal: Pose, ease = 1): void {
    this.pose = mixPose(this.pose, goal, ease);
    const { pose, bones } = this;
    bones.hips.position.y = HIP + pose.y;
    bones.hips.rotation.set(pose.pitch, pose.yaw, pose.roll);
    bones.chest.rotation.set(pose.chest, pose.twist, 0);
    bones.head.rotation.set(pose.nod - pose.chest * 0.6, pose.look - pose.twist * 0.7, 0);
    bones.leftArm.rotation.set(pose.leftArmSwing, 0, pose.leftArmOut);
    bones.rightArm.rotation.set(pose.rightArmSwing, 0, -pose.rightArmOut);
    bones.leftFore.rotation.x = -pose.leftArmBend;
    bones.rightFore.rotation.x = -pose.rightArmBend;
    bones.leftLeg.rotation.set(pose.leftLegSwing, 0, pose.leftLegOut);
    bones.rightLeg.rotation.set(pose.rightLegSwing, 0, -pose.rightLegOut);
    bones.leftShin.rotation.x = pose.leftLegBend;
    bones.rightShin.rotation.x = pose.rightLegBend;
  }

  dispose(): void {
    this.skeleton.dispose();
  }
}
