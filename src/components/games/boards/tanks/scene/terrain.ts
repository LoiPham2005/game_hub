import {
  AmbientLight,
  BoxGeometry,
  type BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { COLUMNS, FIELDS, ROWS, type MapId, type Spot, type Tile } from "@/games/tanks/field";
import { canvasTexture } from "../../three/kit";
import { ball, box, cone, faceted, merge, tube } from "../../three/shapes";
import { createWater, eachTile, groundTexture } from "./ground";

type Theme = {
  ground: string;
  fog: string;
  hemi: [string, string, number];
  sun: [string, number, [number, number, number]];
  ambient: number;
  brick: { wall: string; joint: string; cap: string | null };
  leaf: [string, string, string];
};
export const THEMES: Record<MapId, Theme> = {
  meadow: {
    ground: "#7fc257",
    fog: "#cdeefa",
    hemi: ["#e4f4ff", "#7da35a", 1.7],
    sun: ["#fff1cf", 2.5, [-0.5, 1, 0.42]],
    ambient: 0.35,
    brick: { wall: "#d2673f", joint: "#f0c9a4", cap: null },
    leaf: ["#2f8f3e", "#46ad4a", "#6cc75a"],
  },
  desert: {
    ground: "#dfb372",
    fog: "#ffe3b8",
    hemi: ["#fff0d4", "#b98a5c", 1.6],
    sun: ["#ffdca0", 2.7, [0.6, 0.9, 0.36]],
    ambient: 0.32,
    brick: { wall: "#c98d57", joint: "#f3d3a0", cap: null },
    leaf: ["#7f8f3a", "#9aa64a", "#b9b85e"],
  },
  snow: {
    ground: "#e2edf8",
    fog: "#dcebfa",
    hemi: ["#f2f8ff", "#9db4d4", 1.55],
    sun: ["#ffeedd", 2.1, [-0.62, 0.85, 0.4]],
    ambient: 0.35,
    brick: { wall: "#a9604f", joint: "#e8d4cc", cap: "#fbfdff" },
    leaf: ["#2c6e62", "#3f8a78", "#eef6fb"],
  },
};

const matrix = new Matrix4();
const spin = new Quaternion();
const up = new Vector3(0, 1, 0);
const spot = new Vector3();
const size = new Vector3();
/** Số ngẫu nhiên cố định theo ô, để mỗi lần dựng sân trông vẫn như cũ. */
const dice = (seed: number) => Math.abs((Math.sin(seed * 127.1 + 11.7) * 43_758.5453) % 1);
const place = (
  mesh: InstancedMesh,
  index: number,
  [x, y, z]: [number, number, number],
  turn = 0,
  [sx, sy, sz]: [number, number, number] = [1, 1, 1],
) =>
  mesh.setMatrixAt(
    index,
    matrix.compose(spot.set(x, y, z), spin.setFromAxisAngle(up, turn), size.set(sx, sy, sz)),
  );

const brickTexture = ({ wall, joint }: Theme["brick"]) =>
  canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, 128, 128);
    const base = new Color(wall);
    for (let row = 0; row < 4; row++)
      for (let column = -1; column < 3; column++) {
        const shade = 0.86 + dice(row * 7 + ((column + 3) % 3)) * 0.26;
        ctx.fillStyle = `#${base.clone().multiplyScalar(shade).getHexString()}`;
        const x = column * 64 + (row % 2) * 32;
        ctx.beginPath();
        ctx.roundRect(x + 3, row * 32 + 3, 58, 26, 5);
        ctx.fill();
        ctx.fillStyle = "rgb(255 255 255 / 0.2)";
        ctx.fillRect(x + 7, row * 32 + 5, 50, 4);
      }
  });

const steelTexture = () =>
  canvasTexture(128, 128, (ctx) => {
    const metal = ctx.createLinearGradient(0, 0, 128, 128);
    metal.addColorStop(0, "#eef4fa");
    metal.addColorStop(0.45, "#b9c6d3");
    metal.addColorStop(0.55, "#dbe5ee");
    metal.addColorStop(1, "#93a3b4");
    ctx.fillStyle = metal;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "#7d8da0";
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, 100, 100);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, 110);
    ctx.lineTo(110, 18);
    ctx.stroke();
    for (const [x, y] of [
      [24, 24],
      [104, 24],
      [24, 104],
      [104, 104],
    ] as const) {
      ctx.fillStyle = "#66788c";
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#f6fbff";
      ctx.beginPath();
      ctx.arc(x - 2, y - 2, 3.4, 0, 7);
      ctx.fill();
    }
  });

