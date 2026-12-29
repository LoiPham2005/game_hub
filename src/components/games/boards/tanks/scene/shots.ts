import {
  AdditiveBlending,
  CapsuleGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import type { ShellKind } from "@/games/tanks/battle";
import type { Spot } from "@/games/tanks/field";
import type { Effects } from "../../three/effects";
import { canvasTexture } from "../../three/kit";

const SHELLS = 96;
const SCORCHES = 16;
/** Độ cao đường đạn. */
export const BORE = 0.72;

const matrix = new Matrix4();
const turn = new Quaternion();
const spot = new Vector3();
const size = new Vector3();
const up = new Vector3(0, 1, 0);
const tint = new Color();

type Wave = {
  ring: Mesh<RingGeometry, MeshBasicMaterial>;
  ball: Mesh<SphereGeometry, MeshBasicMaterial>;
  age: number;
  reach: number;
};
type Flash = { mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; age: number; grow: number };
export type SeenShell = Spot & { kind: ShellKind; vx: number; vz: number; color: string };

/** Đạn bay, lửa đầu nòng, quầng nổ và vết cháy trên đất. */
export class Shots {
  readonly group = new Group();
  private readonly cores: InstancedMesh;
  private readonly trails: InstancedMesh;
  private readonly scorches: InstancedMesh;
  private readonly waves: Wave[];
  private readonly flashes: Flash[];
  private next = { scorch: 0, wave: 0, flash: 0 };

  constructor(private readonly effects: Effects) {
    const light = (map: MeshBasicMaterial["map"] = null, color = "#ffffff") =>
      new MeshBasicMaterial({
        map,
        color,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
    this.cores = new InstancedMesh(
      new CapsuleGeometry(0.115, 0.24, 4, 10).rotateZ(Math.PI / 2),
      new MeshBasicMaterial(),
      SHELLS,
    );
    const streak = canvasTexture(64, 16, (ctx) => {
      const fade = ctx.createLinearGradient(0, 0, 64, 0);
      fade.addColorStop(0, "#ffffff00");
      fade.addColorStop(1, "#ffffff");
      ctx.fillStyle = fade;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(58, 0);
      ctx.lineTo(64, 8);
      ctx.lineTo(58, 16);
      ctx.fill();
    });
    this.trails = new InstancedMesh(
      new PlaneGeometry(1.5, 0.34).rotateX(-Math.PI / 2).translate(-0.62, 0, 0),
      light(streak),
      SHELLS,
    );
    this.scorches = new InstancedMesh(
      new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        map: canvasTexture(64, 64, (ctx) => {
          const mark = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
          mark.addColorStop(0, "#160f0c96");
          mark.addColorStop(0.4, "#1c130e52");
          mark.addColorStop(1, "#00000000");
          ctx.fillStyle = mark;
          ctx.fillRect(0, 0, 64, 64);
        }),
        transparent: true,
        depthWrite: false,
      }),
      SCORCHES,
    );
    this.scorches.count = 0;
    for (const mesh of [this.cores, this.trails, this.scorches]) mesh.frustumCulled = false;
    this.waves = Array.from({ length: 10 }, () => {
      const ring = new Mesh(
        new RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
        light(null, "#ffd9a0"),
      );
      const ball = new Mesh(new SphereGeometry(1, 18, 12), light(null, "#ffb04a"));
      ring.visible = ball.visible = false;
      return { ring, ball, age: 9, reach: 1 };
    });
    const star = canvasTexture(128, 128, (ctx) => {
      ctx.translate(64, 64);
      for (let i = 0; i < 9; i++) {
        ctx.rotate((Math.PI * 2) / 9);
        const ray = ctx.createLinearGradient(0, 0, 60, 0);
        ray.addColorStop(0, "#ffffff");
        ray.addColorStop(0.4, "#ffd66b");
        ray.addColorStop(1, "#ff6a0000");
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(i % 2 ? 60 : 42, 0);
        ctx.lineTo(0, 9);
        ctx.fill();
      }
    });
    this.flashes = Array.from({ length: 14 }, () => {
      const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), light(star));
      mesh.visible = false;
      return { mesh, age: 9, grow: 1 };
    });
    this.group.add(
      this.scorches,
      this.cores,
      this.trails,
      ...this.waves.flatMap(({ ring, ball }) => [ring, ball]),
      ...this.flashes.map(({ mesh }) => mesh),
    );
  }

  clear(): void {
    this.scorches.count = this.next.scorch = 0;
  }

  flash({ x, z }: Spot, aim: number, isHeavy: boolean): void {
    const flash = this.flashes[this.next.flash++ % this.flashes.length]!;
    flash.age = 0;
    flash.grow = isHeavy ? 2.3 : 1.45;
    flash.mesh.position.set(x + Math.cos(aim) * 0.2, BORE + 0.12, z + Math.sin(aim) * 0.2);
    flash.mesh.rotation.y = Math.random() * 6;
    this.effects.puff(
      [x, BORE, z],
      {
        color: "#ece6de",
        vx: Math.cos(aim) * 2.4,
        vz: Math.sin(aim) * 2.4,
        spread: 0.7,
        size: isHeavy ? 0.5 : 0.32,
        growth: 1.3,
        life: 0.5,
        alpha: 0.45,
      },
      isHeavy ? 7 : 3,
    );
  }

  blast({ x, z }: Spot, reach: number): void {
    const wave = this.waves[this.next.wave++ % this.waves.length]!;
    Object.assign(wave, { age: 0, reach });
    wave.ring.position.set(x, 0.12, z);
    wave.ball.position.set(x, 0.5, z);
    const { effects } = this;
    const at: [number, number, number] = [x, 0.5, z];
    effects.spark(at, { color: "#ffd35c", spread: reach * 3.4, vy: 4, size: 0.42, life: 0.5 }, 24);
    effects.spark(
      at,
      { color: "#ff6a1a", spread: reach * 1.6, vy: 2, size: 1.3, growth: 2, life: 0.4, gravity: 0 },
      12,
    );
    effects.puff(
      at,
      {
        color: "#4a4248",
        spread: reach * 0.9,
        vy: 1.6,
        size: 0.9,
        growth: 1.8,
        life: 1,
        alpha: 0.6,
      },
      10,
    );
    this.scorch({ x, z }, reach * 1.7);
  }

  scorch({ x, z }: Spot, wide: number): void {
    const index = this.next.scorch++ % SCORCHES;
    this.scorches.setMatrixAt(
      index,
      matrix.compose(
        spot.set(x, 0.022 + index * 0.0007, z),
        turn.setFromAxisAngle(up, Math.random() * 6),
        size.set(wide, 1, wide),
      ),
    );
    this.scorches.count = Math.min(SCORCHES, this.next.scorch);
    this.scorches.instanceMatrix.needsUpdate = true;
  }

  /** Đạn đang bay lúc này. */
  show(shells: readonly SeenShell[]): void {
    const count = Math.min(SHELLS, shells.length);
    shells.slice(0, SHELLS).forEach(({ x, z, vx, vz, kind, color }, index) => {
      const grow = kind === "heavy" ? 2.1 : 1;
      matrix.compose(
        spot.set(x, BORE, z),
        turn.setFromAxisAngle(up, -Math.atan2(vz, vx)),
        size.setScalar(grow),
      );
      this.cores.setMatrixAt(index, matrix);
      this.trails.setMatrixAt(index, matrix);
      this.cores.setColorAt(index, tint.set(color).lerp(WHITE, 0.72));
      this.trails.setColorAt(index, tint.set(color).lerp(WHITE, 0.15));
      if (kind === "heavy")
        this.effects.puff(
          [x, BORE, z],
          { color: "#8b8088", spread: 0.2, size: 0.34, growth: 0.9, life: 0.5, alpha: 0.4 },
          1,
        );
    });
    for (const mesh of [this.cores, this.trails]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  update(elapsed: number): void {
    for (const wave of this.waves) {
      wave.age += elapsed;
      const part = wave.age / 0.42;
      wave.ring.visible = wave.ball.visible = part < 1;
      if (part >= 1) continue;
      const out = 1 - (1 - part) ** 3;
      wave.ring.scale.setScalar(0.2 + out * wave.reach * 1.15);
      wave.ball.scale.setScalar(0.2 + out * wave.reach * 0.6);
      wave.ring.material.opacity = (1 - part) * 0.9;
      wave.ball.material.opacity = (1 - part) ** 2;
    }
    for (const flash of this.flashes) {
      flash.age += elapsed;
      const part = flash.age / 0.09;
      flash.mesh.visible = part < 1;
      flash.mesh.scale.setScalar(flash.grow * (0.7 + part * 0.5));
      flash.mesh.material.opacity = 1 - part;
    }
  }
}
const WHITE = new Color("#ffffff");
