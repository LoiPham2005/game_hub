import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshPhongMaterial,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
} from "three";
import { TWIN_LEVEL, type FoeKind, type TankKind } from "@/games/tanks/tank";
import { canvasTexture, disposeTree } from "../../three/kit";
import { box, cone, merge, round, tube } from "../../three/shapes";

type Kind = TankKind | FoeKind;
type Parts = {
  body: BufferGeometry;
  turret: BufferGeometry;
  barrel: BufferGeometry;
  /** Nòng đôi, thay nòng đơn khi đủ sao. */
  twin: BufferGeometry | null;
  track: { long: number; tall: number; wide: number; side: number };
  /** Trục quay của tháp pháo. */
  pivot: [number, number];
  scale: number;
};

const mixed = (color: string, other: string, part: number) =>
  `#${new Color(color).lerp(new Color(other), part).getHexString()}`;
const METAL = "#4b5563";
const DARK = "#2b313c";

/** Bánh xe nằm hai bên hông xích. */
function wheels(
  long: number,
  tall: number,
  side: number,
  wide: number,
  color: string,
  count: number,
) {
  const parts: BufferGeometry[] = [];
  for (const edge of [-1, 1])
    for (let i = 0; i < count; i++) {
      const x = -long / 2 + tall / 2 + ((long - tall) * i) / (count - 1);
      const z = edge * (side + wide / 2 + 0.015);
      parts.push(
        tube(tall * 0.36, tall * 0.36, 0.05, color, 12)
          .rotateX(Math.PI / 2)
          .translate(x, tall / 2, z),
        tube(tall * 0.14, tall * 0.14, 0.08, DARK, 8)
          .rotateX(Math.PI / 2)
          .translate(x, tall / 2, z),
      );
    }
  return parts;
}

/** Thân xe vát mũi: mặt trước dốc xuống cho ra dáng xe tăng. */
function wedge(long: number, tall: number, wide: number, slope: number, color: string) {
  const shape = box(long, tall, wide, color);
  const position = shape.getAttribute("position");
  for (let i = 0; i < position.count; i++)
    if (position.getY(i) > 0)
      position.setX(i, position.getX(i) > 0 ? long / 2 - slope : -long / 2 + slope * 0.4);
  shape.computeVertexNormals();
  return shape;
}

const cannon = (long: number, radius: number, color: string, isBraked = true) => [
  tube(radius, radius * 1.15, long, color, 12)
    .rotateZ(-Math.PI / 2)
    .translate(long / 2, 0, 0),
  ...(isBraked
    ? [
        tube(radius * 1.55, radius * 1.55, 0.2, DARK, 12)
          .rotateZ(-Math.PI / 2)
          .translate(long - 0.04, 0, 0),
      ]
    : []),
];
const pair = (long: number, radius: number, color: string, gap: number) =>
  merge(
    [-gap, gap].flatMap((z) => cannon(long, radius, color).map((part) => part.translate(0, 0, z))),
  );

