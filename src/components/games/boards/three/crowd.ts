import {
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from "three";
import type { Rng } from "@/games/types";
import { ball, box, merge, tube } from "./shapes";

export type Fan = { x: number; y: number; z: number; turn: number };

const SHIRTS = ["#e8453c", "#2f74e0", "#f6c342", "#f4f1ea", "#37a86b", "#f08a3c", "#7c5bd1"];
const SKINS = ["#f1c39a", "#e0a878", "#c98a5c", "#f6d2b0"];

/** Đánh dấu phần tay: khán giả phấn khích thì tay giơ lên. */
function withLift(geometry: BufferGeometry, lift: number): BufferGeometry {
  const { count } = geometry.getAttribute("position");
  geometry.setAttribute("lift", new Float32BufferAttribute(new Float32Array(count).fill(lift), 1));
  return geometry;
}

/** Khán giả: cả khán đài chỉ tốn hai lần vẽ, nhấp nhô ngay trong card đồ hoạ. */
export class Crowd {
  readonly group = new Group();
  private readonly uniforms = { time: { value: 0 }, thrill: { value: 0 } };

  constructor(fans: Fan[], rng: Rng, fanColors: readonly string[] = SHIRTS) {
    const bodies = merge([
      withLift(tube(0.17, 0.23, 0.6, "#ffffff", 6), 0).translate(0, 0.42, 0),
      ...[-1, 1].map((side) =>
        withLift(box(0.09, 0.42, 0.1, "#ffffff"), 1).translate(side * 0.25, 0.52, 0.06),
      ),
    ]);
    const heads = merge([withLift(ball(0.16, "#ffffff", 1), 0).translate(0, 0.87, 0)]);
    const hair = merge([
      withLift(ball(0.17, "#ffffff", 1), 0)
        .scale(1, 0.8, 1)
        .translate(0, 0.94, -0.03),
    ]);
    const layers: [BufferGeometry, () => string][] = [
      [bodies, () => fanColors[Math.floor(rng() * fanColors.length)]!],
      [heads, () => SKINS[Math.floor(rng() * SKINS.length)]!],
      [hair, () => (rng() < 0.12 ? "#d8262c" : rng() < 0.2 ? "#6b4630" : "#241b20")],
    ];
    const matrix = new Matrix4();
    const [spot, turn, size] = [new Vector3(), new Quaternion(), new Vector3()];
    const up = new Vector3(0, 1, 0);
    const sizes = fans.map(() => 0.88 + rng() * 0.25);
    const color = new Color();
    for (const [geometry, pick] of layers) {
      const material = new MeshLambertMaterial({ vertexColors: true });
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, this.uniforms);
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            "#include <common>\nattribute float lift; uniform float time; uniform float thrill;",
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            float beat = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;
            float hop = abs(sin(time * (5.0 + fract(beat) * 3.0) + beat));
            transformed.y += hop * (0.03 + thrill * 0.34) + lift * thrill * (0.42 + 0.1 * hop);
            transformed.x += sin(time * 1.6 + beat) * 0.03;`,
          );
      };
      const mesh = new InstancedMesh(geometry, material, fans.length);
      fans.forEach((fan, index) => {
        matrix.compose(
          spot.set(fan.x, fan.y, fan.z),
          turn.setFromAxisAngle(up, fan.turn),
          size.setScalar(sizes[index]!),
        );
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, color.set(pick()));
      });
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  /** `thrill` từ 0 (ngồi xem) tới 1 (nhảy cẫng lên). */
  animate(seconds: number, thrill: number): void {
    this.uniforms.time.value = seconds;
    this.uniforms.thrill.value = thrill;
  }
}
