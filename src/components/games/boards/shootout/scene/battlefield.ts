import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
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
  Sprite,
  SpriteMaterial,
  Vector3,
  type Texture,
} from "three";
import { ARENAS, type Arena, type MapId } from "@/games/shootout/maps";
import { canvasTexture, softDot } from "../../three/kit";
import { ball, box, cone, merge, tube } from "../../three/shapes";
import { createSky, type SkyTheme } from "../../three/sky";
import { drawBlock } from "./blocks";
import { Builder } from "./builder";
import { groundTexture, neonSign, windowsTexture } from "./textures";

type Theme = SkyTheme & {
  fog: [string, number, number];
  hemi: [string, string, number];
  light: number;
  ambient: number;
};

const THEMES: Record<MapId, Theme> = {
  harbor: {
    sky: { top: "#2a7fd8", middle: "#76bdf0", horizon: "#d9f0fb" },
    sun: { color: "#fff0cf", direction: [0.55, 0.78, 0.36] },
    isNight: false,
    fog: ["#cfe8f5", 60, 210],
    hemi: ["#dcefff", "#8f8a80", 1.5],
    light: 2.5,
    ambient: 0.25,
  },
  oldtown: {
    sky: { top: "#3d62b8", middle: "#f0a26a", horizon: "#ffdca0" },
    sun: { color: "#ffcf8a", direction: [-0.62, 0.52, 0.42] },
    isNight: false,
    fog: ["#ffd9a8", 50, 170],
    hemi: ["#ffe6c4", "#8a6a55", 1.45],
    light: 2.5,
    ambient: 0.3,
  },
  rooftop: {
    sky: { top: "#0a0d2c", middle: "#2a2468", horizon: "#8a3f86" },
    sun: { color: "#cfdcff", direction: [0.45, 0.7, -0.5] },
    isNight: true,
    fog: ["#3a2a66", 70, 260],
    hemi: ["#aebcff", "#7a4f8f", 1.9],
    light: 1.7,
    ambient: 0.55,
  },
};

