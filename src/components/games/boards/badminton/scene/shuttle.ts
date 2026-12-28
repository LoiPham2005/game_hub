import {
  CircleGeometry,
  ConeGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from "three";
import { canvasTexture } from "../../three/kit";
import { merge, round, tube } from "../../three/shapes";

/** Quả cầu vẽ to gấp đôi thật cho dễ theo dõi. */
const SIZE = 2.5;

/** Quả cầu lông: núm lie, viền xanh, tà lông xoè; luôn bay núm đi trước. */
export class ShuttleModel {
  readonly group = new Group();
  private readonly body = new Group();
  private readonly shade: Mesh<CircleGeometry, MeshBasicMaterial>;
  private readonly heading = new Vector3(0, -1, 0);
  private readonly down = new Vector3(0, -1, 0);
  private readonly turn = new Quaternion();
  private readonly glow: Mesh;

  constructor() {
    const feathers = canvasTexture(256, 64, (ctx) => {
      ctx.clearRect(0, 0, 256, 64);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 ? "#ffffff" : "#e6ebf2";
        ctx.beginPath();
        ctx.moveTo(i * 16 + 5, 64);
        ctx.lineTo(i * 16 + 11, 64);
        ctx.lineTo(i * 16 + 16, 6);
        ctx.quadraticCurveTo(i * 16 + 8, -4, i * 16, 6);
        ctx.fill();
      }
    });
    const skirt = new Mesh(
      new ConeGeometry(0.034, 0.072, 16, 1, true).rotateX(Math.PI).translate(0, 0.036 + 0.012, 0),
      new MeshLambertMaterial({
        map: feathers,
        transparent: true,
        alphaTest: 0.3,
        side: DoubleSide,
        emissive: "#8a8f99",
      }),
    );
    const cork = new Mesh(
      merge([
        round(0.0135, "#f6ead2", 14),
        tube(0.0138, 0.0138, 0.005, "#1f9d61", 14).translate(0, 0.008, 0),
      ]),
      new MeshLambertMaterial({ vertexColors: true, emissive: "#554a3a" }),
    );
    this.glow = new Mesh(
      round(0.06, "#ffd24a", 12),
      new MeshBasicMaterial({
        color: "#ffb02e",
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    );
    this.body.add(skirt, cork, this.glow);
    this.body.scale.setScalar(SIZE);
    skirt.castShadow = true;
    this.shade = new Mesh(
      new CircleGeometry(0.11, 18).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        color: "#02060c",
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
    this.shade.position.y = 0.03;
    this.group.add(this.body, this.shade);
  }

  update(
    { x, y, z }: { x: number; y: number; z: number },
    velocity: { vx: number; vy: number; vz: number },
    elapsed: number,
    isThunder: boolean,
  ): void {
    this.group.position.set(x, 0, z);
    this.body.position.y = Math.max(0.05, y);
    const speed = Math.hypot(velocity.vx, velocity.vy, velocity.vz);
    if (speed > 0.4) {
      const goal = new Vector3(velocity.vx, velocity.vy, velocity.vz).divideScalar(speed);
      // Vừa bị đánh thì quả cầu lật rất nhanh cho núm quay về phía trước.
      this.heading.lerp(goal, 1 - Math.exp(-26 * elapsed)).normalize();
    }
    this.turn.setFromUnitVectors(this.down, this.heading);
    this.body.quaternion.copy(this.turn);
    this.glow.visible = isThunder;
    const high = Math.min(1, y / 7);
    this.shade.scale.setScalar(1 + high * 1.6);
    this.shade.material.opacity = 0.5 * (1 - high * 0.5);
  }
}

/** Chỗ nên đứng đón cầu: vòng ngoài co lại, chạm vòng trong là đúng lúc vung vợt. */
export class MeetingMark {
  readonly group = new Group();
  private readonly inner: Mesh<RingGeometry, MeshBasicMaterial>;
  private readonly outer: Mesh<RingGeometry, MeshBasicMaterial>;

  constructor() {
    const ring = (radius: number, width: number, opacity: number) =>
      new Mesh(
        new RingGeometry(radius - width, radius, 44).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ transparent: true, opacity, depthWrite: false }),
      );
    this.inner = ring(0.44, 0.07, 0.9);
    this.outer = ring(1, 0.05, 0.75);
    this.group.position.y = 0.035;
    this.group.add(this.inner, this.outer);
    this.group.visible = false;
  }

  hide(): void {
    this.group.visible = false;
  }

  /** `time` là số giây nữa cầu tới. */
  show(x: number, z: number, time: number, isLate: boolean): void {
    this.group.visible = true;
    this.group.position.set(x, 0.035, z);
    this.outer.scale.setScalar(0.44 + Math.min(1.1, Math.max(0, time)) * 0.95);
    const color = isLate ? "#ff5a4a" : time < 0.28 ? "#5dff8a" : "#fff04a";
    this.inner.material.color.set(color);
    this.outer.material.color.set(color);
  }
}

/** Vết cầu chạm sàn, để ai cũng thấy trong hay ngoài vạch. */
export function createLandingMark(): Mesh<RingGeometry, MeshBasicMaterial> {
  const mark = new Mesh(
    new RingGeometry(0.055, 0.1, 28).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: "#5dff8a", transparent: true, depthWrite: false }),
  );
  mark.position.y = 0.04;
  mark.visible = false;
  return mark;
}
