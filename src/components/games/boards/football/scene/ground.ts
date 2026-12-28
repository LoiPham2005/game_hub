import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
} from "three";
import { AREA, GOAL, HALF_LENGTH, HALF_WIDTH, type PitchId } from "@/games/football/pitch";
import { seededRng } from "@/games/rng";
import { canvasTexture } from "../../three/kit";
import { merge, tube } from "../../three/shapes";

/** Phần cỏ thừa ra ngoài vạch, tính bằng mét. */
const APRON = 3;
const TURF: Record<PitchId, { one: string; two: string; line: string; speck: string }> = {
  stadium: { one: "#3f9c3a", two: "#4cae45", line: "#f6fff2", speck: "#2e7d2e" },
  street: { one: "#1f8a5b", two: "#25976a", line: "#f3fffb", speck: "#0f6a45" },
  beach: { one: "#eecb8f", two: "#f1d29a", line: "#2f86c9", speck: "#d6ab6a" },
};

/** Mặt sân vẽ một lần lên canvas: sọc cỏ, hạt, vạch kẻ. */
export function createGround(pitch: PitchId, isFine: boolean): Mesh {
  const [width, height] = [(HALF_LENGTH + APRON) * 2, (HALF_WIDTH + APRON) * 2];
  const scale = isFine ? 40 : 28;
  const { one, two, line, speck } = TURF[pitch];
  const rng = seededRng(11);
  const map = canvasTexture(width * scale, height * scale, (ctx, w, h) => {
    const stripes = 14;
    const band = (HALF_LENGTH * 2) / stripes;
    ctx.fillStyle = two;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = one;
    if (pitch === "beach") {
      // Cát: lằn cào song song và dấu chân.
      for (let i = 0; i < 900; i++) {
        ctx.globalAlpha = 0.16 + rng() * 0.2;
        ctx.fillStyle = rng() < 0.5 ? "#d9ad6c" : "#fbe5ba";
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, 4 + rng() * 13, 2 + rng() * 6, rng() * 3, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      for (let i = 0; i < stripes; i += 2)
        ctx.fillRect((APRON + i * band) * scale, 0, band * scale, h);
    }
    for (let i = 0; i < (isFine ? 26_000 : 12_000); i++) {
      ctx.globalAlpha = 0.1 + rng() * 0.18;
      ctx.fillStyle = rng() < 0.55 ? speck : "#ffffff";
      const long = pitch === "beach" ? 2 : 3 + rng() * 4;
      ctx.fillRect(rng() * w, rng() * h, 1.4, long);
    }
    ctx.globalAlpha = 1;

    ctx.setTransform(scale, 0, 0, scale, w / 2, h / 2);
    ctx.strokeStyle = ctx.fillStyle = line;
    ctx.lineWidth = pitch === "beach" ? 0.16 : 0.12;
    ctx.globalAlpha = 0.94;
    ctx.strokeRect(-HALF_LENGTH, -HALF_WIDTH, HALF_LENGTH * 2, HALF_WIDTH * 2);
    const arc = (x: number, z: number, radius: number, from: number, to: number) => {
      ctx.beginPath();
      ctx.arc(x, z, radius, from, to);
      ctx.stroke();
    };
    const dot = (x: number) => {
      ctx.beginPath();
      ctx.arc(x, 0, 0.17, 0, 7);
      ctx.fill();
    };
    ctx.beginPath();
    ctx.moveTo(0, -HALF_WIDTH);
    ctx.lineTo(0, HALF_WIDTH);
    ctx.stroke();
    arc(0, 0, 3.4, 0, 7);
    dot(0);
    for (const side of [-1, 1]) {
      const x = side * HALF_LENGTH;
      const inner = x - side * AREA.length;
      ctx.strokeRect(Math.min(x, inner), -AREA.half, AREA.length, AREA.half * 2);
      dot(x - side * 5);
      ctx.save();
      ctx.beginPath();
      ctx.rect(side > 0 ? inner - 4 : inner, -4, 4, 8);
      ctx.clip();
      arc(x - side * 5, 0, 2.6, 0, 7);
      ctx.restore();
      for (const end of [-1, 1]) {
        const start = Math.atan2(-end, -side);
        arc(x, end * HALF_WIDTH, 0.8, start - Math.PI / 4, start + Math.PI / 4);
      }
    }
  });
  const ground = new Mesh(
    new PlaneGeometry(width, height).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ map }),
  );
  ground.receiveShadow = true;
  return ground;
}

const COLUMNS = 22;
const ROWS = 9;