const GROUNDS: Record<MapId, (ctx: CanvasRenderingContext2D, arena: Arena) => void> = {
  harbor: (ctx, { halfX, halfZ }) => {
    ctx.fillStyle = "#8f979f";
    ctx.fillRect(-halfX, -halfZ, halfX * 2, halfZ * 2);
    for (let x = -halfX; x < halfX; x += 4)
      for (let z = -halfZ; z < halfZ; z += 4) {
        ctx.fillStyle = `rgb(${x % 8 ? 40 : 255} ${x % 8 ? 50 : 255} 60 / ${Math.random() * 0.07})`;
        ctx.fillRect(x, z, 4, 4);
        ctx.strokeStyle = "rgb(60 66 74 / 0.5)";
        ctx.lineWidth = 0.05;
        ctx.strokeRect(x, z, 4, 4);
      }
    // Vạch sơn làn xe, mũi tên và số ô.
    ctx.strokeStyle = "#ffd23c";
    ctx.lineWidth = 0.16;
    ctx.setLineDash([1.2, 0.8]);
    ctx.strokeRect(-halfX + 1.4, -halfZ + 1.4, halfX * 2 - 2.8, halfZ * 2 - 2.8);
    ctx.setLineDash([]);
    ctx.strokeRect(-3.4, -3.4, 6.8, 6.8);
    ctx.fillStyle = "rgb(255 255 255 / 0.75)";
    ctx.font = "900 2.2px system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const [text, x, z] of [
      ["A1", -13, 13.6],
      ["B2", 13, -12.6],
      ["C3", -16, -0.4],
      ["D4", 16, 1.6],
    ] as const)
      ctx.fillText(text, x, z);
    stain(ctx, halfX, halfZ, "35 32 30", 26);
  },
  oldtown: (ctx, { halfX, halfZ }) => {
    ctx.fillStyle = "#a98d72";
    ctx.fillRect(-halfX, -halfZ, halfX * 2, halfZ * 2);
    const shades = ["#c4a888", "#b89a7a", "#cdb394", "#ab8e70", "#bfa184"];
    for (let row = 0; row < halfZ * 4; row++)
      for (let column = -1; column < halfX * 2.6; column++) {
        ctx.fillStyle = shades[Math.floor(Math.random() * shades.length)]!;
        const x = -halfX + column * 0.8 + (row % 2) * 0.4;
        ctx.beginPath();
        ctx.roundRect(x + 0.03, -halfZ + row * 0.5 + 0.03, 0.74, 0.44, 0.1);
        ctx.fill();
      }
    // Vòng gạch hoa quanh đài phun nước.
    for (const [r, color] of [
      [5.4, "#8b5a3c"],
      [5, "#e6cfa9"],
      [3.6, "#b5533c"],
      [3.2, "#e6cfa9"],
    ] as const) {
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = "#b5533c";
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle - 0.12) * 3.8, Math.sin(angle - 0.12) * 3.8);
      ctx.lineTo(Math.cos(angle) * 4.8, Math.sin(angle) * 4.8);
      ctx.lineTo(Math.cos(angle + 0.12) * 3.8, Math.sin(angle + 0.12) * 3.8);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    stain(ctx, halfX, halfZ, "70 45 25", 18);
  },
  rooftop: (ctx, { halfX, halfZ }) => {
    ctx.fillStyle = "#4b5584";
    ctx.fillRect(-halfX, -halfZ, halfX * 2, halfZ * 2);
    for (let x = -halfX; x < halfX; x += 2)
      for (let z = -halfZ; z < halfZ; z += 2) {
        ctx.fillStyle = `rgb(255 255 255 / ${Math.random() * 0.06})`;
        ctx.fillRect(x, z, 2, 2);
        ctx.strokeStyle = "rgb(20 24 60 / 0.4)";
        ctx.lineWidth = 0.05;
        ctx.strokeRect(x, z, 2, 2);
      }
    ctx.strokeStyle = "#ff5fc8";
    ctx.lineWidth = 0.14;
    ctx.strokeRect(-halfX + 1, -halfZ + 1, halfX * 2 - 2, halfZ * 2 - 2);
    ctx.strokeStyle = "#3fe0ff";
    ctx.strokeRect(-5.6, -5.6, 11.2, 11.2);
    stain(ctx, halfX, halfZ, "15 15 40", 20);
  },
};

function stain(
  ctx: CanvasRenderingContext2D,
  halfX: number,
  halfZ: number,
  color: string,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const [x, z] = [(Math.random() * 2 - 1) * halfX, (Math.random() * 2 - 1) * halfZ];
    const r = 0.6 + Math.random() * 2.6;
    const spot = ctx.createRadialGradient(x, z, 0, x, z, r);
    spot.addColorStop(0, `rgb(${color} / 0.26)`);
    spot.addColorStop(1, `rgb(${color} / 0)`);
    ctx.fillStyle = spot;
    ctx.fillRect(x - r, z - r, r * 2, r * 2);
  }
}

/** Sân đấu: trời, đất, vật cản, và cảnh xa chỉ để ngắm. */
export class Battlefield {
  readonly scene = new Scene();
  private readonly sun: DirectionalLight;
  private readonly moving: ((seconds: number) => void)[] = [];

  constructor(map: MapId, isFine: boolean) {
    const { scene } = this;
    const theme = THEMES[map];
    const arena = ARENAS[map];
    scene.fog = new Fog(...theme.fog);
    scene.add(
      createSky(theme),
      new HemisphereLight(...theme.hemi),
      new AmbientLight("#ffffff", theme.ambient),
    );
    this.sun = new DirectionalLight(theme.sun.color, theme.light);
    const reach = Math.hypot(arena.halfX, arena.halfZ) + 1;
    this.sun.position.set(...theme.sun.direction).multiplyScalar(60);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(isFine ? 2048 : 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 10,
      far: 110,
    });
    scene.add(this.sun);

