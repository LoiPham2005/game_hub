import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import type { GunId } from "@/games/shootout/guns";
import type { ShotEnd } from "@/games/shootout/match";
import { isOver, type Block, type Point } from "@/games/shootout/world";
import type { Effects } from "../../three/effects";
import { canvasTexture } from "../../three/kit";

type Triple = [number, number, number];
const TRACERS = 48;
const HOLES = 90;
const SCORCHES = 14;
const CASINGS = 40;
const TRACER_SPEED = 170;

const TRACER_COLORS: Record<GunId, string> = {
  rifle: "#ffe08a",
  smg: "#fff2a0",
  shotgun: "#ffc06a",
  sniper: "#8fe6ff",
  rocket: "#ffb36a",
};

const forward = new Vector3(0, 0, 1);
const matrix = new Matrix4();
const turn = new Quaternion();
const spot = new Vector3();
const size = new Vector3();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/** Mặt nào của khối vừa bị trúng. */
function faceAt(blocks: readonly Block[], [x, y, z]: Triple): Vector3 {
  if (y < 0.03) return new Vector3(0, 1, 0);
  const block = blocks.find((each) => y <= each.h + 0.03 && isOver(each, x, z, 0.03));
  if (!block) return new Vector3(0, 1, 0);
  const sides = [
    [Math.abs(x - block.x - block.w / 2), 1, 0, 0],
    [Math.abs(x - block.x + block.w / 2), -1, 0, 0],
    [Math.abs(z - block.z - block.d / 2), 0, 0, 1],
    [Math.abs(z - block.z + block.d / 2), 0, 0, -1],
    [Math.abs(y - block.h), 0, 1, 0],
  ].sort((a, b) => a[0]! - b[0]!);
  const [, nx, ny, nz] = sides[0]!;
  return new Vector3(nx, ny, nz);
}

type Tracer = { from: Vector3; to: Vector3; far: number; gone: number; isWide: boolean };
type Casing = { at: Vector3; speed: Vector3; spin: number; angle: number; age: number };
type Flash = { mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; age: number };
type Wave = {
  ring: Mesh<RingGeometry, MeshBasicMaterial>;
  ball: Mesh<SphereGeometry, MeshBasicMaterial>;
  age: number;
  reach: number;
};

/** Vệt đạn, lửa đầu nòng, vỏ đạn, lỗ đạn trên tường và quầng nổ. */
export class Shots {
  readonly group = new Group();
  private readonly tracerMesh: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private readonly tracers: (Tracer | null)[] = Array<null>(TRACERS).fill(null);
  private readonly holes: InstancedMesh;
  private readonly scorches: InstancedMesh;
  private readonly casingMesh: InstancedMesh;
  private readonly casings: Casing[] = [];
  private readonly flashes: Flash[];
  private readonly waves: Wave[];
  private readonly light: PointLight | null;
  private next = { tracer: 0, hole: 0, scorch: 0, flash: 0, wave: 0 };

