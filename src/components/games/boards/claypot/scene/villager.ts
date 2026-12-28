import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
  type Texture,
  TorusGeometry,
} from "three";
import { ball, box, merge, paint, round, tube } from "../../three/shapes";

export type Mood = "idle" | "call" | "cheer" | "sad";
/** Bị bột hay nước đổ lên người. */
export type Coat = "flour" | "water" | null;

const SKIN = "#f3c49c";
const HAIR = "#3b2a2e";
const CLOTH = "#d81f2a";
const HEAD_Y = 1.5;
/** Góc gậy: vác vai, vung hết cỡ ra sau, chạm niêu, đập hụt xuống đất. */
const STICK = { rest: -0.35, back: 0.75, pot: -1.05, ground: -2.15 };

/** Một nhân vật trong hội: thân chibi áo màu ghế, đầu là hình đại diện, quay mặt về −z. */
export class Villager {
  readonly group = new Group();
  private readonly body = new Group();
  private readonly legs = [new Group(), new Group()];
  private readonly arms = [new Group(), new Group()];
  private readonly swing = new Group();
  private readonly head = new Group();
  private readonly blindfold = new Group();
  private readonly tails: Mesh[] = [];
  private readonly face: MeshLambertMaterial;
  private readonly tinted: MeshLambertMaterial[] = [];
  private stride = 0;
  private stickAngle = STICK.rest;
  private coat: Coat = null;

