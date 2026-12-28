import {
  Color,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Quaternion,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  Euler,
} from "three";
import type { PotKind } from "@/games/claypot/yard";
import { ball, box, merge, paint, tube } from "../../three/shapes";
import { canvasTexture } from "../../three/kit";
import { ROPE_HEIGHT } from "./village";

export const POT_Y = 1.78;

const ICONS: Record<PotKind, (ctx: CanvasRenderingContext2D) => void> = {
  gold: (ctx) => {
    ctx.fillStyle = "#f3b21a";
    ctx.strokeStyle = "#9a5a08";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#9a5a08";
    ctx.fillRect(53, 53, 22, 22);
  },
  candy: (ctx) => {
    ctx.fillStyle = "#ff5f9a";
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(64 + side * 18, 64);
      ctx.lineTo(64 + side * 44, 44);
      ctx.lineTo(64 + side * 44, 84);
    }
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 64, 24, 0, 7);
    ctx.fillStyle = "#ff3d7f";
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 12, 0.4, 4.4);
    ctx.stroke();
  },
  flour: (ctx) => {
    ctx.fillStyle = "#cfd3dc";
    ctx.strokeStyle = "#767d8c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(46, 72, 17, 1.4, 4.9);
    ctx.arc(64, 54, 21, 3.4, 6.1);
    ctx.arc(84, 72, 17, 4.6, 7.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  water: (ctx) => {
    ctx.fillStyle = "#2f8fe8";
    ctx.beginPath();
    ctx.moveTo(64, 24);
    ctx.bezierCurveTo(98, 66, 92, 100, 64, 100);
    ctx.bezierCurveTo(36, 100, 30, 66, 64, 24);
    ctx.fill();
    ctx.strokeStyle = "#ffffffcc";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(62, 74, 15, 1.8, 3.2);
    ctx.stroke();
  },
};

function iconSprite(kind: PotKind): Sprite {
  const isGood = kind === "gold" || kind === "candy";
  const map = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = "#fffdf4";
    ctx.strokeStyle = isGood ? "#1f9d61" : "#c9302c";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, 7);
    ctx.fill();
    ctx.stroke();
    ICONS[kind](ctx);
  });
  const sprite = new Sprite(new SpriteMaterial({ map, depthWrite: false, fog: false }));
  sprite.scale.setScalar(0.66);
  sprite.position.set(0, POT_Y + 0.9, 0.16);
  sprite.renderOrder = 4;
  return sprite;
}

/** Niêu đất nung: thân bầu, miệng loe, dán giấy điều, treo bằng quang thừng. */
export class HangingPot {
  readonly group = new Group();
  private readonly hanger = new Group();
  private readonly pot: Mesh;
  private readonly icon: Sprite | null;

  constructor(kind: PotKind | null, index: number) {
    const outline = [
      [0, -0.4],
      [0.2, -0.38],
      [0.37, -0.22],
      [0.43, -0.02],
      [0.38, 0.18],
      [0.25, 0.29],
      [0.23, 0.35],
      [0.31, 0.42],
      [0.27, 0.43],
      [0.17, 0.33],
      [0, 0.32],
    ].map(([x, y]) => new Vector2(x, y));
    const clay = ["#b8613a", "#a9552f", "#c26c41"][index % 3]!;
    const parts = [
      paint(new LatheGeometry(outline, 26), clay),
      paint(
        new LatheGeometry(
          [new Vector2(0.435, -0.05), new Vector2(0.445, 0), new Vector2(0.43, 0.05)],
          26,
        ),
        "#e8b98a",
      ),
      box(0.27, 0.27, 0.02, "#d81f2a")
        .rotateZ(Math.PI / 4)
        .translate(0, -0.02, 0.44),
      box(0.13, 0.13, 0.02, "#ffd257")
        .rotateZ(Math.PI / 4)
        .translate(0, -0.02, 0.452),
      tube(0.32, 0.32, 0.05, "#d9c08a", 20).translate(0, 0.36, 0),
    ];
    this.pot = new Mesh(merge(parts), new MeshPhongMaterial({ vertexColors: true, shininess: 22 }));
    this.pot.position.y = POT_Y - ROPE_HEIGHT;
    this.pot.castShadow = true;
    const length = ROPE_HEIGHT - POT_Y - 0.36;
    const ropes = new Mesh(
      merge([
        tube(0.018, 0.018, length - 0.45, "#e6d19c", 5).translate(0, -(length - 0.45) / 2, 0),
        ...[0, 1, 2].map((side) =>
          tube(0.012, 0.012, 0.56, "#e6d19c", 4)
            .rotateZ(0.6)
            .translate(0.15, -length + 0.22, 0)
            .rotateY((side / 3) * Math.PI * 2),
        ),
      ]),
      new MeshLambertMaterial({ vertexColors: true }),
    );
    this.icon = kind && iconSprite(kind);
    if (this.icon) this.icon.position.y -= ROPE_HEIGHT;
    this.hanger.position.y = ROPE_HEIGHT;
    this.hanger.add(this.pot, ropes);
    if (this.icon) this.hanger.add(this.icon);
    this.group.add(this.hanger);
  }

