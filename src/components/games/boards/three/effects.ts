import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Points,
  ShaderMaterial,
} from "three";

type Particle = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  growth: number;
  gravity: number;
  color: Color;
  alpha: number;
};
type Burst = Partial<Omit<Particle, "color" | "age">> & { color: string; spread?: number };

const VERTEX = /* glsl */ `
  attribute vec4 tint; attribute float size; uniform float scale; varying vec4 vTint;
  void main() {
    vTint = tint;
    vec4 spot = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / max(0.1, -spot.z);
    gl_Position = projectionMatrix * spot;
  }`;
const FRAGMENT = /* glsl */ `
  varying vec4 vTint; uniform float hardness;
  void main() {
    float edge = length(gl_PointCoord - 0.5) * 2.0;
    float alpha = (1.0 - smoothstep(hardness, 1.0, edge)) * vTint.a;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vTint.rgb, alpha);
    #include <colorspace_fragment>
  }`;

/** Một mẻ hạt tròn: khói, tia lửa, giấy màu. Hết chỗ thì hạt cũ nhất bị thay. */
class Cloud {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly particles: Particle[] = [];
  private readonly position: BufferAttribute;
  private readonly tint: BufferAttribute;
  private readonly size: BufferAttribute;

  constructor(
    private readonly capacity: number,
    isGlowing: boolean,
  ) {
    const attribute = (width: number) => {
      const buffer = new BufferAttribute(new Float32Array(capacity * width), width);
      buffer.setUsage(DynamicDrawUsage);
      return buffer;
    };
    [this.position, this.tint, this.size] = [attribute(3), attribute(4), attribute(1)];
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("tint", this.tint);
    geometry.setAttribute("size", this.size);
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: isGlowing ? AdditiveBlending : NormalBlending,
        uniforms: { scale: { value: 400 }, hardness: { value: isGlowing ? 0.1 : 0.55 } },
      }),
    );
    this.points.frustumCulled = false;
  }

  add(particle: Particle): void {
    if (this.particles.length >= this.capacity) this.particles.shift();
    this.particles.push(particle);
  }

  clear(): void {
    this.particles.length = 0;
  }

  update(elapsed: number): void {
    let alive = 0;
    for (const p of this.particles) {
      p.age += elapsed;
      if (p.age >= p.life) continue;
      p.vy -= p.gravity * elapsed;
      p.x += p.vx * elapsed;
      p.y += p.vy * elapsed;
      p.z += p.vz * elapsed;
      p.size += p.growth * elapsed;
      const fade = 1 - p.age / p.life;
      this.position.setXYZ(alive, p.x, p.y, p.z);
      this.tint.setXYZW(alive, p.color.r, p.color.g, p.color.b, p.alpha * fade);
      this.size.setX(alive, p.size);
      this.particles[alive++] = p;
    }
    this.particles.length = alive;
    this.points.geometry.setDrawRange(0, alive);
    this.position.needsUpdate = this.tint.needsUpdate = this.size.needsUpdate = true;
  }
}

const SKIDS = 700;

/** Mọi hiệu ứng ngắn: khói bánh xe, tia lửa drift, nổ, giấy màu và vệt lốp trên đường. */
export class Effects {
  readonly group = new Group();
  private readonly puffs = new Cloud(420, false);
  private readonly sparks = new Cloud(520, true);
  private readonly skid: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly skidPositions: BufferAttribute;
  private nextSkid = 0;
  private readonly tracks = new Map<string, [number, number, number]>();