  constructor(color: string) {
    const lambert = (options: ConstructorParameters<typeof MeshLambertMaterial>[0]) => {
      const material = new MeshLambertMaterial(options);
      this.tinted.push(material);
      return material;
    };
    const paintJob = lambert({ vertexColors: true });
    const add = (parent: Group, parts: ReturnType<typeof box>[]) => {
      const mesh = new Mesh(merge(parts), paintJob);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Áo tứ thân xoè, thắt lưng lụa, viền cổ.
    add(this.body, [
      tube(0.2, 0.4, 0.72, color, 14).translate(0, 0.74, 0),
      tube(0.405, 0.42, 0.07, "#ffe9b8", 14).translate(0, 0.41, 0),
      tube(0.275, 0.295, 0.11, "#f7b500", 14).translate(0, 0.78, 0),
      box(0.09, 0.34, 0.03, "#f7b500").rotateX(-0.2).translate(0.12, 0.58, -0.37),
      tube(0.13, 0.21, 0.08, "#ffe9b8", 12).translate(0, 1.06, 0),
    ]);
    this.legs.forEach((leg, index) => {
      leg.position.set(index ? 0.15 : -0.15, 0.42, 0);
      add(leg, [
        tube(0.095, 0.11, 0.36, "#2f2a3a", 8).translate(0, -0.17, 0),
        box(0.19, 0.1, 0.31, "#7a3f22").translate(0, -0.37, -0.05),
      ]);
    });
    this.arms.forEach((arm, index) => {
      const side = index ? 1 : -1;
      arm.position.set(side * 0.25, 1.05, 0);
      add(arm, [
        tube(0.075, 0.1, 0.42, color, 8).translate(0, -0.2, 0),
        round(0.085, SKIN, 10).translate(0, -0.45, 0),
      ]);
    });
    // Hai tay ôm gậy, xoay quanh ngực.
    this.swing.position.set(0, 1, -0.08);
    add(this.swing, [
      tube(0.05, 0.042, 1.5, "#c89a4a", 9).translate(0, 0.8, 0),
      ...[0.35, 0.8, 1.25].map((y) => tube(0.056, 0.056, 0.035, "#8f6a2c", 9).translate(0, y, 0)),
      box(0.03, 0.4, 0.02, CLOTH).translate(0.07, 1.3, 0.03),
      tube(0.115, 0.115, 0.07, CLOTH, 9).translate(0, 1.5, 0),
      ...[-1, 1].flatMap((side) => [
        tube(0.07, 0.095, 0.4, color, 8)
          .translate(0, 0.2, 0)
          .rotateZ(side * -0.62)
          .translate(side * 0.25, -0.12, 0.02),
        round(0.09, SKIN, 10).translate(side * 0.02, 0.2 + side * 0.06, 0),
      ]),
    ]);

    // Đầu tròn: nửa trước là hình đại diện viền màu ghế, nửa sau là tóc búi.
    this.head.position.y = HEAD_Y;
    add(this.head, [
      paint(new CylinderGeometry(0.45, 0.45, 0.14, 32).rotateX(Math.PI / 2), color).translate(
        0,
        0,
        -0.07,
      ),
      paint(new TorusGeometry(0.435, 0.055, 10, 36), color).translate(0, 0, -0.13),
      paint(new SphereGeometry(0.45, 24, 16, 0, Math.PI), HAIR).scale(1, 1, 0.8),
      round(0.17, HAIR, 14).translate(0, 0.42, 0.14),
      paint(new TorusGeometry(0.12, 0.035, 8, 16), "#f7b500")
        .rotateX(1.2)
        .translate(0, 0.34, 0.12),
    ]);
    this.face = new MeshLambertMaterial({ color: "#ffffff" });
    const front = new Mesh(
      new CylinderGeometry(0.435, 0.435, 0.01, 36).rotateY(-Math.PI / 2).rotateX(-Math.PI / 2),
      this.face,
    );
    front.position.z = -0.142;
    this.head.add(front);

    // Khăn điều quấn quanh đầu, thắt nút sau gáy.
    add(this.blindfold, [
      tube(0.462, 0.462, 0.2, CLOTH, 28).scale(1, 1, 0.82),
      tube(0.468, 0.468, 0.028, "#ff5a55", 28).scale(1, 1, 0.82).translate(0, 0.06, 0),
      ball(0.085, "#b3141f", 1).translate(0, 0, 0.4),
      ...[-1, 1].map((side) =>
        ball(0.09, CLOTH, 1)
          .scale(1.5, 0.8, 0.5)
          .rotateZ(side * 0.5)
          .translate(side * 0.13, 0.03, 0.4),
      ),
    ]);
    for (const side of [-1, 1]) {
      const tail = add(this.blindfold, [
        box(0.13, 0.46, 0.025, side > 0 ? CLOTH : "#b3141f").translate(0, -0.23, 0),
      ]);
      tail.position.set(side * 0.06, -0.03, 0.4);
      this.tails.push(tail);
    }
    this.blindfold.position.y = 0.1;
    this.head.add(this.blindfold);
    this.body.add(this.head, this.swing, ...this.arms);
    this.group.add(this.body, ...this.legs);

    const shade = new Mesh(
      new CylinderGeometry(0.46, 0.46, 0.01, 24),
      new MeshBasicMaterial({ color: "#2a1010", transparent: true, opacity: 0.28 }),
    );
    shade.position.y = 0.035;
    this.group.add(shade);
    this.setRole(false);
  }

  setFace(texture: Texture): void {
    this.face.map = texture;
    // Tự sáng một phần để nhận ra ai dù đứng ngược nắng.
    this.face.emissiveMap = texture;
    this.face.emissive.set("#ffffff");
    this.face.emissiveIntensity = 0.4;
    this.face.needsUpdate = true;
  }

  setRole(isStriker: boolean, isBlindfolded = isStriker): void {
    this.swing.visible = isStriker;
    for (const arm of this.arms) arm.visible = !isStriker;
    this.blindfold.visible = isBlindfolded;
  }

  setCoat(coat: Coat): void {
    if (coat === this.coat) return;
    this.coat = coat;
    for (const material of this.tinted) {
      material.emissive.set(coat === "flour" ? "#ffffff" : coat === "water" ? "#2a63b8" : "#000");
      material.emissiveIntensity = coat === "flour" ? 0.62 : 0.4;
    }
    this.face.emissiveIntensity = coat === "flour" ? 1 : 0.4;
  }

  /** Bị loá bột hay ướt thì vẫn đứng đó; `swing` từ 0 tới 1 là một cú đập, `null` là đang vác gậy. */
  update(
    seconds: number,
    elapsed: number,
    {
      speed = 0,
      mood = "idle",
      swing = null,
      hasHit = false,
      beat = 0,
      dizzy = 0,
    }: {
      speed?: number;
      mood?: Mood;
      swing?: number | null;
      hasHit?: boolean;
      beat?: number;
      dizzy?: number;
    },
  ): void {
    const ease = (rate: number) => 1 - Math.exp(-rate * elapsed);
    this.stride += speed * elapsed * 4.6;
    const step = Math.sin(this.stride) * Math.min(1, Math.abs(speed) / 1.2);
    this.legs[0]!.rotation.x = step * 0.75;
    this.legs[1]!.rotation.x = -step * 0.75;
    const breath = Math.sin(seconds * 2.4 + beat) * 0.014;
    const hop =
      mood === "cheer"
        ? Math.abs(Math.sin(seconds * 7 + beat)) * 0.42
        : mood === "call"
          ? Math.abs(Math.sin(seconds * 10)) * 0.16
          : 0;
    this.group.position.y = hop;
    this.body.position.y = breath + Math.abs(step) * 0.05;
    this.body.rotation.z = step * 0.05 + Math.sin(seconds * 6) * dizzy * 0.22;
    this.body.rotation.x = mood === "sad" ? -0.16 : speed * -0.05;
    this.head.rotation.z =
      Math.sin(seconds * 5 + 1) * dizzy * 0.3 +
      (mood === "cheer" ? Math.sin(seconds * 7) * 0.12 : 0);
    this.head.rotation.x = mood === "sad" ? -0.35 : 0;

    const lift = mood === "cheer" ? 2.75 : mood === "call" ? 2.3 : mood === "sad" ? 0.12 : 0.3;
    this.arms.forEach((arm, index) => {
      const side = index ? 1 : -1;
      const wave = mood === "cheer" || mood === "call" ? Math.sin(seconds * 13 + index) * 0.25 : 0;
      const wanted = side * (lift + wave);
      arm.rotation.z += (wanted - arm.rotation.z) * ease(14);
      arm.rotation.x = step * (index ? 0.5 : -0.5);
    });

    if (swing === null) {
      this.stickAngle += (STICK.rest + step * 0.06 - this.stickAngle) * ease(8);
    } else {
      // Kéo gậy ra sau rồi giáng xuống.
      const end = hasHit ? STICK.pot : STICK.ground;
      this.stickAngle =
        swing < 0.5
          ? STICK.rest + (STICK.back - STICK.rest) * Math.sin(swing * Math.PI)
          : STICK.back + (end - STICK.back) * Math.min(1, (swing - 0.5) * 2) ** 2;
    }
    this.swing.rotation.x = this.stickAngle;
    this.tails.forEach((tail, index) => {
      tail.rotation.x =
        0.25 + Math.min(1.1, Math.abs(speed) * 0.4) + Math.sin(seconds * 4 + index * 2) * 0.12;
      tail.rotation.z = (index ? 0.22 : -0.22) + Math.sin(seconds * 3 + index) * 0.08;
    });
  }
}
