import {
  type BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
} from "three";
import {
  DOUBLES_HALF,
  DOUBLES_LONG_LINE,
  HALF_LENGTH,
  NET_HEIGHT,
  POST,
  SHORT_LINE,
  SINGLES_HALF,
} from "@/games/badminton/court";
import { seededRng } from "@/games/rng";
import { canvasTexture } from "../../three/kit";
import { merge, round, tube } from "../../three/shapes";

/** Thảm rộng hơn vạch để chạy cứu cầu. */
export const MAT = { x: HALF_LENGTH + 2.2, z: DOUBLES_HALF + 1.7 };

/** Thảm sân: nền hai màu, vạch trắng chuẩn sân cầu lông; đánh đơn thì làn ngoài tối đi. */
export function createMat(inner: string, outer: string, isDoubles: boolean): Mesh {
  const scale = 90;
  const rng = seededRng(3);
  const map = canvasTexture(MAT.x * 2 * scale, MAT.z * 2 * scale, (ctx, width, height) => {
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, width, height);
    ctx.setTransform(scale, 0, 0, scale, width / 2, height / 2);
    ctx.fillStyle = inner;
    ctx.fillRect(-HALF_LENGTH, -DOUBLES_HALF, HALF_LENGTH * 2, DOUBLES_HALF * 2);
    if (!isDoubles) {
      ctx.fillStyle = "rgb(0 0 0 / 0.16)";
      for (const side of [-1, 1])
        ctx.fillRect(
          -HALF_LENGTH,
          side > 0 ? SINGLES_HALF : -DOUBLES_HALF,
          HALF_LENGTH * 2,
          DOUBLES_HALF - SINGLES_HALF,
        );
    }
    for (let i = 0; i < 9_000; i++) {
      ctx.fillStyle = rng() < 0.5 ? "rgb(255 255 255 / 0.05)" : "rgb(0 0 0 / 0.06)";
      ctx.fillRect((rng() * 2 - 1) * MAT.x, (rng() * 2 - 1) * MAT.z, 0.05, 0.02);
    }
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 0.05;
    const line = (x1: number, z1: number, x2: number, z2: number) => {
      ctx.beginPath();
      ctx.moveTo(x1, z1);
      ctx.lineTo(x2, z2);
      ctx.stroke();
    };
    ctx.strokeRect(-HALF_LENGTH, -DOUBLES_HALF, HALF_LENGTH * 2, DOUBLES_HALF * 2);
    for (const side of [-1, 1]) {
      line(-HALF_LENGTH, side * SINGLES_HALF, HALF_LENGTH, side * SINGLES_HALF);
      line(side * SHORT_LINE, -DOUBLES_HALF, side * SHORT_LINE, DOUBLES_HALF);
      line(side * DOUBLES_LONG_LINE, -DOUBLES_HALF, side * DOUBLES_LONG_LINE, DOUBLES_HALF);
      line(side * SHORT_LINE, 0, side * HALF_LENGTH, 0);
    }
  });
  const mat = new Mesh(
    new PlaneGeometry(MAT.x * 2, MAT.z * 2).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ map }),
  );
  mat.position.y = 0.01;
  mat.receiveShadow = true;
  return mat;
}

const NET_DEPTH = 0.76;
const COLUMNS = 40;

/** Lưới có cột, mép trắng, rung lên khi cầu chạm vào. */
export class Net {
  readonly group = new Group();
  private readonly cloth: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly tape: Mesh<BufferGeometry, MeshLambertMaterial>;
  private punch = { z: 0, power: 0, age: 9 };

  constructor() {
    const posts = new Mesh(
      merge(
        [-1, 1].flatMap((side) => [
          tube(0.035, 0.035, NET_HEIGHT, "#e8ecf2", 10).translate(0, NET_HEIGHT / 2, side * POST),
          tube(0.2, 0.26, 0.09, "#2a2f3a", 14).translate(0, 0.045, side * POST),
          round(0.045, "#d8262c", 10).translate(0, NET_HEIGHT, side * POST),
        ]),
      ),
      new MeshLambertMaterial({ vertexColors: true }),
    );
    posts.castShadow = true;
    const map = canvasTexture(32, 32, (ctx) => {
      ctx.strokeStyle = "#1c1410";
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, 32, 32);
    });
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(76, 9);
    const plane = (height: number, y: number) =>
      new PlaneGeometry(POST * 2, height, COLUMNS, 1).rotateY(Math.PI / 2).translate(0, y, 0);
    this.cloth = new Mesh(
      plane(NET_DEPTH, NET_HEIGHT - NET_DEPTH / 2),
      new MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0.85,
        side: DoubleSide,
        depthWrite: false,
      }),
    );
    this.tape = new Mesh(
      plane(0.075, NET_HEIGHT - 0.035),
      new MeshLambertMaterial({ color: "#ffffff", side: DoubleSide, emissive: "#555555" }),
    );
    this.group.add(posts, this.cloth, this.tape);
  }

  hit(z: number, power: number): void {
    this.punch = { z, power, age: 0 };
  }

  update(elapsed: number): void {
    const { punch } = this;
    if (punch.age > 1.6) return;
    punch.age += elapsed;
    const swell = punch.power * Math.exp(-3 * punch.age) * Math.sin(punch.age * 16 + 0.6) * 0.24;
    for (const { geometry } of [this.cloth, this.tape]) {
      const position = geometry.getAttribute("position");
      for (let i = 0; i < position.count; i++) {
        const away = position.getZ(i) - punch.z;
        position.setX(i, swell * Math.exp(-away * away * 1.6));
      }
      position.needsUpdate = true;
    }
  }
}
