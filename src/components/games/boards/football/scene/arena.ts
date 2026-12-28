import {
  AmbientLight,
  type BufferGeometry,
  type CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  AdditiveBlending,
} from "three";
import { HALF_LENGTH, HALF_WIDTH, type PitchId } from "@/games/football/pitch";
import { seededRng } from "@/games/rng";
import type { Rng } from "@/games/types";
import { Crowd, type Fan } from "../../three/crowd";
import { createFlag, type FlagKind } from "../../three/flag";
import { canvasTexture, softDot } from "../../three/kit";
import { ball, box, cone, faceted, merge, round, tube } from "../../three/shapes";
import { createSky, type SkyTheme } from "../../three/sky";
import { GoalFrame, createGround } from "./ground";

type Theme = SkyTheme & {
  fog: [string, number, number];
  hemi: [string, string, number];
  light: number;
  earth: string;
};
const THEMES: Record<PitchId, Theme> = {
  stadium: {
    sky: { top: "#2f7fd6", middle: "#8cc7f2", horizon: "#ffe6bd" },
    sun: { color: "#fff0cf", direction: [-0.45, 0.72, 0.5] },
    isNight: false,
    fog: ["#cfe4f2", 90, 260],
    hemi: ["#dff0ff", "#6d8f5a", 1.7],
    light: 2.5,
    earth: "#8f9aa5",
  },
  street: {
    sky: { top: "#0b1030", middle: "#27265c", horizon: "#8a4a6e" },
    sun: { color: "#e6eeff", direction: [0.35, 0.8, 0.45] },
    isNight: true,
    fog: ["#2a2652", 70, 210],
    hemi: ["#a9bbff", "#3b4a5e", 1.7],
    light: 2.6,
    earth: "#3c4154",
  },
  beach: {
    sky: { top: "#1f86d8", middle: "#7fd0ee", horizon: "#ffe9c4" },
    sun: { color: "#fff2cc", direction: [0.4, 0.75, 0.5] },
    isNight: false,
    fog: ["#cfeef7", 110, 320],
    hemi: ["#e8f8ff", "#d9b77c", 1.85],
    light: 2.5,
    earth: "#f0d3a0",
  },
};

const painted = () => new MeshLambertMaterial({ vertexColors: true });
function solid(parts: BufferGeometry[], hasShadow = false): Mesh {
  const mesh = new Mesh(merge(parts), painted());
  mesh.castShadow = hasShadow;
  mesh.receiveShadow = true;
  return mesh;
}
const glowing = (parts: BufferGeometry[]) =>
  new Mesh(merge(parts), new MeshBasicMaterial({ vertexColors: true }));

/** Bốn phía quanh sân: đặt theo hướng ra ngoài để giấu phía đang chắn máy quay. */
type Side = { group: Group; x: number; z: number };

const BOARD_ADS = [
  ["GÓC CHƠI", "#ffffff", "#c4281f"],
  ["PHỞ BÒ 24H", "#ffe27a", "#7a1f12"],
  ["TRÀ ĐÁ VỈA HÈ", "#0f3d2a", "#a9e8b0"],
  ["BÁNH MÌ NÓNG GIÒN", "#5a2b08", "#ffc64a"],
  ["GÓC CHƠI", "#ffffff", "#1d57b8"],
  ["CÀ PHÊ SỮA ĐÁ", "#fff3df", "#5b3320"],
  ["CHÈ BA MÀU", "#5a1142", "#ffb3dc"],
  ["XE ÔM CÓ MẶT NGAY", "#103a4a", "#8ce0f0"],
] as const;

function adTexture(): CanvasTexture {
  const texture = canvasTexture(4096, 96, (ctx, width, height) => {
    const cell = width / BOARD_ADS.length;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    BOARD_ADS.forEach(([text, ink, paper], index) => {
      ctx.fillStyle = paper;
      ctx.fillRect(index * cell, 0, cell, height);
      ctx.fillStyle = ink;
      ctx.font = "900 58px system-ui, sans-serif";
      ctx.fillText(text, (index + 0.5) * cell, height / 2 + 4, cell * 0.86);
    });
  });
  texture.wrapS = RepeatWrapping;
  return texture;
}