  /** `track` là màu và độ đậm của vệt bánh in xuống đất. */
  constructor(track: { color: string; opacity: number } = { color: "#0c0d12", opacity: 0.38 }) {
    const geometry = new BufferGeometry();
    this.skidPositions = new BufferAttribute(new Float32Array(SKIDS * 18), 3);
    this.skidPositions.setUsage(DynamicDrawUsage);
    geometry.setAttribute("position", this.skidPositions);
    this.skid = new Mesh(
      geometry,
      new MeshBasicMaterial({
        ...track,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.skid.frustumCulled = false;
    this.group.add(this.skid, this.puffs.points, this.sparks.points);
  }

  /** `height` là số điểm ảnh theo chiều cao khung hình, để hạt to đúng theo khoảng cách. */
  resize(height: number, fov: number): void {
    const scale = height / (2 * Math.tan((fov * Math.PI) / 360));
    for (const { points } of [this.puffs, this.sparks])
      points.material.uniforms.scale!.value = scale;
  }

  clear(): void {
    this.puffs.clear();
    this.sparks.clear();
    this.tracks.clear();
    (this.skidPositions.array as Float32Array).fill(0);
    this.skidPositions.needsUpdate = true;
  }

  update(elapsed: number): void {
    this.puffs.update(elapsed);
    this.sparks.update(elapsed);
  }

  puff(at: [number, number, number], burst: Burst, count = 1): void {
    this.emit(
      this.puffs,
      at,
      { life: 0.7, size: 0.7, growth: 2.2, alpha: 0.5, gravity: -0.8, ...burst },
      count,
    );
  }

  spark(at: [number, number, number], burst: Burst, count = 1): void {
    this.emit(
      this.sparks,
      at,
      { life: 0.35, size: 0.28, growth: -0.2, alpha: 1, gravity: 9, ...burst },
      count,
    );
  }

  explode(at: [number, number, number]): void {
    this.spark(at, { color: "#ffd35c", spread: 13, vy: 5, size: 0.9, life: 0.6 }, 34);
    this.spark(
      at,
      { color: "#ff6a1a", spread: 8, vy: 3, size: 2.4, life: 0.45, growth: 3, gravity: 0 },
      14,
    );
    this.puff(at, { color: "#4a4550", spread: 4, vy: 2, size: 1.6, life: 1.1, growth: 3 }, 12);
  }

  confetti(at: [number, number, number]): void {
    for (const color of ["#ff4d6d", "#ffd23c", "#38c6ff", "#5ee08a", "#b57bff"]) {
      this.puff(
        at,
        { color, spread: 9, vy: 11, size: 0.34, life: 2.6, growth: 0, gravity: 9, alpha: 1 },
        9,
      );
    }
  }

  /** Nối tiếp vệt lốp của một bánh; `null` là nhấc bánh lên. */
  mark(wheel: string, at: [number, number, number] | null, heading: number): void {
    const before = this.tracks.get(wheel);
    if (!at) return void this.tracks.delete(wheel);
    if (before && Math.hypot(at[0] - before[0], at[2] - before[2]) < 0.6) return;
    this.tracks.set(wheel, at);
    if (!before || Math.hypot(at[0] - before[0], at[2] - before[2]) > 6) return;
    const [dx, dz] = [Math.cos(heading) * 0.16, -Math.sin(heading) * 0.16];
    const [ax, ay, az] = before;
    const [bx, by, bz] = at;
    const quad = [
      ax - dx,
      ay,
      az - dz,
      ax + dx,
      ay,
      az + dz,
      bx - dx,
      by,
      bz - dz,
      ax + dx,
      ay,
      az + dz,
      bx + dx,
      by,
      bz + dz,
      bx - dx,
      by,
      bz - dz,
    ];
    (this.skidPositions.array as Float32Array).set(quad, this.nextSkid * 18);
    this.nextSkid = (this.nextSkid + 1) % SKIDS;
    this.skidPositions.needsUpdate = true;
  }

  private emit(
    cloud: Cloud,
    [x, y, z]: [number, number, number],
    burst: Burst,
    count: number,
  ): void {
    const { spread = 1, color, vx = 0, vy = 0, vz = 0, life = 1 } = burst;
    const jitter = () => (Math.random() - 0.5) * 2 * spread;
    for (let i = 0; i < count; i++) {
      cloud.add({
        size: 1,
        growth: 0,
        gravity: 0,
        alpha: 1,
        ...burst,
        x: x + jitter() * 0.06,
        y: y + Math.random() * 0.12,
        z: z + jitter() * 0.06,
        vx: vx + jitter(),
        vy: vy + jitter() * 0.6,
        vz: vz + jitter(),
        age: 0,
        life: life * (0.7 + Math.random() * 0.6),
        color: new Color(color),
      });
    }
  }
}