  constructor(
    private readonly effects: Effects,
    private readonly blocks: readonly Block[],
    isFine: boolean,
  ) {
    const glow = (map: MeshBasicMaterial["map"] = null) =>
      new MeshBasicMaterial({
        map,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
    this.tracerMesh = new InstancedMesh(new BoxGeometry(1, 1, 1), glow(), TRACERS);
    const decal = (color: string, soft: number) =>
      new MeshBasicMaterial({
        map: canvasTexture(64, 64, (ctx) => {
          const mark = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
          mark.addColorStop(0, color);
          mark.addColorStop(soft, color);
          mark.addColorStop(1, "#00000000");
          ctx.fillStyle = mark;
          ctx.fillRect(0, 0, 64, 64);
        }),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
    this.holes = new InstancedMesh(new PlaneGeometry(0.15, 0.15), decal("#14110fee", 0.35), HOLES);
    this.scorches = new InstancedMesh(new PlaneGeometry(1, 1), decal("#120d0ab8", 0.2), SCORCHES);
    this.casingMesh = new InstancedMesh(
      new BoxGeometry(0.025, 0.025, 0.075),
      new MeshLambertMaterial({ color: "#f0b73c", emissive: "#6a4a10" }),
      CASINGS,
    );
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
        ctx.lineTo(i % 2 ? 60 : 40, 0);
        ctx.lineTo(0, 9);
        ctx.fill();
      }
    });
    this.flashes = Array.from({ length: 10 }, () => {
      const mesh = new Mesh(new PlaneGeometry(1, 1), glow(star));
      mesh.visible = false;
      return { mesh, age: 1 };
    });
    this.waves = Array.from({ length: 6 }, () => {
      const ring = new Mesh(new RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), glow());
      const flare = new Mesh(new SphereGeometry(1, 18, 12), glow());
      ring.visible = flare.visible = false;
      return { ring, ball: flare, age: 9, reach: 1 };
    });
    for (const mesh of [this.tracerMesh, this.holes, this.scorches, this.casingMesh]) {
      mesh.frustumCulled = false;
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, HIDDEN);
    }
    this.light = isFine ? new PointLight("#ffb45a", 0, 14, 1.6) : null;
    if (this.light) this.group.add(this.light);
    this.group.add(
      this.tracerMesh,
      this.holes,
      this.scorches,
      this.casingMesh,
      ...this.flashes.map(({ mesh }) => mesh),
      ...this.waves.flatMap(({ ring, ball }) => [ring, ball]),
    );
  }

  /** Một phát súng: lửa ở `muzzle`, vệt bay tới từng chỗ trúng. `side` là phía hất vỏ đạn. */
  fire(gun: GunId, muzzle: Vector3, ends: readonly ShotEnd[], side: Vector3): void {
    this.flash(muzzle, gun);
    if (gun !== "rocket") this.eject(muzzle, side);
    const isMany = ends.length > 1;
    for (const [x, y, z, on] of ends) {
      this.trace(gun, muzzle, new Vector3(x, y, z));
      if (on === "body") {
        this.effects.spark(
          [x, y, z],
          { color: "#fff3b0", spread: 3.2, size: 0.12, life: 0.25, gravity: 6 },
          isMany ? 2 : 6,
        );
        this.effects.puff(
          [x, y, z],
          { color: "#ffffff", spread: 0.8, size: 0.14, growth: 1.1, life: 0.3 },
          1,
        );
      } else if (on === "wall") this.impact([x, y, z], isMany);
      else if (on === "barrel")
        this.effects.spark([x, y, z], { color: "#ff9a3c", spread: 3, size: 0.14, life: 0.3 }, 5);
    }
  }

  impact(at: Triple, isSmall: boolean): void {
    const face = faceAt(this.blocks, at);
    const [x, y, z] = at;
    spot.set(x + face.x * 0.012, y + face.y * 0.012, z + face.z * 0.012);
    turn.setFromUnitVectors(forward, face);
    const wide = isSmall ? 0.75 : 1;
    this.holes.setMatrixAt(this.next.hole, matrix.compose(spot, turn, size.setScalar(wide)));
    this.holes.instanceMatrix.needsUpdate = true;
    this.next.hole = (this.next.hole + 1) % HOLES;
    const out = { vx: face.x * 1.8, vy: face.y * 1.8 + 0.5, vz: face.z * 1.8 };
    this.effects.spark(
      at,
      { color: "#ffd98a", spread: 1.6, size: 0.1, life: 0.22, ...out },
      isSmall ? 2 : 5,
    );
    this.effects.puff(
      at,
      {
        color: "#d8d2c8",
        spread: 0.4,
        size: 0.12,
        growth: 0.9,
        life: 0.5,
        alpha: 0.5,
        gravity: -0.3,
        ...out,
      },
      isSmall ? 1 : 2,
    );
  }

  blast(at: Triple, reach: number): void {
    const [x, y, z] = at;
    this.effects.explode([x, y + 0.3, z]);
    this.effects.puff(
      [x, y + 0.3, z],
      { color: "#2f2a2c", spread: 2.2, vy: 2.6, size: 1.1, growth: 2.6, life: 1.6, alpha: 0.55 },
      9,
    );
    this.effects.spark(
      [x, y + 0.4, z],
      { color: "#ffb347", spread: 9, vy: 7, size: 0.24, life: 0.9, gravity: 16 },
      20,
    );
    const wave = this.waves[this.next.wave]!;
    this.next.wave = (this.next.wave + 1) % this.waves.length;
    Object.assign(wave, { age: 0, reach });
    wave.ring.position.set(x, Math.max(0.12, y), z);
    wave.ball.position.set(x, y + 0.4, z);
    if (this.light) {
      this.light.position.set(x, y + 1.4, z);
      this.light.intensity = 90;
    }
    if (y > 1.2) return;
    matrix.compose(
      spot.set(x, 0.02 + this.next.scorch * 0.0006, z),
      turn.setFromUnitVectors(forward, new Vector3(0, 1, 0)),
      size.setScalar(reach * 0.95),
    );
    this.scorches.setMatrixAt(this.next.scorch, matrix);
    this.scorches.instanceMatrix.needsUpdate = true;
    this.next.scorch = (this.next.scorch + 1) % SCORCHES;
  }

  private trace(gun: GunId, from: Vector3, to: Vector3): void {
    const index = this.next.tracer;
    this.next.tracer = (index + 1) % TRACERS;
    this.tracers[index] = {
      from: from.clone(),
      to,
      far: from.distanceTo(to),
      gone: 0,
      isWide: gun === "sniper",
    };
    this.tracerMesh.setColorAt(index, new Color(TRACER_COLORS[gun]));
    this.tracerMesh.instanceColor!.needsUpdate = true;
  }

  private flash(at: Vector3, gun: GunId): void {
    const flash = this.flashes[this.next.flash]!;
    this.next.flash = (this.next.flash + 1) % this.flashes.length;
    flash.age = 0;
    flash.mesh.position.copy(at);
    const big = { rifle: 0.62, smg: 0.5, shotgun: 1.05, sniper: 1, rocket: 1.3 }[gun];
    flash.mesh.scale.setScalar(big * (0.8 + Math.random() * 0.4));
    flash.mesh.rotation.z = Math.random() * 6;
    this.effects.puff(
      [at.x, at.y, at.z],
      { color: "#e8e2da", spread: 0.3, size: 0.14, growth: 0.8, life: 0.4, alpha: 0.28 },
      gun === "shotgun" || gun === "rocket" ? 4 : 1,
    );
    if (this.light && this.light.intensity < 20) {
      this.light.position.copy(at);
      this.light.intensity = 12;
    }
  }

  private eject(at: Vector3, side: Vector3): void {
    if (this.casings.length >= CASINGS) this.casings.shift();
    this.casings.push({
      at: at.clone().addScaledVector(side, 0.05),
      speed: side
        .clone()
        .multiplyScalar(1.4 + Math.random())
        .add(new Vector3(0, 2.2 + Math.random(), 0)),
      spin: 12 + Math.random() * 14,
      angle: 0,
      age: 0,
    });
  }

  update(elapsed: number, eye: Quaternion): void {
    this.tracers.forEach((tracer, index) => {
      if (!tracer) return;
      tracer.gone += elapsed * TRACER_SPEED * (tracer.isWide ? 2 : 1);
      const long = tracer.isWide ? 16 : 5;
      const [head, tail] = [Math.min(tracer.far, tracer.gone), Math.max(0, tracer.gone - long)];
      if (tail >= tracer.far) {
        this.tracers[index] = null;
        this.tracerMesh.setMatrixAt(index, HIDDEN);
        return;
      }
      const along = tracer.to.clone().sub(tracer.from).normalize();
      spot.copy(tracer.from).addScaledVector(along, (head + tail) / 2);
      const width = tracer.isWide ? 0.045 : 0.02;
      turn.setFromUnitVectors(forward, along);
      this.tracerMesh.setMatrixAt(
        index,
        matrix.compose(spot, turn, size.set(width, width, Math.max(0.05, head - tail))),
      );
    });
    this.tracerMesh.instanceMatrix.needsUpdate = true;
    for (const flash of this.flashes) {
      flash.age += elapsed;
      flash.mesh.visible = flash.age < 0.05;
      flash.mesh.quaternion.copy(eye);
    }
    for (const wave of this.waves) {
      wave.age += elapsed;
      const part = wave.age / 0.45;
      wave.ring.visible = wave.ball.visible = part < 1;
      if (part >= 1) continue;
      const wide = wave.reach * (1 - (1 - part) ** 3);
      wave.ring.scale.setScalar(Math.max(0.01, wide));
      wave.ring.material.color.set("#ffd08a").multiplyScalar(1 - part);
      wave.ball.scale.setScalar(Math.max(0.01, wide * 0.55));
      wave.ball.material.color.set("#ff9a3c").multiplyScalar(Math.max(0, 0.8 - part * 1.6));
    }
    if (this.light) this.light.intensity *= Math.exp(-elapsed * 16);
    for (let i = 0; i < CASINGS; i++) {
      const casing = this.casings[i];
      if (!casing || casing.age > 1.2) {
        this.casingMesh.setMatrixAt(i, HIDDEN);
        continue;
      }
      casing.age += elapsed;
      casing.speed.y -= 13 * elapsed;
      casing.at.addScaledVector(casing.speed, elapsed);
      casing.angle += casing.spin * elapsed;
      if (casing.at.y < 0.03) {
        casing.at.y = 0.03;
        casing.speed.multiplyScalar(0.35).setY(0);
        casing.spin = 0;
      }
      turn.setFromAxisAngle(size.set(0.6, 0.8, 0), casing.angle);
      this.casingMesh.setMatrixAt(i, matrix.compose(casing.at, turn, size.setScalar(1)));
    }
    this.casingMesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    this.tracers.fill(null);
    this.casings.length = 0;
    for (const mesh of [this.tracerMesh, this.holes, this.scorches]) {
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, HIDDEN);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

export const triple = ({ x, y, z }: Point): Triple => [x, y, z];