export class Arena {
  readonly scene = new Scene();
  readonly goals: [GoalFrame, GoalFrame];
  private readonly sides: Side[] = [];
  private readonly crowd: Crowd[] = [];
  private readonly ads: CanvasTexture;
  private readonly sun: DirectionalLight;
  private readonly movers: ((seconds: number) => void)[] = [];
  private thrill = 0;

  constructor(
    readonly pitch: PitchId,
    isFine: boolean,
  ) {
    const theme = THEMES[pitch];
    const { scene } = this;
    scene.add(createSky(theme));
    scene.fog = new Fog(...theme.fog);
    scene.add(new HemisphereLight(...theme.hemi));
    this.sun = new DirectionalLight(theme.sun.color, theme.light);
    const [sx, sy, sz] = theme.sun.direction;
    this.sun.position.set(sx * 40, sy * 40, sz * 40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(isFine ? 2048 : 1024);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, {
      left: -HALF_LENGTH - 3,
      right: HALF_LENGTH + 3,
      top: HALF_WIDTH + 9,
      bottom: -HALF_WIDTH - 9,
      near: 5,
      far: 90,
    });
    scene.add(this.sun);
    if (theme.isNight) scene.add(new AmbientLight("#8fa0ff", 0.35));

    const earth = new Mesh(
      new PlaneGeometry(700, 700).rotateX(-Math.PI / 2),
      new MeshLambertMaterial({ color: theme.earth }),
    );
    earth.position.y = -0.06;
    earth.receiveShadow = true;
    scene.add(earth, createGround(pitch, isFine));
    this.goals = [new GoalFrame(-1), new GoalFrame(1)];
    scene.add(...this.goals.map(({ group }) => group));

    this.ads = adTexture();
    for (const [x, z] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ] as const) {
      const side: Side = { group: new Group(), x, z };
      this.sides.push(side);
      scene.add(side.group);
      this.fence(side);
    }
    const rng = seededRng(7);
    ({ stadium, street, beach })[pitch](this, rng, isFine);
  }

  /** Biển quảng cáo sát vạch, phía trên là lưới chắn bóng. */
  private fence({ group, x, z }: Side): void {
    const isLong = x === 0;
    const length = (isLong ? HALF_LENGTH : HALF_WIDTH) * 2 + 0.6;
    const panel = (width: number, offset: number) => {
      const map = this.ads.clone();
      map.repeat.x = width / 46;
      map.offset.x = offset;
      const mesh = new Mesh(new PlaneGeometry(width, 0.86), new MeshBasicMaterial({ map }));
      this.movers.push((seconds) => (map.offset.x = offset + seconds * 0.018));
      return mesh;
    };
    const place = (mesh: Mesh, along: number) => {
      const out = isLong ? HALF_WIDTH + 0.12 : HALF_LENGTH + 0.12;
      mesh.position.set(isLong ? along : x * out, 0.43, isLong ? z * out : along);
      mesh.rotation.y = isLong ? (z > 0 ? Math.PI : 0) : (-x * Math.PI) / 2;
      group.add(mesh);
    };
    if (isLong) place(panel(length, z > 0 ? 0.3 : 0), 0);
    else {
      // Hai đầu sân chừa chỗ cho khung thành.
      const width = HALF_WIDTH - 2.9;
      place(panel(width, 0.1), -(2.9 + width / 2));
      place(panel(width, 0.55), 2.9 + width / 2);
    }
  }

  side(x: number, z: number): Group {
    return this.sides.find((side) => side.x === x && side.z === z)!.group;
  }

  seat(group: Group, fans: Fan[], rng: Rng, colors?: readonly string[]): void {
    const crowd = new Crowd(fans, rng, colors);
    this.crowd.push(crowd);
    group.add(crowd.group);
  }

  onFrame(mover: (seconds: number) => void): void {
    this.movers.push(mover);
  }

  /** Giấu phía đang nằm giữa máy quay và sân. */
  clearView(eyeX: number, eyeZ: number): void {
    for (const { group, x, z } of this.sides)
      group.visible = x * eyeX < HALF_LENGTH + 0.4 && z * eyeZ < HALF_WIDTH + 0.4;
  }

  animate(seconds: number, elapsed: number, thrill: number): void {
    this.thrill +=
      (thrill - this.thrill) * (1 - Math.exp(-(thrill > this.thrill ? 7 : 1.6) * elapsed));
    for (const crowd of this.crowd) crowd.animate(seconds, this.thrill);
    for (const move of this.movers) move(seconds);
    for (const goal of this.goals) goal.update(elapsed);
  }

  dropShadows(): void {
    this.sun.castShadow = false;
  }
}

