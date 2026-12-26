import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type BufferGeometry,
  type CanvasTexture,
  type Material,
  type Texture,
} from "three";
import { TOP_SPEED } from "@/games/racing/physics";
import { ball, box, cone, merge, paint, round, tube } from "./shapes";
import { canvasTexture, softDot } from "./textures";

/** Mọi thứ cần biết để vẽ một chiếc xe ở khung hình này. */
export type Pose = {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Độ dốc của đường theo hướng xe. */
  pitch: number;
  speed: number;
  steer: number;
  drift: number;
  level: number;
  isBoosted: boolean;
  spin: number;
  isSlow: boolean;
  isShielded: boolean;
  isOffRoad: boolean;
};

const WHEELS = [
  { x: 0.98, z: 1.12, radius: 0.4, isFront: true },
  { x: -0.98, z: 1.12, radius: 0.4, isFront: true },
  { x: 1.02, z: -1.08, radius: 0.47, isFront: false },
  { x: -1.02, z: -1.08, radius: 0.47, isFront: false },
] as const;
const SPIN_TICKS = 24;
export const LEVEL_COLORS = ["#ffffff", "#4fc3ff", "#ffa726", "#e45cff"] as const;

/** Khối thân xe: vẽ dáng nhìn ngang rồi kéo dày ra hai bên. */
function profile(points: [number, number][], width: number, color: string): BufferGeometry {
  const shape = new Shape();
  points.forEach(([z, y], index) => (index ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  const geometry = new ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSize: 0.09,
    bevelThickness: 0.09,
    bevelSegments: 2,
  });
  // Hình vẽ trong mặt phẳng (z, y): xoay để trục ngang của hình thành chiều dài xe.
  return paint(geometry.translate(0, 0, -width / 2).rotateY(-Math.PI / 2), color);
}

function bodyGeometry(color: string): BufferGeometry {
  const dark = `#${new Color(color).multiplyScalar(0.55).getHexString()}`;
  const parts = [
    profile(
      [
        [-1.45, 0.3],
        [1.3, 0.26],
        [1.95, 0.32],
        [1.9, 0.5],
        [1.1, 0.72],
        [0.45, 0.62],
        [-0.5, 0.58],
        [-1.45, 0.72],
      ],
      0.95,
      color,
    ),
    // Hông xe hai bên.
    ...[-0.78, 0.78].map((x) =>
      profile(
        [
          [-0.72, 0.28],
          [0.62, 0.28],
          [0.45, 0.62],
          [-0.72, 0.68],
        ],
        0.34,
        color,
      ).translate(x, 0, 0),
    ),
    box(1.75, 0.14, 0.42, dark).translate(0, 0.3, 1.86),
    box(0.3, 0.05, 1.5, "#ffffff").translate(0, 0.72, 1.18).rotateX(0.02),
    // Trục bánh.
    box(1.8, 0.12, 0.14, "#2b2f3a").translate(0, 0.4, 1.12),
    box(1.9, 0.14, 0.16, "#2b2f3a").translate(0, 0.46, -1.08),
    // Ghế, động cơ, ống xả.
    profile(
      [
        [-0.72, 0.6],
        [0.1, 0.6],
        [0.1, 0.72],
        [-0.42, 0.78],
        [-0.62, 1.42],
        [-0.8, 1.42],
      ],
      0.66,
      "#22252f",
    ),
    box(0.86, 0.42, 0.52, "#3a3f4d").translate(0, 0.86, -1.18),
    box(0.94, 0.1, 0.58, "#c9cfda").translate(0, 1.1, -1.18),
    ...[-0.3, 0.3].map((x) =>
      tube(0.11, 0.14, 0.62, "#c9cfda", 10)
        .rotateX(Math.PI / 2)
        .translate(x, 0.8, -1.62),
    ),
    // Cánh gió sau.
    box(1.9, 0.09, 0.44, color).translate(0, 1.42, -1.55),
    ...[-0.93, 0.93].map((x) => box(0.08, 0.34, 0.52, dark).translate(x, 1.42, -1.55)),
    ...[-0.5, 0.5].map((x) => box(0.08, 0.5, 0.1, "#2b2f3a").translate(x, 1.16, -1.5)),
    // Đèn trước và sau.
    ...[-0.36, 0.36].map((x) => ball(0.11, "#fff6c9", 2).translate(x, 0.52, 1.95)),
    ...[-0.4, 0.4].map((x) => box(0.24, 0.12, 0.06, "#ff3b30").translate(x, 0.62, -1.6)),
    // Vô lăng.
    tube(0.25, 0.25, 0.05, "#22252f", 14).rotateX(1.05).translate(0, 1.02, 0.42),
  ];
  return merge(parts);
}