/** Khung thành: cột trắng và tấm lưới biết phồng lên khi bóng bay vào. */
export class GoalFrame {
  readonly group = new Group();
  private readonly net: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly rest: Float32Array;
  private punch = { y: 1, z: 0, power: 0, age: 9 };

  constructor(private readonly side: 1 | -1) {
    const { half, height, depth } = GOAL;
    const x = side * HALF_LENGTH;
    const back = x + side * depth;
    const posts = merge([
      ...[-1, 1].flatMap((end) => [
        tube(0.085, 0.085, height + 0.08, "#ffffff", 12).translate(x, height / 2, end * half),
        tube(0.03, 0.03, height * 0.92, "#c9ced6", 6).translate(
          back,
          (height * 0.92) / 2,
          end * half,
        ),
        tube(0.03, 0.03, depth, "#c9ced6", 6)
          .rotateZ(Math.PI / 2)
          .translate(x + (side * depth) / 2, 0.04, end * half),
        tube(0.03, 0.03, depth, "#c9ced6", 6)
          .rotateZ(Math.PI / 2 + side * 0.11)
          .translate(x + (side * depth) / 2, height * 0.96, end * half),
      ]),
      tube(0.085, 0.085, half * 2 + 0.17, "#ffffff", 12)
        .rotateX(Math.PI / 2)
        .translate(x, height, 0),
      tube(0.03, 0.03, half * 2, "#c9ced6", 6)
        .rotateX(Math.PI / 2)
        .translate(back, 0.04, 0),
      tube(0.03, 0.03, half * 2, "#c9ced6", 6)
        .rotateX(Math.PI / 2)
        .translate(back, height * 0.92, 0),
    ]);
    const frame = new Mesh(posts, new MeshLambertMaterial({ vertexColors: true }));
    frame.castShadow = true;

    // Lưới là một dải vải: từ xà ngang, qua nóc, thả xuống chân sau; hai bên là hai tấm riêng.
    const position: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const sheet = (
      columns: number,
      rows: number,
      at: (u: number, v: number) => number[],
      us: number,
      vs: number,
    ) => {
      const base = position.length / 3;
      for (let row = 0; row <= rows; row++)
        for (let column = 0; column <= columns; column++) {
          const [u, v] = [column / columns, row / rows];
          position.push(...at(u, v));
          uv.push(u * us, v * vs);
          if (row === rows || column === columns) continue;
          const i = base + row * (columns + 1) + column;
          index.push(i, i + 1, i + columns + 1, i + 1, i + columns + 2, i + columns + 1);
        }
    };
    const cell = 5;
    sheet(
      COLUMNS,
      ROWS,
      (u, v) => [back, height * 0.92 * (1 - v), (u * 2 - 1) * half],
      half * 2 * cell,
      height * cell,
    );
    sheet(
      COLUMNS,
      4,
      (u, v) => [x + side * depth * v, height - v * height * 0.08, (u * 2 - 1) * half],
      half * 2 * cell,
      depth * cell,
    );
    for (const end of [-1, 1])
      sheet(
        6,
        ROWS,
        (u, v) => [x + side * depth * u, (height - u * height * 0.08) * (1 - v), end * half],
        depth * cell,
        height * cell,
      );
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    this.rest = new Float32Array(position);
    const map = canvasTexture(64, 64, (ctx) => {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 0, 64, 64);
    });
    map.wrapS = map.wrapT = RepeatWrapping;
    this.net = new Mesh(
      geometry,
      new MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0.75,
        side: DoubleSide,
        depthWrite: false,
      }),
    );
    this.group.add(frame, this.net);
  }

  hit(y: number, z: number, power: number): void {
    this.punch = { y, z, power: Math.min(1, power), age: 0 };
  }

  update(elapsed: number): void {
    const { punch, rest, side } = this;
    if (punch.age > 2) return;
    punch.age += elapsed;
    const position = this.net.geometry.getAttribute("position");
    // Căng ra rồi rung tắt dần.
    const swell =
      punch.power *
      Math.exp(-2.4 * punch.age) *
      Math.cos(punch.age * 9) *
      Math.min(1, punch.age * 16);
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!];
      const inside = Math.min(1, Math.abs(Math.abs(x) - HALF_LENGTH) / 0.6);
      const near = Math.exp(-((y - punch.y) ** 2 + (z - punch.z) ** 2) * 0.45);
      position.setX(i, x + side * swell * near * inside * 1.1);
    }
    position.needsUpdate = true;
  }
}