function rockShape(map: MapId): BufferGeometry {
  if (map === "desert")
    return merge([
      faceted(tube(0.56, 0.68, 0.5, "#b9683c", 7).translate(0, 0.25, 0)),
      faceted(tube(0.5, 0.58, 0.3, "#e09a5c", 7).translate(0.03, 0.64, 0)),
      faceted(tube(0.36, 0.52, 0.34, "#c97a46", 7).translate(-0.02, 0.95, 0.03)),
    ]);
  const stone = map === "snow" ? "#8296b0" : "#96a0a4";
  const top = map === "snow" ? "#ffffff" : "#7fb955";
  return merge([
    faceted(ball(0.7, stone, 1).scale(1, 0.95, 1).translate(0, 0.42, 0)),
    faceted(ball(0.56, top, 1).scale(1, 0.42, 1).translate(0.02, 0.98, -0.02)),
  ]);
}

const bushShape = ([dark, middle, light]: Theme["leaf"]) =>
  merge(
    (
      [
        [0, 0.5, 0, 0.5, middle],
        [0.3, 0.42, 0.22, 0.4, dark],
        [-0.3, 0.4, 0.24, 0.42, light],
        [0.24, 0.46, -0.3, 0.4, light],
        [-0.28, 0.44, -0.26, 0.4, dark],
        [0, 0.78, 0.04, 0.34, light],
      ] as const
    ).map(([x, y, z, radius, color]) => faceted(ball(radius, color, 1).translate(x, y, z))),
  );

const treeShape = (map: MapId): BufferGeometry => {
  if (map === "desert")
    return merge([
      tube(0.26, 0.3, 2, "#4f9a55", 9).translate(0, 1, 0),
      ball(0.26, "#5cab60", 1).translate(0, 2, 0),
      tube(0.16, 0.16, 0.7, "#4f9a55", 8)
        .rotateZ(Math.PI / 2)
        .translate(0.42, 1.05, 0),
      tube(0.16, 0.17, 0.8, "#5cab60", 8).translate(0.72, 1.4, 0),
      tube(0.15, 0.15, 0.6, "#4f9a55", 8)
        .rotateZ(Math.PI / 2)
        .translate(-0.38, 0.75, 0),
      tube(0.15, 0.16, 0.6, "#5cab60", 8).translate(-0.62, 1, 0),
    ]);
  if (map === "snow")
    return merge([
      tube(0.14, 0.18, 0.6, "#6a4a38", 6).translate(0, 0.3, 0),
      ...[0, 1, 2].flatMap((tier) => [
        faceted(cone(0.95 - tier * 0.24, 1, "#2f7a68", 8).translate(0, 0.95 + tier * 0.55, 0)),
        faceted(cone(0.66 - tier * 0.17, 0.66, "#f8fcff", 8).translate(0, 1.16 + tier * 0.55, 0)),
      ]),
    ]);
  return merge([
    tube(0.15, 0.22, 1, "#8a5a38", 7).translate(0, 0.5, 0),
    faceted(ball(0.85, "#3f9d47", 1).translate(0, 1.5, 0)),
    faceted(ball(0.6, "#59b84f", 1).translate(0.45, 1.9, 0.2)),
    faceted(ball(0.55, "#7dcc5c", 1).translate(-0.4, 2, -0.1)),
  ]);
};

/** Cả sân đấu trừ xe: mặt đất, tường, nước, bụi, cây viền ngoài và ánh sáng. */
export class Terrain {
  readonly scene = new Scene();
  private readonly crumbles: InstancedMesh;
  private readonly caps: InstancedMesh | null;
  private readonly rubble: InstancedMesh;
  private readonly barrels: InstancedMesh;
  /** 1 là đang đứng, 0 là đã vỡ; ở giữa là đang mọc lại. */
  private readonly standing: number[];
  private readonly water: ReturnType<typeof createWater>;
  private readonly wind = { time: { value: 0 }, me: { value: new Vector2(-99, -99) } };
  private readonly light: DirectionalLight;