function driverGeometry(color: string): BufferGeometry {
  const suit = `#${new Color(color).lerp(new Color("#ffffff"), 0.72).getHexString()}`;
  return merge([
    round(0.36, suit, 12).scale(0.95, 1.15, 0.8).translate(0, 1.06, -0.24),
    ...[-0.34, 0.34].map((x) =>
      tube(0.085, 0.1, 0.62, suit, 7)
        .rotateX(1.25)
        .rotateY(x > 0 ? -0.35 : 0.35)
        .translate(x * 0.85, 1.08, 0.1),
    ),
    ...[-0.22, 0.22].map((x) => ball(0.105, "#22252f", 2).translate(x, 1.08, 0.38)),
    round(0.43, color, 20).translate(0, 1.72, -0.2),
    box(0.14, 0.06, 0.62, "#ffffff").translate(0, 2.13, -0.24),
    tube(0.445, 0.445, 0.12, "#ffffff", 20).translate(0, 1.6, -0.2),
  ]);
}

function wheelGeometry(radius: number): BufferGeometry {
  const width = radius * 0.95;
  const parts = [
    tube(radius, radius, width, "#1c1e26", 18).rotateZ(Math.PI / 2),
    tube(radius * 0.6, radius * 0.6, width * 1.06, "#e8ecf4", 14).rotateZ(Math.PI / 2),
    tube(radius * 0.2, radius * 0.2, width * 1.14, "#ffc93c", 8).rotateZ(Math.PI / 2),
  ];
  for (let i = 0; i < 5; i++) {
    parts.push(
      box(width * 1.09, radius * 0.92, radius * 0.16, "#7d8596")
        .translate(0, radius * 0.1, 0)
        .rotateX((i / 5) * Math.PI * 2),
    );
  }
  return merge(parts);
}

export class Kart {
  readonly group = new Group();
  private readonly tilt = new Group();
  private readonly wheels: { mount: Group; mesh: Mesh; radius: number; isFront: boolean }[] = [];
  private readonly flames: Mesh[] = [];
  private readonly shield: Mesh;
  private readonly glow: Sprite;
  private readonly badge: MeshBasicMaterial;
  private readonly face: MeshBasicMaterial;
  private readonly tag: Sprite | null;
  /** Mờ dần khi xe người khác ở sát máy quay, để không che đường. */
  private readonly fading: Material[];
  private roll = 0;
  private slide = 0;
  private hop = 0;
  private size = 1;
  private lastDrift = 0;
  private lastSpin = 0;