/** Một dãy khán đài bậc thang dài `length`, quay mặt về −z cục bộ rồi xoay về đúng phía. */
function stand(
  arena: Arena,
  [x, z]: [number, number],
  {
    length,
    rows,
    gap,
    rise,
    colors,
    density,
  }: {
    length: number;
    rows: number;
    gap: number;
    rise: number;
    colors: [string, string];
    density: number;
  },
  rng: Rng,
  fanColors?: readonly string[],
): void {
  const group = arena.side(x, z);
  const base = (x === 0 ? HALF_WIDTH : HALF_LENGTH) + gap;
  const turn = Math.atan2(-x, -z);
  const at = (along: number, out: number): [number, number] =>
    x === 0 ? [along * z, z * out] : [x * out, -along * x];
  const parts: BufferGeometry[] = [];
  const fans: Fan[] = [];
  const step = 0.95;
  for (let row = 0; row < rows; row++) {
    const out = base + row * step;
    const height = 0.7 + row * rise;
    const [px, pz] = at(0, out + step / 2);
    parts.push(
      box(length, height, step, row % 2 ? "#aab4c0" : "#b8c1cc")
        .rotateY(turn)
        .translate(px, height / 2, pz),
    );
    for (let i = 0; i < length / 0.78 - 1; i++) {
      const along = -length / 2 + 0.7 + i * 0.78;
      const [sx, sz] = at(along, out + step * 0.62);
      const block = Math.floor((along + length / 2) / 8) % 2;
      parts.push(
        box(0.56, 0.34, 0.1, colors[block]!)
          .rotateY(turn)
          .translate(sx, height + 0.24, sz),
      );
      if (rng() > density) continue;
      const [fx, fz] = at(along + (rng() - 0.5) * 0.14, out + step * 0.42);
      fans.push({ x: fx, y: height - 0.1, z: fz, turn: turn + (rng() - 0.5) * 0.4 });
    }
  }
  group.add(solid(parts));
  arena.seat(group, fans, rng, fanColors);
}

const RED_FANS = ["#e0322b", "#e0322b", "#ffd23c", "#f4f1ea", "#c4281f"];
const BLUE_FANS = ["#1f6fe0", "#1f6fe0", "#7cc4ff", "#f4f1ea", "#1d4fb0"];

function floodlight(x: number, z: number, height: number): BufferGeometry[] {
  const turn = Math.atan2(-x, -z);
  return [
    tube(0.16, 0.3, height, "#8b95a3", 8).translate(x, height / 2, z),
    box(4.4, 2, 0.35, "#5e6875")
      .rotateX(0.35)
      .rotateY(turn)
      .translate(x, height + 0.6, z),
  ];
}

