import {
  CircleGeometry,
  Color,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Scene,
  SpotLight,
  Vector3,
} from "three";
import { canvasTexture } from "../../three/kit";
import { box, merge } from "../../three/shapes";

const PRINTS = 160;
const STRIDE = 0.34;

/**
 * Thế giới của người bịt mắt: tối om, chỉ có mình và vết chân vừa đi. Toạ độ tính từ chỗ vừa xoay
 * xong nên nhìn vào đây không đoán được sân ngoài kia.
 */
export class Darkness {
  readonly scene = new Scene();
  private readonly floor: Mesh<CircleGeometry, MeshLambertMaterial>;
  private readonly prints: InstancedMesh;
  private readonly lamp = new SpotLight("#ffb27a", 60, 14, 0.62, 0.9, 1.4);
  private last: { x: number; z: number } | null = null;
  private count = 0;

  constructor() {
    this.scene.background = new Color("#12070a");
    this.scene.fog = new Fog(new Color("#12070a"), 5, 13);
    const map = canvasTexture(256, 256, (ctx, size) => {
      ctx.fillStyle = "#54322c";
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "#7a4a3e";
      ctx.lineWidth = 5;
      for (let i = 0; i <= 2; i++) {
        ctx.strokeRect(0, 0, (size / 2) * i, size);
        ctx.strokeRect(0, 0, size, (size / 2) * i);
      }
    });
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(16, 16);
    this.floor = new Mesh(
      new CircleGeometry(24, 40).rotateX(-Math.PI / 2),
      new MeshLambertMaterial({ map }),
    );
    this.floor.receiveShadow = true;
    this.prints = new InstancedMesh(
      merge([
        box(0.13, 0.01, 0.17, "#ffffff").translate(0, 0, -0.08),
        box(0.1, 0.01, 0.1, "#ffffff").translate(0, 0, 0.09),
      ]),
      new MeshBasicMaterial({ color: "#ffcf8a", transparent: true, opacity: 0.55 }),
      PRINTS,
    );
    this.prints.count = 0;
    this.prints.frustumCulled = false;
    this.lamp.castShadow = true;
    // Chỗ vừa xoay xong.
    const start = new Mesh(
      new PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        transparent: true,
        map: canvasTexture(128, 128, (ctx) => {
          ctx.strokeStyle = "#ffcf8a";
          ctx.lineWidth = 9;
          ctx.setLineDash([20, 14]);
          ctx.arc(64, 64, 54, 0, 7);
          ctx.stroke();
        }),
      }),
    );
    start.position.y = 0.02;
    this.scene.add(
      this.floor,
      this.prints,
      start,
      this.lamp,
      this.lamp.target,
      new HemisphereLight("#ffd9c0", "#3a1a14", 0.85),
    );
  }

  reset(): void {
    this.last = null;
    this.count = 0;
    this.prints.count = 0;
  }

  follow(x: number, z: number, heading: number): void {
    this.lamp.position.set(x, 6.5, z + 0.4);
    this.lamp.target.position.set(x, 0, z);
    this.last ??= { x, z };
    if (Math.hypot(x - this.last.x, z - this.last.z) < STRIDE) return;
    this.last = { x, z };
    const side = this.count % 2 ? 0.14 : -0.14;
    this.prints.setMatrixAt(
      this.count % PRINTS,
      new Matrix4().compose(
        new Vector3(x + Math.cos(heading) * side, 0.03, z + Math.sin(heading) * side),
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -heading),
        new Vector3(1, 1, 1),
      ),
    );
    this.count++;
    this.prints.count = Math.min(PRINTS, this.count);
    this.prints.instanceMatrix.needsUpdate = true;
  }
}