const BUILDS: Record<Kind, (color: string) => Parts> = {
  // Thấp, dẹt, đuôi có cánh gió: nhìn là biết chạy nhanh.
  scout: (color) => {
    const [light, deep] = [mixed(color, "#ffffff", 0.32), mixed(color, "#10131c", 0.42)];
    return {
      body: merge([
        wedge(1.62, 0.3, 0.72, 0.5, color).translate(0.02, 0.44, 0),
        wedge(1.5, 0.12, 1.3, 0.3, light).translate(0, 0.5, 0),
        box(0.1, 0.06, 1.2, deep).translate(-0.74, 0.86, 0),
        box(0.06, 0.32, 0.07, deep).translate(-0.7, 0.7, 0.4),
        box(0.06, 0.32, 0.07, deep).translate(-0.7, 0.7, -0.4),
        tube(0.07, 0.09, 0.3, METAL, 8)
          .rotateZ(Math.PI / 2)
          .translate(-0.86, 0.46, 0.2),
        tube(0.07, 0.09, 0.3, METAL, 8)
          .rotateZ(Math.PI / 2)
          .translate(-0.86, 0.46, -0.2),
        round(0.07, "#fff7c0", 8).translate(0.68, 0.46, 0.44),
        round(0.07, "#fff7c0", 8).translate(0.68, 0.46, -0.44),
        ...wheels(1.6, 0.42, 0.52, 0.26, light, 4),
      ]),
      turret: merge([
        tube(0.27, 0.4, 0.26, color, 6).translate(0, 0.13, 0),
        box(0.4, 0.06, 0.13, "#ffffff").translate(-0.02, 0.28, 0),
        tube(0.012, 0.018, 0.75, DARK, 5).translate(-0.24, 0.55, 0.14),
        round(0.045, "#ff5a4a", 8).translate(-0.24, 0.94, 0.14),
      ]),
      barrel: merge(cannon(0.98, 0.07, METAL)),
      twin: pair(0.9, 0.06, METAL, 0.13),
      track: { long: 1.6, tall: 0.42, wide: 0.26, side: 0.52 },
      pivot: [-0.08, 0.56],
      scale: 1,
    };
  },
  ranger: (color) => {
    const [light, deep] = [mixed(color, "#ffffff", 0.28), mixed(color, "#10131c", 0.4)];
    return {
      body: merge([
        wedge(1.6, 0.36, 0.78, 0.34, color).translate(0, 0.52, 0),
        box(1.5, 0.08, 1.42, deep).translate(-0.02, 0.58, 0),
        box(0.42, 0.13, 0.3, light).translate(-0.5, 0.68, 0.5),
        box(0.42, 0.13, 0.3, light).translate(-0.5, 0.68, -0.5),
        tube(0.1, 0.1, 0.62, METAL, 10)
          .rotateX(Math.PI / 2)
          .translate(-0.82, 0.58, 0),
        box(0.12, 0.13, 0.24, "#fff7c0").translate(0.68, 0.56, 0.5),
        box(0.12, 0.13, 0.24, "#fff7c0").translate(0.68, 0.56, -0.5),
        ...wheels(1.68, 0.5, 0.54, 0.32, light, 4),
      ]),
      turret: merge([
        tube(0.38, 0.47, 0.32, color, 10).translate(0, 0.16, 0),
        box(0.34, 0.24, 0.5, light).translate(-0.42, 0.18, 0),
        tube(0.17, 0.19, 0.12, deep, 10).translate(-0.08, 0.38, 0.13),
        box(0.18, 0.24, 0.34, deep).translate(0.38, 0.16, 0),
        tube(0.014, 0.02, 0.6, DARK, 5).translate(-0.5, 0.56, -0.18),
      ]),
      barrel: merge(cannon(1.05, 0.09, METAL)),
      twin: pair(1, 0.075, METAL, 0.15),
      track: { long: 1.68, tall: 0.5, wide: 0.32, side: 0.54 },
      pivot: [-0.04, 0.68],
      scale: 1,
    };
  },
  // Bè ngang, giáp hông, nòng to như ống cống.
  heavy: (color) => {
    const [light, deep] = [mixed(color, "#ffffff", 0.24), mixed(color, "#10131c", 0.45)];
    return {
      body: merge([
        wedge(1.7, 0.44, 0.84, 0.24, color).translate(0, 0.6, 0),
        box(1.6, 0.34, 0.1, light).translate(-0.02, 0.56, 0.79),
        box(1.6, 0.34, 0.1, light).translate(-0.02, 0.56, -0.79),
        ...[-0.5, 0, 0.5].flatMap((x) =>
          [-0.85, 0.85].map((z) => round(0.045, deep, 6).translate(x, 0.6, z)),
        ),
        box(1.6, 0.08, 1.6, deep).translate(-0.02, 0.74, 0),
        tube(0.09, 0.11, 0.34, METAL, 8).translate(-0.7, 0.92, 0.46),
        tube(0.09, 0.11, 0.34, METAL, 8).translate(-0.7, 0.92, -0.46),
        box(0.14, 0.2, 0.7, "#ffd23c").translate(0.83, 0.5, 0),
        ...wheels(1.76, 0.56, 0.56, 0.36, deep, 5),
      ]),
      turret: merge([
        tube(0.46, 0.58, 0.42, color, 8).translate(0, 0.21, 0),
        box(0.4, 0.36, 0.7, light).translate(-0.46, 0.22, 0),
        box(0.22, 0.34, 0.56, deep).translate(0.46, 0.2, 0),
        tube(0.2, 0.22, 0.13, deep, 10).translate(-0.12, 0.48, 0.18),
        box(0.14, 0.12, 0.2, "#9fe8ff").translate(0.06, 0.48, -0.22),
      ]),
      barrel: merge(cannon(1.02, 0.15, METAL)),
      twin: pair(1, 0.11, METAL, 0.19),
      track: { long: 1.76, tall: 0.56, wide: 0.36, side: 0.56 },
      pivot: [-0.06, 0.8],
      scale: 1,
    };
  },
  grunt: () => foe("#8d99a8", "#d8452f", 1),
  runner: () => {
    const base = foe("#f2a02c", "#4a2c10", 0.92);
    return { ...base, barrel: merge(cannon(0.8, 0.06, METAL, false)) };
  },
  brute: () => {
    const base = foe("#7a56c4", "#ffd23c", 1);
    return {
      ...base,
      body: merge([
        base.body,
        box(1.5, 0.4, 0.16, "#5a3c9c").translate(0, 0.5, 0.82),
        box(1.5, 0.4, 0.16, "#5a3c9c").translate(0, 0.5, -0.82),
        ...[-0.5, 0, 0.5].flatMap((x) =>
          [-1, 1].map((side) =>
            cone(0.1, 0.24, "#ffd23c", 6)
              .rotateX((side * Math.PI) / 2)
              .translate(x, 0.52, side * 1),
          ),
        ),
      ]),
      barrel: merge(cannon(1, 0.14, METAL)),
    };
  },
  boss: () => {
    const base = foe("#b3202c", "#ffb21f", 1.8);
    return {
      ...base,
      body: merge([
        base.body,
        box(0.2, 0.44, 1.5, "#5e0f18").translate(0.9, 0.44, 0),
        ...[-0.6, -0.2, 0.2, 0.6].map((z) =>
          cone(0.11, 0.3, "#ffe9b0", 6)
            .rotateZ(-Math.PI / 2)
            .translate(1.12, 0.44, z),
        ),
        tube(0.08, 0.1, 0.5, METAL, 8).translate(-0.72, 0.95, 0.42),
        tube(0.08, 0.1, 0.5, METAL, 8).translate(-0.72, 0.95, -0.42),
      ]),
      turret: merge([
        base.turret,
        cone(0.12, 0.42, "#ffe9b0", 7).rotateZ(-0.5).translate(0.02, 0.5, 0.34),
        cone(0.12, 0.42, "#ffe9b0", 7).rotateZ(-0.5).translate(0.02, 0.5, -0.34),
      ]),
      barrel: merge(
        [-0.24, 0, 0.24].flatMap((turn) =>
          cannon(0.95, 0.09, METAL).map((part) => part.rotateY(-turn).translate(0, 0, turn * 0.7)),
        ),
      ),
    };
  },
};