  update(x: number, seconds: number, index: number, drift: number, isBroken: boolean): void {
    this.group.position.x = x;
    this.hanger.rotation.z = drift + Math.sin(seconds * 1.1 + index) * 0.018;
    this.pot.visible = !isBroken;
    if (this.icon) this.icon.visible = !isBroken;
  }
}

type Piece = { at: Vector3; velocity: Vector3; turn: Euler; spin: Vector3; size: number };
const GRAVITY = 11;

/** Mảnh niêu và quà văng ra: rơi, nảy, nằm lại trên sân. */
export class Debris {
  readonly group = new Group();
  private readonly kinds: { mesh: InstancedMesh; pieces: Piece[] }[];

  constructor() {
    const make = (parts: Parameters<typeof merge>[0], count: number, tints: string[]) => {
      const mesh = new InstancedMesh(
        merge(parts),
        new MeshPhongMaterial({ vertexColors: true, shininess: 60 }),
        count,
      );
      for (let i = 0; i < count; i++) mesh.setColorAt(i, new Color(tints[i % tints.length]));
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { mesh, pieces: [] as Piece[] };
    };
    this.kinds = [
      make(
        [
          box(0.26, 0.2, 0.05, "#ffffff").rotateZ(0.5),
          box(0.14, 0.2, 0.05, "#ffffff").translate(0.09, 0.05, 0),
        ],
        22,
        ["#b8613a", "#a9552f", "#d28a5c"],
      ),
      make([tube(0.13, 0.13, 0.035, "#ffffff", 16), box(0.08, 0.045, 0.08, "#8a5a10")], 36, [
        "#ffcb2e",
        "#ffdd66",
      ]),
      make(
        [
          ball(0.09, "#ffffff", 2),
          tube(0.075, 0.01, 0.1, "#ffffff", 6)
            .rotateZ(Math.PI / 2)
            .translate(-0.12, 0, 0),
          tube(0.01, 0.075, 0.1, "#ffffff", 6)
            .rotateZ(Math.PI / 2)
            .translate(0.12, 0, 0),
        ],
        36,
        ["#ff4d8d", "#46c6ff", "#ffd23c", "#6fe08a", "#b57bff"],
      ),
    ];
  }

  clear(): void {
    for (const kind of this.kinds) {
      kind.pieces.length = 0;
      kind.mesh.count = 0;
    }
  }

  burst([x, y, z]: [number, number, number], kind: PotKind, heading: number): void {
    const push = [Math.sin(heading) * 1.8, -Math.cos(heading) * 1.8] as const;
    const throwOut = (index: number, count: number, force: number, lift: number) => {
      const { pieces } = this.kinds[index]!;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = force * (0.35 + Math.random());
        pieces.push({
          at: new Vector3(
            x + Math.cos(angle) * 0.2,
            y + Math.random() * 0.3,
            z + Math.sin(angle) * 0.2,
          ),
          velocity: new Vector3(
            Math.cos(angle) * speed + push[0],
            lift * Math.random(),
            Math.sin(angle) * speed + push[1],
          ),
          turn: new Euler(Math.random() * 6, Math.random() * 6, 0),
          spin: new Vector3(
            (Math.random() - 0.5) * 16,
            (Math.random() - 0.5) * 16,
            (Math.random() - 0.5) * 16,
          ),
          size: 0.75 + Math.random() * 0.6,
        });
      }
    };
    throwOut(0, 22, 2, 3);
    if (kind === "gold") throwOut(1, 36, 1.7, 6.5);
    if (kind === "candy") throwOut(2, 36, 1.8, 5.5);
  }

  private readonly matrix = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly scale = new Vector3();

  update(elapsed: number): void {
    for (const { mesh, pieces } of this.kinds) {
      if (pieces.length === 0) continue;
      pieces.forEach((piece, index) => {
        const { at, velocity, turn, spin, size } = piece;
        velocity.y -= GRAVITY * elapsed;
        at.addScaledVector(velocity, elapsed);
        if (at.y < 0.08) {
          at.y = 0.08;
          velocity.set(
            velocity.x * 0.55,
            Math.abs(velocity.y) > 0.9 ? -velocity.y * 0.38 : 0,
            velocity.z * 0.55,
          );
          spin.multiplyScalar(0.45);
        }
        turn.x += spin.x * elapsed;
        turn.y += spin.y * elapsed;
        turn.z += spin.z * elapsed;
        this.matrix.compose(at, this.quaternion.setFromEuler(turn), this.scale.setScalar(size));
        mesh.setMatrixAt(index, this.matrix);
      });
      mesh.count = pieces.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