  constructor(
    private readonly map: MapId,
    isFine: boolean,
  ) {
    const theme = THEMES[map];
    const { scene } = this;
    scene.background = new Color(theme.fog);
    scene.fog = new Fog(theme.fog, 46, 96);
    const [sky, soil, strength] = theme.hemi;
    const [sunColor, sunPower, direction] = theme.sun;
    this.light = new DirectionalLight(sunColor, sunPower);
    this.light.position.set(...direction).multiplyScalar(40);
    this.light.position.x += COLUMNS / 2;
    this.light.position.z += ROWS / 2;
    this.light.target.position.set(COLUMNS / 2, 0, ROWS / 2);
    this.light.castShadow = true;
    this.light.shadow.mapSize.setScalar(isFine ? 2048 : 1024);
    this.light.shadow.bias = -0.0006;
    this.light.shadow.normalBias = 0.03;
    Object.assign(this.light.shadow.camera, {
      left: -23,
      right: 23,
      top: 19,
      bottom: -19,
      near: 4,
      far: 84,
    });
    scene.add(
      this.light,
      this.light.target,
      new HemisphereLight(sky, soil, strength),
      new AmbientLight("#ffffff", theme.ambient),
    );

    const flat = (width: number, depth: number, y: number, material: Material) => {
      const mesh = new Mesh(
        new PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(COLUMNS / 2, y, ROWS / 2),
        material,
      );
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    flat(180, 160, -0.06, new MeshLambertMaterial({ color: theme.ground }));
    flat(COLUMNS, ROWS, 0, new MeshLambertMaterial({ map: groundTexture(map, isFine ? 44 : 30) }));
    this.water = createWater(map);
    if (this.water) scene.add(this.water.mesh);

    const cellsOf = (wanted: Tile) => {
      const cells: Spot[] = [];
      eachTile(map, (tile, x, z) => tile === wanted && cells.push({ x: x + 0.5, z: z + 0.5 }));
      return cells;
    };
    const spread = (
      geometry: BufferGeometry,
      material: Material,
      count: number,
      isCasting = true,
    ) => {
      const mesh = new InstancedMesh(geometry, material, Math.max(1, count));
      mesh.count = count;
      mesh.castShadow = isCasting;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    const plain = () => new MeshLambertMaterial({ vertexColors: true });

    const steel = cellsOf("steel");
    const steels = spread(
      new RoundedBoxGeometry(0.98, 0.98, 0.98, 2, 0.09).translate(0, 0.49, 0),
      new MeshStandardMaterial({ map: steelTexture(), metalness: 0.25, roughness: 0.42 }),
      steel.length,
    );
    steel.forEach(({ x, z }, index) => place(steels, index, [x, 0, z]));

    const rock = cellsOf("rock");
    const rocks = spread(rockShape(map), plain(), rock.length);
    rock.forEach(({ x, z }, index) => {
      const grow = 0.92 + dice(index) * 0.3;
      place(rocks, index, [x, 0, z], dice(index + 40) * 6, [
        grow,
        grow * (0.8 + dice(index + 9) * 0.5),
        grow,
      ]);
    });

    const bush = cellsOf("bush");
    const bushes = spread(bushShape(theme.leaf), this.leafMaterial(), bush.length);
    bush.forEach(({ x, z }, index) => {
      const grow = 1.02 + dice(index) * 0.22;
      place(bushes, index, [x, 0, z], dice(index + 5) * 6, [grow, grow, grow]);
    });

    const { crumbles } = FIELDS[map];
    this.standing = crumbles.map(() => 1);
    const count = crumbles.length;
    const wall = new MeshLambertMaterial({ map: brickTexture(theme.brick) });
    this.crumbles = spread(new BoxGeometry(1, 0.92, 1).translate(0, 0.46, 0), wall, count);
    this.caps = theme.brick.cap
      ? spread(
          new RoundedBoxGeometry(1.06, 0.2, 1.06, 2, 0.09).translate(0, 0.96, 0),
          new MeshLambertMaterial({ color: theme.brick.cap }),
          count,
        )
      : null;
    this.barrels = spread(barrelShape(), plain(), count);
    this.rubble = spread(rubbleShape(theme.brick.wall), plain(), count, false);
    const tint = new Color();
    crumbles.forEach((_, index) => {
      this.crumbles.setColorAt(index, tint.setScalar(0.9 + dice(index * 3) * 0.16));
      this.setCrumble(index, 1);
    });

    this.addBridges(cellsOf("bridge"), cellsOf("water"));
    this.addSurroundings(spread);
    scene.traverse((node) => {
      if (node instanceof InstancedMesh) node.instanceMatrix.needsUpdate = true;
    });
  }

  /** Lá đung đưa theo gió, và mờ lưới quanh xe mình để còn thấy mình đang nấp ở đâu. */
  private leafMaterial(): MeshLambertMaterial {
    const material = new MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.wind);
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "uniform float time; varying vec3 vSpot;\nvoid main() {")
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `#include <begin_vertex>
          vec4 root = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(time * 1.9 + root.x * 0.9 + root.z * 1.3) * position.y * 0.07;
          transformed.x += sway; transformed.z += sway * 0.6;
          vSpot = (instanceMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "uniform vec2 me; varying vec3 vSpot;\nvoid main() {")
        .replace(
          "#include <clipping_planes_fragment>",
          /* glsl */ `#include <clipping_planes_fragment>
          float near = distance(vSpot.xz + vec2(0.0, vSpot.y * 0.45), me);
          vec2 cell = mod(floor(gl_FragCoord.xy), 2.0);
          float grid = (cell.x * 2.0 + abs(cell.x - cell.y) * 1.0 + 0.5) / 4.0;
          if (near < 1.9 && grid > smoothstep(0.7, 1.9, near)) discard;`,
        );
    };
    return material;
  }

  private setCrumble(index: number, height: number): void {
    const { column, row, isBarrel } = FIELDS[this.map].crumbles[index]!;
    const at: [number, number, number] = [column + 0.5, 0, row + 0.5];
    const tall: [number, number, number] = [
      height > 0 ? 1 : 0,
      Math.max(0.0001, height),
      height > 0 ? 1 : 0,
    ];
    place(this.crumbles, index, at, 0, isBarrel ? [0, 0, 0] : tall);
    place(this.barrels, index, at, 0, isBarrel ? tall : [0, 0, 0]);
    if (this.caps) place(this.caps, index, at, 0, isBarrel || height < 1 ? [0, 0, 0] : [1, 1, 1]);
    const isRubble = height === 0 && !isBarrel;
    place(
      this.rubble,
      index,
      at,
      Math.floor(dice(index) * 4) * (Math.PI / 2),
      isRubble ? [1, 1, 1] : [0, 0, 0],
    );
    for (const mesh of [this.crumbles, this.barrels, this.rubble, this.caps])
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Dựng tường theo khung hình mới nhất; trả về những khối vừa vỡ. */
  setBroken(broken: readonly number[]): (Spot & { isBarrel: boolean })[] {
    const fresh: (Spot & { isBarrel: boolean })[] = [];
    this.standing.forEach((height, index) => {
      if (!broken[index]) {
        if (height === 0) this.standing[index] = 0.02;
        return;
      }
      if (height === 0) return;
      this.standing[index] = 0;
      this.setCrumble(index, 0);
      const { column, row, isBarrel } = FIELDS[this.map].crumbles[index]!;
      fresh.push({ x: column + 0.5, z: row + 0.5, isBarrel });
    });
    return fresh;
  }

  animate(seconds: number, elapsed: number, me: Spot | null): void {
    this.water?.animate(seconds);
    this.wind.time.value = seconds;
    this.wind.me.value.set(me?.x ?? -99, me?.z ?? -99);
    this.standing.forEach((height, index) => {
      if (height === 0 || height === 1) return;
      this.standing[index] = Math.min(1, height + elapsed * 2.6);
      this.setCrumble(index, this.standing[index]);
    });
  }

  dropShadows(): void {
    this.light.castShadow = false;
  }

  private addBridges(bridges: readonly Spot[], water: readonly Spot[]): void {
    if (bridges.length === 0) return;
    const parts: BufferGeometry[] = [];
    const isWater = (x: number, z: number) => water.some((cell) => cell.x === x && cell.z === z);
    bridges.forEach(({ x, z }, index) => {
      for (let plank = 0; plank < 4; plank++)
        parts.push(
          box(1, 0.08, 0.22, dice(index * 4 + plank) < 0.5 ? "#b98350" : "#cc9660").translate(
            x,
            0.05,
            z - 0.375 + plank * 0.25,
          ),
        );
      for (const side of [-1, 1]) {
        if (!isWater(x + side, z)) continue;
        parts.push(box(0.12, 0.1, 1.04, "#8a5a34").translate(x + side * 0.46, 0.36, z));
        for (const end of [-0.42, 0.42])
          parts.push(box(0.14, 0.42, 0.14, "#74482a").translate(x + side * 0.46, 0.2, z + end));
      }
    });
    const mesh = new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /** Hàng rào quanh sân và rừng cây phía ngoài. */
  private addSurroundings(
    spread: (geometry: BufferGeometry, material: Material, count: number) => InstancedMesh,
  ): void {
    const { map } = this;
    const [post, rail] = {
      meadow: ["#a8713f", "#d29a5c"],
      desert: ["#9a6238", "#c98d57"],
      snow: ["#7a5546", "#f4f9ff"],
    }[map] as [string, string];
    const parts: BufferGeometry[] = [
      box(COLUMNS + 0.8, 0.16, 0.18, rail).translate(COLUMNS / 2, 0.42, -0.22),
      box(COLUMNS + 0.8, 0.16, 0.18, rail).translate(COLUMNS / 2, 0.42, ROWS + 0.22),
      box(0.18, 0.16, ROWS + 0.8, rail).translate(-0.22, 0.42, ROWS / 2),
      box(0.18, 0.16, ROWS + 0.8, rail).translate(COLUMNS + 0.22, 0.42, ROWS / 2),
    ];
    for (let x = 0; x <= COLUMNS; x += 2)
      for (const z of [-0.22, ROWS + 0.22])
        parts.push(box(0.24, 0.66, 0.24, post).translate(x, 0.33, z));
    for (let z = 2; z < ROWS; z += 2)
      for (const x of [-0.22, COLUMNS + 0.22])
        parts.push(box(0.24, 0.66, 0.24, post).translate(x, 0.33, z));
    const fence = new Mesh(merge(parts), new MeshLambertMaterial({ vertexColors: true }));
    fence.castShadow = true;
    this.scene.add(fence);

    const spots: [number, number, number][] = [];
    for (let i = 0; spots.length < 150 && i < 2_000; i++) {
      const [x, z] = [-15 + dice(i * 2) * 70, -16 + dice(i * 2 + 1) * 56];
      const gap = Math.max(-x, x - COLUMNS, -z, z - ROWS);
      // Phía nam nằm giữa máy quay và sân nên cây phải lùi xa hơn.
      if (gap < 1.6 || (z > ROWS && z < ROWS + 3.4)) continue;
      if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < 1.7)) continue;
      // Sông chảy tiếp ra ngoài sân.
      if (map === "meadow" && Math.abs(z - ROWS / 2) < 2.4) continue;
      spots.push([x, z, 0.8 + dice(i * 5) * 0.75]);
    }
    const material = new MeshLambertMaterial({ vertexColors: true });
    const isSparse = map === "desert";
    const trees = spots.filter((_, index) => !isSparse || index % 3 === 0);
    const forest = spread(treeShape(map), material, trees.length);
    trees.forEach(([x, z, grow], index) =>
      place(forest, index, [x, 0, z], index, [grow, grow, grow]),
    );
    const stones = spots.filter((_, index) => index % (isSparse ? 2 : 7) === 1);
    const boulders = spread(
      rockShape(map),
      new MeshLambertMaterial({ vertexColors: true }),
      stones.length,
    );
    stones.forEach(([x, z, grow], index) =>
      place(boulders, index, [x + 0.9, -0.1, z + 0.7], index, [grow * 1.4, grow * 1.5, grow * 1.4]),
    );
    if (map !== "meadow") return;
    const stream = new Mesh(
      merge([
        box(30, 0.04, 2.7, "#e2c68a").translate(-15.2, -0.06, ROWS / 2),
        box(30, 0.04, 2.7, "#e2c68a").translate(COLUMNS + 15.2, -0.06, ROWS / 2),
        box(30, 0.05, 1.9, "#2f92da").translate(-15.2, -0.05, ROWS / 2),
        box(30, 0.05, 1.9, "#2f92da").translate(COLUMNS + 15.2, -0.05, ROWS / 2),
      ]),
      new MeshLambertMaterial({ vertexColors: true }),
    );
    this.scene.add(stream);
  }
}

const barrelShape = () =>
  merge([
    tube(0.37, 0.37, 0.92, "#e23b2e", 14).translate(0, 0.46, 0),
    tube(0.4, 0.4, 0.07, "#a51f18", 14).translate(0, 0.28, 0),
    tube(0.4, 0.4, 0.07, "#a51f18", 14).translate(0, 0.64, 0),
    tube(0.375, 0.375, 0.2, "#ffd23c", 14).translate(0, 0.46, 0),
    tube(0.3, 0.3, 0.04, "#7c1712", 14).translate(0, 0.93, 0),
    tube(0.08, 0.08, 0.06, "#ffd23c", 8).translate(0.14, 0.96, 0.05),
  ]);

const rubbleShape = (color: string) =>
  merge(
    (
      [
        [-0.28, -0.2, 0.26, 0.4],
        [0.2, 0.26, 0.3, 1.2],
        [0.26, -0.24, 0.18, 2.4],
        [-0.16, 0.24, 0.16, 0.9],
        [0.02, 0, 0.14, 2],
      ] as const
    ).map(([x, z, wide, turn]) =>
      box(wide, 0.1, wide * 0.6, `#${new Color(color).multiplyScalar(0.72).getHexString()}`)
        .rotateY(turn)
        .translate(x, 0.05, z),
    ),
  );