/** Xe địch: vuông vức, có hai con mắt đỏ để không lẫn với xe người chơi. */
function foe(color: string, trim: string, scale: number): Parts {
  const deep = mixed(color, "#10131c", 0.45);
  return {
    body: merge([
      wedge(1.5, 0.36, 0.8, 0.2, color).translate(0, 0.52, 0),
      box(1.4, 0.08, 1.4, deep).translate(0, 0.58, 0),
      ...[-0.5, -0.15, 0.2].map((x) =>
        box(0.14, 0.03, 0.8, trim).rotateY(0.5).translate(x, 0.715, 0),
      ),
      ...wheels(1.62, 0.5, 0.54, 0.32, deep, 4),
    ]),
    turret: merge([
      box(0.74, 0.34, 0.74, color).translate(-0.04, 0.17, 0),
      box(0.5, 0.08, 0.5, deep).translate(-0.06, 0.38, 0),
      box(0.05, 0.11, 0.2, "#ff3b2e").translate(0.35, 0.22, 0.21),
      box(0.05, 0.11, 0.2, "#ff3b2e").translate(0.35, 0.22, -0.21),
    ]),
    barrel: merge(cannon(0.94, 0.085, METAL)),
    twin: null,
    track: { long: 1.62, tall: 0.5, wide: 0.32, side: 0.54 },
    pivot: [-0.02, 0.68],
    scale,
  };
}