function lamps(arena: Arena, spots: [number, number][], height: number, strength: number): void {
  const bulbs: BufferGeometry[] = [];
  const dot = softDot();
  for (const [x, z] of spots) {
    const turn = Math.atan2(-x, -z);
    for (let i = 0; i < 8; i++)
      bulbs.push(
        box(0.8, 0.68, 0.1, "#fffbe8")
          .translate(((i % 4) - 1.5) * 1.02, i < 4 ? 0.45 : -0.45, 0.2)
          .rotateX(0.35)
          .rotateY(turn)
          .translate(x, height + 0.6, z),
      );
    const glow = new Sprite(
      new SpriteMaterial({
        map: dot,
        color: "#fff2cf",
        transparent: true,
        opacity: strength,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    glow.position.set(x, height + 0.6, z);
    glow.scale.setScalar(13);
    arena.scene.add(glow);
  }
  arena.scene.add(glowing(bulbs));
}

function flag(
  arena: Arena,
  group: Group,
  at: [number, number, number],
  size: number,
  kind: FlagKind,
): void {
  const { mesh, animate } = createFlag(kind, size, at[0] + at[2]);
  const [x, y, z] = at;
  mesh.position.set(x, y + size * 1.9, z);
  arena.onFrame(animate);
  group.add(
    mesh,
    solid([tube(0.045, 0.055, size * 2.5, "#e8e2d0", 6).translate(x, y + size * 1.25, z)]),
  );
}

// --- Sân vận động ---------------------------------------------------------------------------

function stadium(arena: Arena, rng: Rng, isFine: boolean): void {
  const density = isFine ? 0.86 : 0.55;
  const seats: [string, string] = ["#e8534a", "#f2f4f7"];
  const blues: [string, string] = ["#2f74e0", "#f2f4f7"];
  const long = { length: 56, rows: 11, gap: 3.4, rise: 0.6, density };
  const short = { length: 32, rows: 9, gap: 4.6, rise: 0.6, density };
  stand(arena, [0, -1], { ...long, colors: seats }, rng);
  stand(arena, [0, 1], { ...long, colors: blues }, rng);
  stand(arena, [-1, 0], { ...short, colors: seats }, rng, RED_FANS);
  stand(arena, [1, 0], { ...short, colors: blues }, rng, BLUE_FANS);

  for (const [x, z, length, rows, gap] of [
    [0, -1, 58, 11, 3.4],
    [0, 1, 58, 11, 3.4],
    [-1, 0, 34, 9, 4.6],
    [1, 0, 34, 9, 4.6],
  ] as const) {
    const group = arena.side(x, z);
    const out = (x === 0 ? HALF_WIDTH : HALF_LENGTH) + gap + rows * 0.95;
    const turn = Math.atan2(-x, -z);
    const put = (geometry: BufferGeometry) => geometry.rotateY(turn).translate(x * out, 0, z * out);
    const top = 0.7 + rows * 0.6;
    // Mái che nghiêng ra sân, giàn đỡ phía sau.
    const parts = [
      put(box(length, top + 5.6, 0.5, "#dfe5ec").translate(0, (top + 5.6) / 2, -0.4)),
      put(
        box(length + 1, 0.28, 7.4, "#f7f9fc")
          .rotateX(-0.12)
          .translate(0, top + 5.7, 2.8),
      ),
      put(
        box(length + 1, 0.5, 0.3, x + z < 0 ? "#da251d" : "#1f6fe0").translate(0, top + 6.15, 6.5),
      ),
    ];
    for (let i = -length / 2 + 2; i <= length / 2 - 2; i += 6)
      parts.push(put(tube(0.12, 0.12, 5.2, "#9aa6b5", 6).translate(i, top + 2.8, 1)));
    group.add(solid(parts));
  }
  for (const [x, z, color] of [
    [-10, -1, "vn"],
    [0, -1, "vn"],
    [10, -1, "vn"],
    [-14, 1, "vn"],
    [14, 1, "vn"],
  ] as const)
    flag(arena, arena.side(0, z), [x, 4.4, z * (HALF_WIDTH + 9.4)], 1.7, color);
  for (const [x, color] of [
    [-1, "red"],
    [1, "blue"],
  ] as const)
    for (const z of [-7, 7])
      flag(arena, arena.side(x, 0), [x * (HALF_LENGTH + 9), 4, z], 1.5, color);

  const towers: [number, number][] = [
    [-34, -29],
    [34, -29],
    [-34, 29],
    [34, 29],
  ];
  arena.scene.add(solid(towers.flatMap(([x, z]) => floodlight(x, z, 19))));
  lamps(arena, towers, 19, 0.35);

  // Khinh khí cầu và đồi xanh phía xa.
  const far = Array.from({ length: 16 }, (_, index) => {
    const angle = (index / 16) * Math.PI * 2;
    return round(24 + rng() * 14, index % 2 ? "#7fae7a" : "#93bd86", 10)
      .scale(1.5, 0.6, 1.2)
      .translate(Math.cos(angle) * 150, -4, Math.sin(angle) * 150);
  });
  arena.scene.add(solid(far));
  const balloon = solid([
    round(4, "#da251d", 18).scale(1, 1.1, 1).translate(0, 6, 0),
    tube(4.03, 4.03, 1.1, "#ffd23c", 18).translate(0, 6, 0),
    cone(2.6, 3, "#da251d", 14).rotateX(Math.PI).translate(0, 1.6, 0),
    box(1.3, 1, 1.3, "#8a5a2c").translate(0, -0.8, 0),
  ]);
  arena.scene.add(balloon);
  arena.onFrame((seconds) =>
    balloon.position.set(-46 + Math.sin(seconds * 0.05) * 10, 31 + Math.sin(seconds * 0.6), -64),
  );
}

// --- Sân phủi đêm -----------------------------------------------------------------------------

/** Nhà ống: mặt tiền hẹp, cửa sổ sáng đèn, bồn nước trên mái. */
function tubeHouse(
  rng: Rng,
  lit: BufferGeometry[],
  x: number,
  z: number,
  turn: number,
): BufferGeometry[] {
  const floors = 3 + Math.floor(rng() * 4);
  const [width, depth, height] = [4.6 + rng() * 1.6, 7, floors * 3];
  const wall = ["#c98f6b", "#7f95b5", "#c7b27a", "#9d7fa8", "#79a58c", "#b77a74"][
    Math.floor(rng() * 6)
  ]!;
  const place = (geometry: BufferGeometry) => geometry.rotateY(turn).translate(x, 0, z);
  const parts = [
    place(box(width, height, depth, wall).translate(0, height / 2, 0)),
    place(box(width + 0.3, 0.3, depth + 0.3, "#4e4a5c").translate(0, height + 0.15, 0)),
  ];
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * 3 + 1.7;
    if (floor > 0)
      parts.push(
        place(box(width * 0.9, 0.7, 0.7, "#55506a").translate(0, y - 1.1, depth / 2 + 0.3)),
      );
    for (const side of [-1, 1]) {
      const pane = place(
        box(
          1.2,
          1.35,
          0.12,
          rng() < 0.68 ? ["#ffdf94", "#ffc76b", "#bfe3ff"][Math.floor(rng() * 3)]! : "#2b2b46",
        ).translate((side * width) / 4, y + 0.1, depth / 2 + 0.03),
      );
      lit.push(pane);
    }
  }
  if (rng() < 0.6)
    parts.push(
      place(
        tube(0.7, 0.7, 1.7, "#b9c3cc", 10)
          .rotateZ(Math.PI / 2)
          .translate(0.6, height + 1.3, -1),
      ),
    );
  return parts;
}

function street(arena: Arena, rng: Rng, isFine: boolean): void {
  const { scene } = arena;
  const low = { rows: 3, gap: 1.9, rise: 0.42, colors: ["#d0443a", "#e9b949"] as [string, string] };
  stand(arena, [0, -1], { ...low, length: 30, density: isFine ? 0.8 : 0.6 }, rng);
  stand(arena, [-1, 0], { ...low, gap: 3.2, length: 18, density: 0.7 }, rng, RED_FANS);
  stand(arena, [1, 0], { ...low, gap: 3.2, length: 18, density: 0.7 }, rng, BLUE_FANS);
  stand(arena, [0, 1], { ...low, length: 30, density: isFine ? 0.8 : 0.6 }, rng);

  // Lưới B40 vây quanh sân, cột sắt sơn xanh.
  const mesh = canvasTexture(64, 64, (ctx) => {
    ctx.strokeStyle = "#cfe3da";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 64);
    ctx.moveTo(64, 0);
    ctx.lineTo(0, 64);
    ctx.stroke();
  });
  mesh.wrapS = mesh.wrapT = RepeatWrapping;
  for (const [x, z, length] of [
    [0, -1, 50],
    [0, 1, 50],
    [-1, 0, 32],
    [1, 0, 32],
  ] as const) {
    const out = x === 0 ? HALF_WIDTH + 5.2 : HALF_LENGTH + 6.4;
    const map = mesh.clone();
    map.repeat.set(length * 1.6, 5 * 1.6);
    const net = new Mesh(
      new PlaneGeometry(length, 5),
      new MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0.32,
        side: DoubleSide,
        depthWrite: false,
      }),
    );
    net.position.set(x * out, 2.9, z * out);
    net.rotation.y = x === 0 ? 0 : Math.PI / 2;
    const poles: BufferGeometry[] = [];
    for (let i = -length / 2; i <= length / 2; i += 5)
      poles.push(
        tube(0.07, 0.07, 5.6, "#3b8f6c", 6).translate(
          x === 0 ? i : x * out,
          2.8,
          x === 0 ? z * out : i,
        ),
      );
    arena.side(x, z).add(net, solid(poles));
  }

  const lit: BufferGeometry[] = [];
  const houses: BufferGeometry[] = [];
  for (let i = -7; i <= 7; i++)
    for (const side of [-1, 1])
      houses.push(...tubeHouse(rng, lit, i * 6.3, side * (35 + rng() * 2), side > 0 ? Math.PI : 0));
  for (let i = -4; i <= 4; i++)
    for (const side of [-1, 1])
      houses.push(...tubeHouse(rng, lit, side * (43 + rng() * 2), i * 6.3, (-side * Math.PI) / 2));
  scene.add(solid(houses), glowing(lit));
  // Phố cao tầng phía sau.
  const towers: BufferGeometry[] = [];
  const windows: BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2;
    const [x, z] = [Math.cos(angle) * (82 + rng() * 22), Math.sin(angle) * (74 + rng() * 22)];
    const [size, height] = [8 + rng() * 6, 22 + rng() * 34];
    towers.push(
      box(size, height, size, i % 2 ? "#33365f" : "#3d3f6d")
        .rotateY(-angle)
        .translate(x, height / 2, z),
    );
    for (let w = 0; w < 26; w++)
      windows.push(
        box(0.3, 1, 0.9, rng() < 0.5 ? "#ffd98a" : "#9fc8ff")
          .translate(-size / 2 - 0.05, 3 + rng() * (height - 5), (rng() - 0.5) * size * 0.85)
          .rotateY(-angle)
          .translate(x, 0, z),
      );
  }
  scene.add(solid(towers), glowing(windows));

  // Quán trà đá vỉa hè, xe máy dựng dọc hàng rào.
  const stalls: BufferGeometry[] = [];
  const signs: BufferGeometry[] = [];
  for (const [x, z] of [
    [-14, -23],
    [3, -24],
    [16, -23],
    [-9, 23],
    [12, 24],
  ] as const) {
    stalls.push(
      cone(2.6, 0.9, x > 10 ? "#e0463c" : "#2f86d8", 8).translate(x, 3, z),
      tube(0.05, 0.05, 3, "#d8dee6", 6).translate(x, 1.5, z),
      box(1.7, 0.75, 0.8, "#caa06a").translate(x + 0.9, 0.38, z),
      ...[-1.2, -0.4, 0.4].map((dx) =>
        tube(0.2, 0.24, 0.35, "#e0463c", 8).translate(x + dx, 0.18, z + 1.3),
      ),
    );
    signs.push(box(1.5, 0.55, 0.08, "#ffe07a").translate(x + 0.9, 1.6, z + 0.5));
  }
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const x = -24 + (i >> 1) * 3.9 + rng();
    const z = side * 27.4;
    const color = ["#c4281f", "#2b2f3c", "#e9edf2", "#1d57b8"][i % 4]!;
    stalls.push(
      ...[-0.55, 0.55].map((d) =>
        tube(0.28, 0.28, 0.12, "#17181d", 12)
          .rotateX(Math.PI / 2)
          .translate(x + d, 0.28, z),
      ),
      box(1.05, 0.34, 0.26, color).translate(x, 0.62, z),
      box(0.6, 0.1, 0.28, "#1b1c22").translate(x - 0.2, 0.84, z),
      box(0.08, 0.5, 0.5, "#565d69")
        .rotateZ(-0.3)
        .translate(x + 0.5, 0.88, z),
    );
  }
  scene.add(solid(stalls), glowing(signs));

  // Dây bóng đèn chăng chéo phía trên khán đài.
  const bulbs: BufferGeometry[] = [];
  for (const z of [-1, 1])
    for (let i = 0; i <= 40; i++) {
      const part = i / 40;
      const sag = Math.abs(Math.sin(part * Math.PI * 4)) * 0.9;
      bulbs.push(
        ball(0.13, i % 3 ? "#ffd27a" : "#ff8f6b", 1).translate(
          -25 + part * 50,
          6.4 - sag,
          z * (HALF_WIDTH + 5.2),
        ),
      );
    }
  scene.add(glowing(bulbs));

  const towersAt: [number, number][] = [
    [-24.5, -20],
    [24.5, -20],
    [-24.5, 20],
    [24.5, 20],
  ];
  scene.add(solid(towersAt.flatMap(([x, z]) => floodlight(x, z, 11))));
  lamps(arena, towersAt, 11, 0.85);
}