  constructor(
    readonly color: string,
    name: string | null,
    isNight: boolean,
  ) {
    const shiny = new MeshPhongMaterial({
      vertexColors: true,
      shininess: 70,
      specular: "#8a8a8a",
      emissive: isNight ? color : "#000000",
      emissiveIntensity: isNight ? 0.22 : 0,
    });
    const body = new Mesh(bodyGeometry(color), shiny);
    const driver = new Mesh(driverGeometry(color), shiny);
    body.castShadow = driver.castShadow = true;
    this.tilt.add(body, driver);

    const rubber = new MeshPhongMaterial({ vertexColors: true, shininess: 25 });
    for (const { x, z, radius, isFront } of WHEELS) {
      const mount = new Group();
      const mesh = new Mesh(wheelGeometry(radius), rubber);
      mesh.castShadow = true;
      mount.position.set(x, radius, z);
      mount.add(mesh);
      this.group.add(mount);
      this.wheels.push({ mount, mesh, radius, isFront });
    }

    const fire = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const flame = merge([
      cone(0.22, 1.5, "#ff6a1a", 9)
        .rotateX(-Math.PI / 2)
        .translate(0, 0, -0.7),
      cone(0.13, 1, "#ffe27a", 9)
        .rotateX(-Math.PI / 2)
        .translate(0, 0, -0.45),
    ]);
    for (const x of [-0.3, 0.3]) {
      const mesh = new Mesh(flame, fire);
      mesh.position.set(x, 0.8, -1.9);
      this.flames.push(mesh);
      this.tilt.add(mesh);
    }

    // Mặt con vật: một cái trước mũ, một cái sau lưng ghế để người đuổi theo nhận ra ai phía trước.
    this.face = new MeshBasicMaterial({ transparent: true, visible: false });
    this.badge = new MeshBasicMaterial({ transparent: true, visible: false });
    const front = new Mesh(new CircleGeometry(0.33, 24), this.face);
    front.position.set(0, 1.7, 0.25);
    const back = new Mesh(new CircleGeometry(0.36, 24), this.badge);
    back.position.set(0, 1.78, -0.66);
    back.rotation.y = Math.PI;
    this.tilt.add(front, back);

    this.shield = new Mesh(
      new SphereGeometry(2.25, 24, 16),
      new MeshPhongMaterial({
        color: "#7fe3ff",
        emissive: "#2aa9e0",
        transparent: true,
        opacity: 0.32,
        shininess: 140,
        specular: "#ffffff",
        depthWrite: false,
      }),
    );
    this.shield.position.y = 0.9;
    this.glow = new Sprite(
      new SpriteMaterial({
        map: dot(),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.glow.position.set(0, 0.35, -1.2);
    this.glow.visible = false;
    this.tag = name === null ? null : nameTag(name, color);
    if (this.tag) this.group.add(this.tag);
    this.group.add(this.tilt, this.shield, this.glow, blobShadow());
    this.group.rotation.order = "YXZ";
    this.fading = name === null ? [] : [shiny, rubber, this.face, this.badge];
    for (const material of this.fading) material.transparent = true;
  }

  setFace(texture: CanvasTexture): void {
    for (const material of [this.face, this.badge]) {
      material.map = texture;
      material.visible = true;
      material.needsUpdate = true;
    }
  }

  update(pose: Pose, seconds: number, elapsed: number): void {
    const ease = (rate: number) => 1 - Math.exp(-rate * elapsed);
    if (pose.drift !== 0 && this.lastDrift === 0) this.hop = 1;
    if (pose.spin > 0 && this.lastSpin === 0) this.hop = 1.6;
    this.lastDrift = pose.drift;
    this.lastSpin = pose.spin;
    this.hop = Math.max(0, this.hop - elapsed * 3.6);
    this.size += ((pose.isSlow ? 0.62 : 1) - this.size) * ease(9);
    this.slide += (-pose.drift * 0.42 - this.slide) * ease(9);
    const lean = (-pose.steer * 0.07 - pose.drift * 0.06) * Math.min(1, pose.speed / 14);
    this.roll += (lean - this.roll) * ease(10);

    const jolt = Math.min(1, pose.speed / TOP_SPEED);
    const rough = pose.isOffRoad ? 0.09 : 0.012;
    const bounce = Math.sin(seconds * 47) * rough * jolt;
    const lift = Math.sin(Math.min(1, this.hop) * Math.PI) * 0.42 * Math.max(1, this.hop);
    const whirl = pose.spin > 0 ? (1 - pose.spin / SPIN_TICKS) * Math.PI * 4 : 0;
    this.group.position.set(pose.x, pose.y, pose.z);
    this.group.rotation.set(-pose.pitch, pose.heading + this.slide + whirl, 0);
    this.group.scale.setScalar(this.size);
    this.tilt.position.y = bounce + lift;
    this.tilt.rotation.set(pose.isBoosted ? -0.07 : bounce * 0.6, 0, this.roll);

    for (const { mount, mesh, radius, isFront } of this.wheels) {
      mesh.rotation.x += (pose.speed / radius) * elapsed;
      mount.position.y = radius + lift;
      if (isFront) mount.rotation.y = -pose.steer * 0.42 - this.slide * 0.8;
    }
    for (const flame of this.flames) {
      flame.visible = pose.isBoosted;
      flame.scale.set(1, 1, 0.85 + Math.sin(seconds * 61 + flame.position.x) * 0.25);
    }
    this.shield.visible = pose.isShielded;
    this.shield.scale.setScalar(1 + Math.sin(seconds * 6) * 0.03);
    this.glow.visible = pose.drift !== 0 && pose.level > 0;
    if (this.glow.visible) {
      this.glow.material.color.set(LEVEL_COLORS[pose.level]!);
      this.glow.scale.setScalar(2.4 + Math.sin(seconds * 40) * 0.5);
    }
  }

  /**
   * `distance` là khoảng cách tới máy quay, `focus` là khoảng cách của xe đang theo dõi: xe chen vào
   * giữa thì mờ đi. Thẻ tên giữ cỡ vừa mắt ở mọi khoảng cách, ẩn khi quá xa
   * hoặc sát máy quay.
   */
  see(distance: number, focus: number): void {
    if (!this.tag) return;
    const opacity = Math.max(0.15, Math.min(1, (distance - focus + 4.2) / 3.4));
    this.shield.visible &&= opacity > 0.6;
    for (const material of this.fading) material.opacity = opacity;
    this.tag.visible = distance > 9 && distance < 75;
    const size = Math.max(0.55, Math.min(3.2, distance * 0.055));
    this.tag.scale.set(size * 2.9, size * 0.72, 1);
    this.tag.position.y = 2.9 + size * 0.3;
  }
}

let sharedDot: Texture | null = null;
const dot = () => (sharedDot ??= softDot());

function blobShadow(): Mesh {
  const mesh = new Mesh(
    new PlaneGeometry(3.6, 5).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      map: dot(),
      color: "#000000",
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  mesh.position.y = 0.07;
  mesh.renderOrder = 1;
  return mesh;
}

function nameTag(name: string, color: string): Sprite {
  const map = canvasTexture(348, 86, (ctx, width, height) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(3, 3, width - 6, height - 6, 40);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = 46;
    do ctx.font = `800 ${size}px system-ui, sans-serif`;
    while (ctx.measureText(name).width > width - 50 && --size > 22);
    ctx.fillText(name, width / 2, height / 2 + 3, width - 50);
  });
  const material = new SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false });
  const sprite = new Sprite(material);
  sprite.renderOrder = 5;
  return sprite;
}

/** Giải phóng bộ nhớ card đồ hoạ của cả một nhánh cảnh. */
export function disposeTree(root: Group | Mesh): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<Mesh>;
    geometry?.dispose();
    for (const each of [material ?? []].flat()) {
      (each as MeshBasicMaterial).map?.dispose();
      each.dispose();
    }
  });
}