/** Dải xích vòng quanh hai bánh; hoạ tiết trôi theo chu vi nên xe chạy là thấy xích quay. */
function trackShape(long: number, tall: number, wide: number): BufferGeometry {
  const radius = tall / 2;
  const half = long / 2 - radius;
  const ring: [number, number, number][] = [];
  const ARC = 9;
  let gone = 0;
  const add = (x: number, y: number) => {
    const last = ring.at(-1);
    if (last) gone += Math.hypot(x - last[0], y - last[1]);
    ring.push([x, y, gone]);
  };
  for (let i = 0; i <= ARC; i++) {
    const turn = Math.PI / 2 - (i / ARC) * Math.PI;
    add(half + Math.cos(turn) * radius, radius + Math.sin(turn) * radius);
  }
  for (let i = 0; i <= ARC; i++) {
    const turn = -Math.PI / 2 - (i / ARC) * Math.PI;
    add(-half + Math.cos(turn) * radius, radius + Math.sin(turn) * radius);
  }
  add(...(ring[0]!.slice(0, 2) as [number, number]));
  const [position, uv]: [number[], number[]] = [[], []];
  const push = ([x, y, far]: readonly [number, number, number], side: number, v = far / 0.26) => {
    position.push(x, y, (side * wide) / 2);
    uv.push(side > 0 ? 1 : 0, v);
  };
  for (let i = 0; i + 1 < ring.length; i++) {
    const [a, b] = [ring[i]!, ring[i + 1]!];
    push(a, -1);
    push(a, 1);
    push(b, 1);
    push(a, -1);
    push(b, 1);
    push(b, -1);
    // Hai má xích.
    for (const side of [-1, 1]) {
      const spokes = side > 0 ? [b, a] : [a, b];
      position.push(0, radius, (side * wide) / 2);
      uv.push(0.5, 0.02);
      for (const spoke of spokes) push(spoke, side, 0.02);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}
const trackTexture = () => {
  const texture = canvasTexture(32, 32, (ctx) => {
    ctx.fillStyle = "#2a2e37";
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = "#5a6270";
    ctx.fillRect(2, 8, 28, 14);
    ctx.fillStyle = "#7f8897";
    ctx.fillRect(2, 8, 28, 4);
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
};

/** Vỏ hình khối theo loại và màu, dùng chung cho nhiều chiếc. */
export class TankShapes {
  private readonly parts = new Map<string, Parts & { belt: BufferGeometry }>();
  private readonly belt: Texture = trackTexture();

  get(kind: Kind, color: string): Parts & { belt: BufferGeometry } {
    const key = `${kind}:${color}`;
    let parts = this.parts.get(key);
    if (!parts) {
      const built = BUILDS[kind](color);
      const { long, tall, wide } = built.track;
      parts = { ...built, belt: trackShape(long, tall, wide) };
      this.parts.set(key, parts);
    }
    return parts;
  }
  newBelt(): Texture {
    const copy = this.belt.clone();
    copy.needsUpdate = true;
    return copy;
  }
  dispose(): void {
    this.belt.dispose();
    for (const { body, turret, barrel, twin, belt } of this.parts.values())
      for (const each of [body, turret, barrel, twin, belt]) each?.dispose();
  }
}

export type Pose = {
  x: number;
  z: number;
  hull: number;
  aim: number;
  speed: number;
  /** Tốc độ dọc theo thân xe, để biết xích quay xuôi hay ngược. */
  forward: number;
  level: number;
  isShielded: boolean;
  /** 0 tới 1: đang chui từ dưới đất lên. */
  rising: number;
};

/** Một chiếc xe tăng: thân, xích, tháp pháo quay, nòng giật, khiên và xác cháy. */
export class TankModel {
  readonly group = new Group();
  private readonly chassis = new Group();
  private readonly turret = new Group();
  private readonly gun = new Group();
  private readonly paint: MeshPhongMaterial;
  private readonly belts: { mesh: Mesh; texture: Texture }[] = [];
  private readonly single: Mesh;
  private readonly twin: Mesh | null;
  private readonly shield: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly pivot: [number, number];
  private readonly scale: number;
  private recoil = 0;
  private flash = 0;
  private lean = 0;
  private lastForward = 0;
  private lid: {
    y: number;
    vy: number;
    x: number;
    z: number;
    vx: number;
    vz: number;
    spin: number;
    roll: number;
  } | null = null;
  isWrecked = false;

  constructor(shapes: TankShapes, kind: Kind, color: string) {
    const { body, turret, barrel, twin, belt, track, pivot, scale } = shapes.get(kind, color);
    this.pivot = pivot;
    this.scale = scale;
    this.paint = new MeshPhongMaterial({ vertexColors: true, shininess: 46, specular: "#4a5058" });
    const mesh = (geometry: BufferGeometry, material: Material = this.paint) => {
      const made = new Mesh(geometry, material);
      made.castShadow = made.receiveShadow = true;
      return made;
    };
    for (const side of [-1, 1]) {
      const texture = shapes.newBelt();
      const strip = mesh(belt, new MeshPhongMaterial({ map: texture, shininess: 20 }));
      strip.position.z = side * track.side;
      this.belts.push({ mesh: strip, texture });
    }
    this.single = mesh(barrel);
    this.twin = twin && mesh(twin);
    this.gun.add(this.single, ...(this.twin ? [this.twin] : []));
    this.gun.position.set(0.3, 0.17, 0);
    this.turret.add(mesh(turret), this.gun);
    this.turret.position.set(pivot[0], pivot[1], 0);
    this.chassis.add(mesh(body), ...this.belts.map((strip) => strip.mesh));
    this.shield = new Mesh(new SphereGeometry(1.18, 28, 18), shieldMaterial());
    this.shield.position.y = 0.5;
    this.shield.visible = false;
    this.group.add(this.chassis, this.turret, this.shield);
    this.group.scale.setScalar(scale);
  }

  fire(isHeavy: boolean): void {
    this.recoil = isHeavy ? 1.6 : 1;
  }
  hit(): void {
    this.flash = 1;
  }

  /** Nổ tung: tháp pháo bật lên trời, thân cháy đen nằm lại. */
  wreck(): void {
    if (this.isWrecked) return;
    this.isWrecked = true;
    this.paint.color.set("#3d3a3c");
    const turn = Math.random() * 6;
    this.lid = {
      y: this.pivot[1],
      vy: 8.5,
      x: this.pivot[0],
      z: 0,
      vx: Math.cos(turn) * 1.5,
      vz: Math.sin(turn) * 1.5,
      spin: 7 + Math.random() * 4,
      roll: 0,
    };
  }
  restore(): void {
    if (!this.isWrecked) return;
    this.isWrecked = false;
    this.lid = null;
    this.paint.color.set("#ffffff");
    this.turret.position.set(this.pivot[0], this.pivot[1], 0);
    this.turret.rotation.set(0, 0, 0);
    this.lastForward = this.lean = 0;
  }

  update(pose: Pose, elapsed: number, seconds: number): void {
    const { group, chassis, turret, gun } = this;
    group.position.set(pose.x, (pose.rising - 1) * 1.4 * this.scale, pose.z);
    group.scale.setScalar(this.scale * (0.6 + pose.rising * 0.4));
    chassis.rotation.y = -pose.hull;
    this.flash = Math.max(0, this.flash - elapsed * 7);
    this.paint.emissive.setScalar(this.flash * 0.85);
    this.shield.visible = pose.isShielded && !this.isWrecked;
    this.shield.material.uniforms.time!.value = seconds;
    if (this.lid) return this.tossLid(elapsed);

    this.recoil *= Math.exp(-elapsed * 11);
    // Tăng ga thì chổng mũi, phanh thì chúi xuống.
    const push = (pose.forward - this.lastForward) / Math.max(elapsed, 0.008);
    this.lastForward = pose.forward;
    const wish = Math.max(-0.1, Math.min(0.1, push * 0.006));
    this.lean += (wish - this.lean) * (1 - Math.exp(-elapsed * 9));
    const shiver = pose.speed > 0.4 ? Math.sin(seconds * 38) * 0.008 : 0;
    chassis.rotation.z = this.lean;
    chassis.position.y = shiver;
    const off = -pose.hull;
    turret.position.set(
      Math.cos(off) * this.pivot[0],
      this.pivot[1] + shiver,
      -Math.sin(off) * this.pivot[0],
    );
    turret.rotation.set(0, -pose.aim, 0);
    gun.position.x = 0.3 - this.recoil * 0.26;
    if (this.twin) {
      const isTwin = pose.level >= TWIN_LEVEL;
      this.twin.visible = isTwin;
      this.single.visible = !isTwin;
    }
    for (const { texture } of this.belts) texture.offset.y -= (pose.forward * elapsed) / 0.26;
  }

  private tossLid(elapsed: number): void {
    const lid = this.lid!;
    if (lid.y <= 0.16 && lid.vy <= 0) return;
    lid.vy -= 21 * elapsed;
    lid.y = Math.max(0.16, lid.y + lid.vy * elapsed);
    lid.x += lid.vx * elapsed;
    lid.z += lid.vz * elapsed;
    lid.roll += lid.spin * elapsed;
    this.turret.position.set(lid.x, lid.y, lid.z);
    if (lid.y > 0.16) this.turret.rotation.set(lid.roll, lid.roll * 0.6, 0);
    else this.turret.rotation.set(0.35, lid.roll, 0.2);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.paint.dispose();
    // Vỏ hình khối dùng chung nên để TankShapes dọn.
    for (const { mesh, texture } of this.belts) {
      texture.dispose();
      (mesh.material as Material).dispose();
    }
    disposeTree(this.shield);
  }
}

const shieldMaterial = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { time: { value: 0 }, tint: { value: new Color("#5fd8ff") } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal2; varying vec3 vEye; varying vec3 vSpot;
      void main() {
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        vNormal2 = normalize(normalMatrix * normal); vEye = normalize(-seen.xyz); vSpot = position;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform vec3 tint;
      varying vec3 vNormal2; varying vec3 vEye; varying vec3 vSpot;
      void main() {
        float rim = pow(1.0 - abs(dot(vNormal2, vEye)), 1.7);
        float band = smoothstep(0.9, 1.0, sin(vSpot.y * 9.0 - time * 5.0));
        gl_FragColor = vec4(tint, rim * 0.95 + band * 0.22 + 0.07);
      }`,
  });