// --- Bãi biển -----------------------------------------------------------------------------------

function palmTree(lean: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++)
    parts.push(
      tube(0.17, 0.24, 1.2, i % 2 ? "#c79a68" : "#b58753", 7).translate(
        i * i * 0.045 * lean,
        0.55 + i * 1.1,
        0,
      ),
    );
  const topX = 36 * 0.045 * lean + 0.2;
  for (let i = 0; i < 9; i++) {
    const leaf = box(3.4, 0.06, 0.8, i % 2 ? "#3fa64b" : "#5fc058");
    const position = leaf.getAttribute("position");
    for (let v = 0; v < position.count; v++) {
      const x = position.getX(v) + 1.7;
      position.setXYZ(
        v,
        x,
        position.getY(v) + 0.5 * x - 0.25 * x * x,
        position.getZ(v) * (1.15 - x * 0.28),
      );
    }
    parts.push(leaf.rotateY((i / 9) * Math.PI * 2).translate(topX, 7.6, 0));
  }
  parts.push(
    ...[0, 2, 4].map((a) =>
      ball(0.27, "#7a4f28").translate(topX + Math.cos(a) * 0.4, 7.2, Math.sin(a) * 0.4),
    ),
  );
  return parts.map((part) => faceted(part));
}

function beach(arena: Arena, rng: Rng, isFine: boolean): void {
  const { scene } = arena;
  const wood = { rows: 3, gap: 2, rise: 0.42, colors: ["#e9a14a", "#3fb5c9"] as [string, string] };
  stand(arena, [0, 1], { ...wood, length: 26, density: 0.7 }, rng);
  stand(arena, [0, -1], { ...wood, rows: 2, length: 18, density: 0.75 }, rng);
  stand(arena, [-1, 0], { ...wood, gap: 3.2, length: 14, density: 0.75 }, rng, RED_FANS);
  stand(arena, [1, 0], { ...wood, gap: 3.2, length: 14, density: 0.75 }, rng, BLUE_FANS);

  // Biển ở phía −z: sóng gợn, bọt trắng liếm vào bờ.
  const uniforms = { time: { value: 0 }, haze: { value: new Color("#cfeef7") } };
  const sea = new Mesh(
    new PlaneGeometry(640, 260, isFine ? 120 : 60, 40).rotateX(-Math.PI / 2).translate(0, 0, -156),
    new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform float time; varying vec3 vSpot;
        void main() {
          vec3 spot = position;
          spot.y += sin(position.x * 0.16 + time * 0.9) * 0.16 + sin(position.z * 0.3 + time * 1.3) * 0.14;
          vSpot = spot;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(spot, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float time; uniform vec3 haze; varying vec3 vSpot;
        void main() {
          float out_ = clamp((-26.0 - vSpot.z) / 110.0, 0.0, 1.0);
          vec3 color = mix(vec3(0.16, 0.74, 0.76), vec3(0.02, 0.32, 0.6), sqrt(out_));
          float ripple = sin(vSpot.x * 1.3 + sin(vSpot.z * 0.9 + time) * 2.0) * sin(vSpot.z * 2.1 - time * 1.8);
          color += smoothstep(0.72, 1.0, ripple) * 0.2 * (1.0 - out_);
          float shore = -vSpot.z - 27.6 - sin(time * 0.7 + vSpot.x * 0.12) * 1.3;
          float foam = smoothstep(1.4, 0.2, abs(shore - 0.6)) + smoothstep(0.5, 0.0, abs(fract(shore * 0.17 + time * 0.12) - 0.5)) * 0.16 * (1.0 - out_);
          color = mix(color, vec3(1.0), clamp(foam, 0.0, 0.9));
          float alpha = smoothstep(-0.2, 0.7, shore);
          color = mix(color, haze, smoothstep(0.5, 1.0, out_) * 0.7);
          gl_FragColor = vec4(color, alpha);
          #include <colorspace_fragment>
        }`,
      transparent: true,
    }),
  );
  sea.position.y = 0.02;
  scene.add(sea);
  arena.onFrame((seconds) => (uniforms.time.value = seconds));

  const trees: BufferGeometry[] = [];
  for (const [x, z] of [
    [-29, -17],
    [-31, -4],
    [-30, 11],
    [-27, 21],
    [30, -15],
    [32, 3],
    [29, 16],
    [27, 23],
    [-16, -20.5],
    [17, -20.5],
    [-18, 24],
    [2, 25],
    [18, 25],
    [-38, 6],
    [39, -6],
    [38, 14],
  ] as const) {
    const [turn, size] = [rng() * 6, 0.85 + rng() * 0.45];
    trees.push(
      ...palmTree(rng() < 0.5 ? 1 : 1.5).map((part) =>
        part.rotateY(turn).scale(size, size, size).translate(x, 0, z),
      ),
    );
  }
  scene.add(solid(trees, false));

  // Ô và ghế nằm sát mép nước, chòi lá, thuyền thúng, núi đảo ngoài khơi.
  const props: BufferGeometry[] = [];
  for (let i = -5; i <= 5; i++) {
    const x = i * 6.6 + rng() * 2;
    const z = -23.8 + rng();
    const color = ["#e8453c", "#f6c342", "#2f86d8", "#f08a3c"][(i + 8) % 4]!;
    props.push(
      tube(0.05, 0.05, 2.6, "#f4efe2", 6).translate(x, 1.3, z),
      cone(1.7, 0.7, color, 10).translate(x, 2.6, z),
      cone(1.05, 0.44, "#fff8ea", 10).translate(x, 2.76, z),
      box(0.7, 0.14, 1.8, "#fff8ea").translate(x + 1.1, 0.34, z),
      box(0.7, 0.12, 0.8, color)
        .rotateX(0.7)
        .translate(x + 1.1, 0.62, z + 1.1),
    );
  }
  for (const [x, z] of [
    [-24, 27],
    [10, 30],
    [27, 28],
  ] as const) {
    props.push(
      box(5, 0.3, 4, "#a9743f").translate(x, 0.5, z),
      ...[-2.2, 2.2].flatMap((dx) =>
        [-1.7, 1.7].map((dz) => tube(0.1, 0.1, 3, "#8a5a2c", 6).translate(x + dx, 1.9, z + dz)),
      ),
      cone(4.2, 2.3, "#d9b066", 4)
        .rotateY(Math.PI / 4)
        .translate(x, 4.3, z),
      box(3.4, 1, 0.5, "#c98a4b").translate(x, 1.2, z - 1.6),
    );
  }
  scene.add(solid(props, false));
  const boats = [-34, 6, 38].map((x, index) => {
    const boat = solid([
      round(1.5, "#8a5a2c", 14).scale(1, 0.5, 1).translate(0, 0.1, 0),
      tube(1.5, 1.45, 0.16, "#d9a860", 16).translate(0, 0.42, 0),
      tube(0.04, 0.04, 1.6, "#5f3519", 5).rotateZ(0.7).translate(1, 0.8, 0),
    ]);
    boat.position.set(x, 0.1, -40 - index * 7);
    arena.onFrame((seconds) => {
      boat.position.y = 0.1 + Math.sin(seconds * 1.1 + index) * 0.16;
      boat.rotation.z = Math.sin(seconds * 0.9 + index * 2) * 0.09;
    });
    return boat;
  });
  const islands = [-95, -52, 24, 70, 118].map((x, index) =>
    faceted(
      merge([
        round(15 + rng() * 6, index % 2 ? "#6fa088" : "#7daa90", 9)
          .scale(1.1, 1.35 + rng() * 0.5, 0.9)
          .translate(x, -4, -170 - rng() * 30),
        round(9 + rng() * 4, "#86b295", 8)
          .scale(1.2, 1, 1)
          .translate(x + 15, -3, -165),
      ]),
    ),
  );
  scene.add(...boats, solid(islands));
  flag(arena, arena.side(0, 1), [-15, 0.4, HALF_WIDTH + 5.4], 1.6, "vn");
  flag(arena, arena.side(0, -1), [12, 0.4, -HALF_WIDTH - 5], 1.5, "vn");
  flag(arena, arena.side(0, -1), [-12, 0.4, -HALF_WIDTH - 5], 1.5, "vn");
}