    const texture = groundTexture(arena.halfX, arena.halfZ, isFine ? 46 : 28, (ctx) =>
      GROUNDS[map](ctx, arena),
    );
    const ground = new Mesh(
      new PlaneGeometry(arena.halfX * 2, arena.halfZ * 2),
      new MeshLambertMaterial({ map: texture }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const build = new Builder();
    for (const block of arena.blocks) drawBlock(build, block, map);
    this.decorate[map](build, arena);
    scene.add(build.build());
  }

  animate(seconds: number): void {
    for (const move of this.moving) move(seconds);
  }

  dropShadows(): void {
    this.sun.castShadow = false;
  }

  private readonly decorate: Record<MapId, (build: Builder, arena: Arena) => void> = {
    harbor: (build) => {
      this.sea("#1f7fb0", "#5fc4e4", -1.6);
      const far = new Group();
      far.add(crane("#e2523a", -34, -44, 0.3), crane("#2f78c4", 6, -52, -0.1));
      far.add(crane("#e8a02c", 44, -36, -0.6), cargoShip(-6, 62), cargoShip(-88, -20, Math.PI / 2));
      this.scene.add(far);
      this.gulls(9);
      // Bến phía sau tường, để không thấy tường mọc thẳng từ biển.
      build.box(0, -1.8, 0, 52, 1.76, 42, { skin: "concrete", color: "#a5abb2", tile: 4 });
      for (const [x, z] of [
        [-19, -16.4],
        [19, 16.4],
        [-10, 16.4],
        [10, -16.4],
      ] as const)
        build.add(
          tube(0.07, 0.1, 6.4, "#4a525c", 8).translate(x, 3.2, z),
          box(1.6, 0.1, 0.3, "#4a525c").translate(x, 6.3, z),
          box(0.5, 0.08, 0.26, "#fff6cf").translate(x + 0.55, 6.22, z),
        );
      // Vô lăng cẩu nhỏ trên bệ giữa.
      build.add(
        tube(0.05, 0.05, 1.1, "#d9482f", 8).translate(-2.1, 2.15, -2.1),
        tube(0.05, 0.05, 1.1, "#d9482f", 8).translate(2.1, 2.15, 2.1),
      );
    },
    oldtown: (build, { halfX, halfZ }) => {
      build.box(0, -0.4, 0, 150, 0.36, 150, {
        skin: "plaster",
        color: "#b98f63",
        tile: 8,
        shade: 1,
      });
      // Dãy phố bên ngoài.
      let index = 0;
      for (const [x, z, w, d] of streetHouses(halfX, halfZ)) {
        const h = 5 + ((index * 37) % 5) * 0.7;
        const color = ["#f2c14e", "#e9a93a", "#f0d9a0", "#e8b98a", "#cfe0cf"][index % 5]!;
        build.box(x, 0, z, w, h, d, { skin: "plaster", color, tile: 5 });
        build.box(x, h, z, w + 0.9, 0.2, d + 0.9, {
          skin: "tiles",
          color: "#a04a32",
          tile: 1.4,
          shade: 1,
        });
        build.add(
          cone(1, 1.7, "#a8523a", 4)
            .rotateY(Math.PI / 4)
            .scale((w + 0.8) * 0.71, 1, (d + 0.8) * 0.71)
            .translate(x, h + 1, z),
        );
        index++;
      }
      for (const [x, z] of [
        [-24, -8],
        [25, 9],
        [-9, 23],
        [12, -23.5],
      ] as const)
        build.add(...tree(x, z, 7.5));
      this.lanterns(halfX, halfZ);
    },
    rooftop: (build) => {
      this.city();
      build.box(0, -30, 0, 42, 29.96, 34, { skin: "brick", color: "#5b5480", tile: 4 });
      this.sign("GÓC CHƠI", "#ff4fc4", "#1c1244", [1.4, 2.7, -10.6 + 0.27], 6.1, 0);
      this.sign("GÓC CHƠI", "#ff4fc4", "#1c1244", [1.4, 2.7, -10.6 - 0.27], 6.1, Math.PI);
      this.sign("BÚN BÒ", "#ffd23c", "#3a1230", [-1.4, 2.7, 10.6 - 0.27], 6.1, Math.PI);
      this.sign("BÚN BÒ", "#ffd23c", "#3a1230", [-1.4, 2.7, 10.6 + 0.27], 6.1, 0);
      for (const side of [-1, 1]) {
        const face = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        this.sign("CÀ PHÊ", "#3fe0ff", "#0c2247", [-15.4 + side * 0.27, 2.7, -11], 4.8, face);
        this.sign("KARAOKE", "#8dff6a", "#12301f", [15.4 + side * 0.27, 2.7, 11], 4.8, face);
      }
      this.helipad();
      for (const [x, z] of [
        [-19.4, -15.4],
        [19.4, 15.4],
        [-19.4, 15.4],
        [19.4, -15.4],
      ] as const) {
        build.add(tube(0.05, 0.08, 3.4, "#39436b", 8).translate(x, 1.7, z));
        this.glow([x, 3.5, z], "#ff5a5a", 1.5, true);
      }
    },
  };

  private sea(deep: string, light: string, y: number): void {
    const texture = canvasTexture(256, 256, (ctx, size) => {
      ctx.fillStyle = deep;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = light;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 3;
      for (let i = 0; i < 26; i++) {
        const [x, z] = [Math.random() * size, Math.random() * size];
        ctx.beginPath();
        ctx.moveTo(x, z);
        ctx.quadraticCurveTo(x + 18, z - 8, x + 36 + Math.random() * 20, z);
        ctx.stroke();
      }
    });
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(34, 34);
    const mesh = new Mesh(new PlaneGeometry(460, 460), new MeshLambertMaterial({ map: texture }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    this.scene.add(mesh);
    this.moving.push((seconds) =>
      texture.offset.set(seconds * 0.012, Math.sin(seconds * 0.2) * 0.05),
    );
  }

  private gulls(count: number): void {
    const wing = merge([
      box(0.9, 0.05, 0.28, "#ffffff").translate(0.48, 0.08, 0),
      box(0.9, 0.05, 0.28, "#ffffff").translate(-0.48, 0.08, 0),
      ball(0.16, "#f3f6fa", 1).scale(1, 0.8, 2.1),
    ]);
    const birds = Array.from({ length: count }, (_, i) => {
      const bird = new Mesh(wing, new MeshLambertMaterial({ vertexColors: true }));
      this.scene.add(bird);
      return {
        bird,
        reach: 22 + i * 4,
        high: 13 + (i % 4) * 2.4,
        pace: 0.12 + (i % 3) * 0.03,
        at: i * 1.9,
      };
    });
    this.moving.push((seconds) => {
      for (const { bird, reach, high, pace, at } of birds) {
        const angle = seconds * pace + at;
        bird.position.set(
          Math.cos(angle) * reach,
          high + Math.sin(seconds + at),
          Math.sin(angle) * reach,
        );
        bird.rotation.set(0, -angle, Math.sin(seconds * 5 + at) * 0.22);
      }
    });
  }

  /** Dây đèn lồng giăng ngang phố. */
  private lanterns(halfX: number, halfZ: number): void {
    const colors = ["#ff4b3a", "#ffc83d", "#ff7ab8", "#4fc3d9", "#9bd45a"];
    const lamps: { at: Vector3; color: string }[] = [];
    const ropes = [];
    for (const [ax, az, bx, bz] of [
      [-halfX, -5, halfX, -1.5],
      [-halfX, 1.5, halfX, 5],
      [-4.5, -halfZ, 3, halfZ],
      [6, -halfZ, 14, halfZ],
      [-14, -halfZ, -6, halfZ],
    ] as const) {
      const [from, to] = [new Vector3(ax, 6.2, az), new Vector3(bx, 6.2, bz)];
      const count = 15;
      let last = from;
      for (let i = 1; i <= count; i++) {
        const at = from.clone().lerp(to, i / count);
        at.y -= Math.sin((i / count) * Math.PI) * 1.1;
        const middle = last.clone().add(at).multiplyScalar(0.5);
        const along = at.clone().sub(last);
        const rope = box(0.02, 0.02, along.length(), "#4a3524");
        rope.applyQuaternion(
          new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), along.normalize()),
        );
        ropes.push(rope.translate(middle.x, middle.y, middle.z));
        if (i < count) lamps.push({ at, color: colors[(i + lamps.length) % colors.length]! });
        last = at;
      }
    }
    this.scene.add(new Mesh(merge(ropes), new MeshBasicMaterial({ vertexColors: true })));
    const shape = merge([
      ball(0.27, "#ffffff", 2).scale(1, 0.92, 1),
      tube(0.11, 0.11, 0.08, "#5a3a1a", 10).translate(0, 0.26, 0),
      tube(0.11, 0.11, 0.08, "#5a3a1a", 10).translate(0, -0.26, 0),
      tube(0.03, 0.05, 0.28, "#ffd23c", 6).translate(0, -0.42, 0),
    ]);
    const mesh = new InstancedMesh(
      shape,
      new MeshBasicMaterial({ vertexColors: true }),
      lamps.length,
    );
    lamps.forEach(({ at, color }, i) => {
      mesh.setMatrixAt(i, new Matrix4().makeTranslation(at.x, at.y - 0.32, at.z));
      mesh.setColorAt(i, new Color(color));
    });
    this.scene.add(mesh);
    for (const { at, color } of lamps.filter((_, i) => i % 3 === 0))
      this.glow([at.x, at.y - 0.3, at.z], color, 1.7);
  }

  private glow(at: [number, number, number], color: string, size: number, blinks = false): void {
    const sprite = new Sprite(
      new SpriteMaterial({
        map: this.dot,
        color,
        transparent: true,
        opacity: 0.5,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    sprite.position.set(...at);
    sprite.scale.setScalar(size);
    this.scene.add(sprite);
    if (blinks)
      this.moving.push(
        (seconds) => (sprite.material.opacity = Math.sin(seconds * 3) > 0 ? 0.9 : 0.1),
      );
  }
  private readonly dot: Texture = softDot();

  /** Thành phố ban đêm bao quanh sân thượng. */
  private city(): void {
    const count = 120;
    const texture = windowsTexture();
    const towers = new InstancedMesh(
      new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      new MeshBasicMaterial({ map: texture }),
      count,
    );
    const matrix = new Matrix4();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 * 3;
      const far = 40 + Math.floor(i / 40) * 26 + ((i * 53) % 17);
      const high = 16 + ((i * 71) % 36) + Math.floor(i / 40) * 9;
      const width = 8 + ((i * 29) % 8);
      matrix.makeRotationY((i * 13) % 5);
      matrix.scale(new Vector3(width, high, width));
      matrix.setPosition(Math.cos(angle) * far, -30, Math.sin(angle) * far);
      towers.setMatrixAt(i, matrix);
      towers.setColorAt(i, new Color(["#ffffff", "#d5dcff", "#ffd9f2", "#bfe9ff"][i % 4]));
    }
    this.scene.add(towers);
    const street = new Mesh(
      new PlaneGeometry(420, 420),
      new MeshBasicMaterial({ color: "#1a1440" }),
    );
    street.rotation.x = -Math.PI / 2;
    street.position.y = -30;
    this.scene.add(street);
  }

  private sign(
    text: string,
    color: string,
    back: string,
    at: [number, number, number],
    width: number,
    turn: number,
  ): void {
    const mesh = new Mesh(
      new PlaneGeometry(width, 2.7),
      new MeshBasicMaterial({ map: neonSign(text, color, back) }),
    );
    mesh.position.set(...at);
    mesh.rotation.y = turn;
    this.scene.add(mesh);
  }

  private helipad(): void {
    const texture = canvasTexture(512, 512, (ctx, size) => {
      ctx.clearRect(0, 0, size, size);
      ctx.strokeStyle = "#ffe14a";
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * 0.42, 0, 7);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 290px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("H", size / 2, size / 2 + 14);
    });
    const mesh = new Mesh(
      new PlaneGeometry(7, 7),
      new MeshLambertMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.83;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }
}

function crane(color: string, x: number, z: number, turn: number): Mesh {
  const parts = [];
  for (const sx of [-5, 5])
    for (const sz of [-4, 4]) parts.push(box(0.9, 24, 0.9, color).translate(sx, 12, sz));
  parts.push(
    box(11.5, 1.2, 1, color).translate(0, 9, -4),
    box(11.5, 1.2, 1, color).translate(0, 9, 4),
    box(12, 1.6, 9.4, color).translate(0, 24, 0),
    box(2.4, 1.6, 44, color).translate(0, 26, 10),
    box(0.8, 11, 0.8, color).translate(0, 32, -3),
    box(0.25, 0.25, 26, "#e8edf2").rotateX(0.42).translate(0, 31.4, 9),
    box(3.4, 2.6, 3.4, "#f4f7fa").translate(0, 23, 16),
    box(0.12, 11, 0.12, "#3a3f47").translate(0, 19.5, 22),
    box(6, 2.5, 2.5, "#3b9a5f").translate(0, 13, 22),
  );
  const mesh = new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));
  mesh.position.set(x, -1.6, z);
  mesh.rotation.y = turn;
  return mesh;
}

function cargoShip(x: number, z: number, turn = 0): Mesh {
  const colors = ["#d9482f", "#2f78c4", "#e8a02c", "#3b9a5f", "#f0f3f6"];
  const parts = [
    box(64, 7, 13, "#24384f").translate(0, 2, 0),
    box(64.2, 1.6, 13.2, "#b5352b").translate(0, -0.6, 0),
    cone(6.5, 12, "#24384f", 4)
      .rotateZ(-Math.PI / 2)
      .scale(1, 0.54, 1.4)
      .translate(37, 2, 0),
    box(7, 13, 11, "#f4f7fa").translate(-25, 11, 0),
    box(7.2, 1.4, 11.4, "#28435f").translate(-25, 15, 0),
    tube(1.4, 1.6, 5, "#e2523a", 12).translate(-27, 20, 0),
  ];
  for (let i = 0; i < 8; i++)
    for (let level = 0; level < 2 + (i % 3); level++)
      parts.push(
        box(5.6, 2.4, 11, colors[(i * 3 + level) % 5]!).translate(
          -16 + i * 6,
          6.8 + level * 2.5,
          0,
        ),
      );
  const mesh = new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));
  mesh.position.set(x, -1, z);
  mesh.rotation.y = turn;
  return mesh;
}

function tree(x: number, z: number, height: number) {
  return [
    tube(0.18, 0.34, height * 0.6, "#6b4a2e", 8).translate(x, height * 0.3, z),
    ...[
      [0, 0, 0, 1.9],
      [1.3, -0.4, 0.3, 1.4],
      [-1.2, -0.3, -0.5, 1.5],
      [0.2, 0.7, -1, 1.3],
    ].map(([dx, dy, dz, r]) =>
      ball(r!, dy! > 0.2 ? "#6fb04f" : "#4f8f42", 1).translate(
        x + dx!,
        height * 0.75 + dy!,
        z + dz!,
      ),
    ),
  ];
}

function streetHouses(halfX: number, halfZ: number): [number, number, number, number][] {
  const houses: [number, number, number, number][] = [];
  for (let x = -halfX - 3; x < halfX + 4; x += 6.6)
    for (const side of [-1, 1]) houses.push([x, side * (halfZ + 8 + (Math.abs(x) % 2)), 6, 7]);
  for (let z = -halfZ; z < halfZ + 4; z += 6.6)
    for (const side of [-1, 1]) houses.push([side * (halfX + 9 + (Math.abs(z) % 2)), z, 7, 6]);
  return houses;
}
