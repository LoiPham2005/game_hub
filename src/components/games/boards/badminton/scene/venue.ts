import {
  AdditiveBlending,
  type BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  Sprite,
  SpriteMaterial,
} from "three";
import { HALF_LENGTH, type VenueId } from "@/games/badminton/court";
import { seededRng } from "@/games/rng";
import type { Rng } from "@/games/types";
import { Crowd, type Fan } from "../../three/crowd";
import { flagTexture } from "../../three/flag";
import { canvasTexture, softDot } from "../../three/kit";
import { ball, box, cone, faceted, merge, round, tube } from "../../three/shapes";
import { createSky, type SkyTheme } from "../../three/sky";
import { MAT, Net, createMat } from "./court";

type Theme = {
  mat: [string, string];
  sky: SkyTheme | null;
  back: string;
  fog: [string, number, number];
  hemi: [string, string, number];
  light: number;
  sun: [number, number, number];
};
const THEMES: Record<VenueId, Theme> = {
  arena: {
    mat: ["#12805c", "#1c4f9c"],
    sky: null,
    back: "#0d1428",
    fog: ["#0d1428", 17, 44],
    hemi: ["#d9e4ff", "#54402f", 1.5],
    light: 2.4,
    sun: [-5, 17, 7],
  },
  park: {
    mat: ["#3a8f5c", "#c65b3c"],
    sky: {
      sky: { top: "#4a9be0", middle: "#a9d8f2", horizon: "#ffe2b8" },
      sun: { color: "#fff0cd", direction: [-0.5, 0.6, 0.4] },
      isNight: false,
    },
    back: "#a9d8f2",
    fog: ["#d5e8ea", 45, 170],
    hemi: ["#e8f4ff", "#7f9a62", 1.75],
    light: 2.5,
    sun: [-13, 17, 11],
  },
  rooftop: {
    mat: ["#5a3fa0", "#1d2350"],
    sky: {
      sky: { top: "#0a0e2c", middle: "#2b2560", horizon: "#7d3f70" },
      sun: { color: "#dfe6ff", direction: [0.4, 0.7, 0.5] },
      isNight: true,
    },
    back: "#27245a",
    fog: ["#2b2559", 40, 190],
    hemi: ["#b9c4ff", "#4b3f5e", 1.7],
    light: 2.3,
    sun: [8, 16, 9],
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

type Ad = readonly [text: string, ink: string, paper: string];
const ADS: Ad[] = [
  ["GÓC CHƠI", "#ffffff", "#c4281f"],
  ["BÚN CHẢ CÔ BA", "#5a2b08", "#ffd06a"],
  ["TRÀ ĐÁ VỈA HÈ", "#0f3d2a", "#a9e8b0"],
  ["GÓC CHƠI", "#ffffff", "#1d57b8"],
  ["XÔI SÁNG 10K", "#ffe27a", "#7a1f12"],
  ["CĂNG VỢT LẤY NGAY", "#103a4a", "#8ce0f0"],
];

function adBoard([text, ink, paper]: Ad, width: number): Mesh {
  const map = canvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = ink;
    ctx.font = "900 70px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 68, 470);
  });
  return new Mesh(new PlaneGeometry(width, width / 4), new MeshBasicMaterial({ map }));
}

export class Venue {
  readonly scene = new Scene();
  readonly net = new Net();
  private readonly ends: { group: Group; side: 1 | -1 }[] = [];
  private readonly crowds: Crowd[] = [];
  private readonly sun: DirectionalLight;
  private readonly movers: ((seconds: number) => void)[] = [];
  private thrill = 0;

  constructor(id: VenueId, isDoubles: boolean, isFine: boolean) {
    const theme = THEMES[id];
    const { scene } = this;
    if (theme.sky) scene.add(createSky(theme.sky));
    else scene.background = new Color(theme.back);
    scene.fog = new Fog(...theme.fog);
    scene.add(new HemisphereLight(...theme.hemi));
    this.sun = new DirectionalLight("#fff6e4", theme.light);
    this.sun.position.set(...theme.sun);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(isFine ? 2048 : 1024);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    Object.assign(this.sun.shadow.camera, {
      left: -10.5,
      right: 10.5,
      top: 8,
      bottom: -8,
      near: 2,
      far: 45,
    });
    scene.add(this.sun, createMat(...theme.mat, isDoubles), this.net.group);
    for (const side of [-1, 1] as const) {
      const end = { group: new Group(), side };
      this.ends.push(end);
      scene.add(end.group);
    }
    ({ arena, park, rooftop })[id](this, seededRng(9), isFine);
  }

  /** Nhóm cảnh ở một đầu sân; đầu có máy quay thì giấu đi. */
  end(side: 1 | -1): Group {
    return this.ends.find((end) => end.side === side)!.group;
  }

  seat(group: Object3D, fans: Fan[], rng: Rng): void {
    const crowd = new Crowd(fans, rng);
    this.crowds.push(crowd);
    group.add(crowd.group);
  }

  onFrame(mover: (seconds: number) => void): void {
    this.movers.push(mover);
  }

  clearView(eyeX: number): void {
    for (const { group, side } of this.ends) group.visible = eyeX * side < MAT.x + 0.5;
  }

  animate(seconds: number, elapsed: number, thrill: number): void {
    const rate = thrill > this.thrill ? 7 : 1.8;
    this.thrill += (thrill - this.thrill) * (1 - Math.exp(-rate * elapsed));
    for (const crowd of this.crowds) crowd.animate(seconds, this.thrill);
    for (const move of this.movers) move(seconds);
    this.net.update(elapsed);
  }

  dropShadows(): void {
    this.sun.castShadow = false;
  }
}

/** Ghế trọng tài cách giữa lưới. */
const CHAIR_GAP = 4.15;
/** Trọng tài ngồi ghế cao cạnh cột lưới, hai trọng tài biên ngồi góc sân. */
function officials(venue: Venue): void {
  const person = (shirt: string) => [
    tube(0.17, 0.21, 0.6, shirt, 10).translate(0, 0.42, 0),
    box(0.4, 0.16, 0.46, "#20242f").translate(0, 0.1, 0.16),
    round(0.16, "#e9b98f", 12).translate(0, 0.88, 0),
    round(0.168, "#20171a", 12).scale(1, 0.8, 1).translate(0, 0.94, -0.03),
  ];
  const chair = [
    ...[-0.3, 0.3].flatMap((x) =>
      [-0.3, 0.3].map((z) => tube(0.03, 0.03, 1.5, "#cfd6e0", 6).translate(x, 0.75, z)),
    ),
    box(0.74, 0.07, 0.7, "#2d6cd6").translate(0, 1.5, 0),
    box(0.74, 0.6, 0.06, "#2d6cd6").translate(0, 1.85, -0.34),
    ...[0.45, 0.95].map((y) => box(0.6, 0.05, 0.05, "#cfd6e0").translate(0, y, 0.3)),
    ...person("#f3f5f9").map((part) => part.translate(0, 1.5, 0)),
  ];
  const parts = chair.map((part) => part.translate(0, 0, -CHAIR_GAP));
  for (const side of [-1, 1] as const) {
    const lineJudge = [
      ...person("#2d6cd6"),
      box(0.44, 0.44, 0.44, "#8fa0b8").translate(0, -0.12, 0),
    ].map((part) => part.translate(side * (HALF_LENGTH - 0.6), 0.34, -CHAIR_GAP - 0.3));
    venue.end(side).add(solid(lineJudge, true));
  }
  venue.scene.add(solid(parts, true));
}

function stands(
  venue: Venue,
  rng: Rng,
  { rows, density, seat }: { rows: number; density: number; seat: [string, string] },
): void {
  const step = 0.92;
  const build = (group: Object3D, x: number, z: number, length: number, base: number) => {
    const turn = Math.atan2(-x, -z);
    const at = (along: number, out: number): [number, number] =>
      x === 0 ? [along * z, z * out] : [x * out, -along * x];
    const parts: BufferGeometry[] = [];
    const fans: Fan[] = [];
    for (let row = 0; row < rows; row++) {
      const out = base + row * step;
      const height = 0.9 + row * 0.55;
      const [px, pz] = at(0, out + step / 2);
      parts.push(
        box(length, height, step, row % 2 ? "#39455f" : "#414e6b")
          .rotateY(turn)
          .translate(px, height / 2, pz),
      );
      for (let i = 0; i < length / 0.74 - 1; i++) {
        const along = -length / 2 + 0.7 + i * 0.74;
        const [sx, sz] = at(along, out + step * 0.62);
        parts.push(
          box(0.54, 0.34, 0.1, seat[Math.floor(i / 9) % 2]!)
            .rotateY(turn)
            .translate(sx, height + 0.24, sz),
        );
        if (rng() > density) continue;
        const [fx, fz] = at(along + (rng() - 0.5) * 0.12, out + step * 0.42);
        fans.push({ x: fx, y: height - 0.1, z: fz, turn: turn + (rng() - 0.5) * 0.4 });
      }
    }
    group.add(solid(parts));
    venue.seat(group, fans, rng);
  };
  build(venue.scene, 0, -1, 30, 7.4);
  build(venue.scene, 0, 1, 30, 7.4);
  build(venue.end(-1), -1, 0, 15, 12.2);
  build(venue.end(1), 1, 0, 15, 12.2);
}

// --- Nhà thi đấu ------------------------------------------------------------------------------

function arena(venue: Venue, rng: Rng, isFine: boolean): void {
  const { scene } = venue;
  const planks = canvasTexture(512, 512, (ctx) => {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `hsl(${28 + rng() * 5} ${46 + rng() * 8}% ${50 + rng() * 9}%)`;
      ctx.fillRect(0, i * 32, 512, 32);
      ctx.fillStyle = "rgb(60 30 10 / 0.35)";
      ctx.fillRect(0, i * 32, 512, 2);
      ctx.fillRect(rng() * 512, i * 32, 2, 32);
    }
  });
  planks.wrapS = planks.wrapT = RepeatWrapping;
  planks.repeat.set(12, 9);
  const floor = new Mesh(
    new PlaneGeometry(60, 44).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ map: planks }),
  );
  floor.receiveShadow = true;
  scene.add(floor);
  stands(venue, rng, {
    rows: isFine ? 9 : 7,
    density: isFine ? 0.85 : 0.6,
    seat: ["#e8453c", "#f2b632"],
  });
  officials(venue);

  // Biển quảng cáo chữ A quanh sân.
  [-9.25, -5, 5, 9.25].forEach((x, index) => {
    for (const z of [-1, 1]) {
      const ad = adBoard(ADS[(index + (z > 0 ? 3 : 0)) % ADS.length]!, 4.2);
      ad.position.set(x, 0.55, z * 6.7);
      ad.rotation.set(0, z > 0 ? Math.PI : 0, 0);
      scene.add(ad);
    }
  });
  for (const side of [-1, 1] as const)
    [-4.4, 0, 4.4].forEach((z, index) => {
      const ad = adBoard(ADS[(index + (side > 0 ? 1 : 4)) % ADS.length]!, 4.2);
      ad.position.set(side * 11.2, 0.55, z);
      ad.rotation.y = (-side * Math.PI) / 2;
      venue.end(side).add(ad);
    });

  // Tường, băng rôn, cờ treo và dàn đèn trần.
  const walls: BufferGeometry[] = [];
  const lights: BufferGeometry[] = [];
  for (const z of [-1, 1]) {
    walls.push(
      box(60, 16, 0.5, "#223055").translate(0, 8, z * 17),
      box(60, 1.2, 0.6, "#c4281f").translate(0, 7.4, z * 16.8),
    );
  }
  for (const x of [-1, 1])
    walls.push(
      box(0.5, 16, 36, "#1d294a").translate(x * 24, 8, 0),
      box(0.6, 1.2, 36, "#c4281f").translate(x * 23.8, 7.4, 0),
    );
  for (let x = -20; x <= 20; x += 5) {
    walls.push(box(0.25, 0.6, 34, "#39466b").translate(x, 13.4, 0));
    for (const z of [-9, -3, 3, 9])
      lights.push(box(2.6, 0.12, 0.8, "#fffdf2").translate(x + 2.5, 13, z));
  }
  scene.add(solid(walls), glowing(lights));
  const flag = flagTexture("vn");
  for (const side of [-1, 1])
    for (const z of [-7, 0, 7]) {
      const cloth = new Mesh(
        new PlaneGeometry(4.2, 2.8),
        new MeshBasicMaterial({ map: flag, side: DoubleSide }),
      );
      cloth.position.set(side * 23.4, 10.6, z);
      cloth.rotation.y = (-side * Math.PI) / 2;
      scene.add(cloth);
    }
  // Chùm đèn rọi xuống sân.
  const dot = softDot();
  for (const x of [-11, 11])
    for (const z of [-12, 12]) {
      const glow = new Sprite(
        new SpriteMaterial({
          map: dot,
          color: "#dfe9ff",
          transparent: true,
          opacity: 0.5,
          blending: AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      glow.position.set(x, 12, z);
      glow.scale.setScalar(8);
      scene.add(glow);
    }
}

// --- Công viên buổi sáng -------------------------------------------------------------------------

function tree(rng: Rng, isPink: boolean): BufferGeometry[] {
  const greens = isPink ? ["#f28bb0", "#f7a8c4", "#e8739d"] : ["#4c9a45", "#63b053", "#3c8340"];
  const parts = [
    tube(0.18, 0.3, 2.6, "#7a5233", 7).translate(0, 1.3, 0),
    tube(0.09, 0.14, 1.5, "#7a5233", 5).rotateZ(-0.7).translate(0.5, 2.6, 0),
  ];
  for (let i = 0; i < 7; i++) {
    const angle = rng() * 7;
    const out = i === 0 ? 0 : 0.7 + rng() * 0.7;
    parts.push(
      ball(0.95 + rng() * 0.5, greens[i % 3]!)
        .scale(1, 0.8, 1)
        .translate(Math.cos(angle) * out, 3.2 + rng() * 1.3, Math.sin(angle) * out),
    );
  }
  return parts.map((part) => faceted(part));
}

function park(venue: Venue, rng: Rng, isFine: boolean): void {
  const { scene } = venue;
  const tiles = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = "#b8a98f";
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 8; x++)
      for (let y = 0; y < 8; y++) {
        ctx.fillStyle = `hsl(${32 + rng() * 10} ${20 + rng() * 10}% ${66 + rng() * 9}%)`;
        ctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
      }
  });
  tiles.wrapS = tiles.wrapT = RepeatWrapping;
  tiles.repeat.set(9, 6);
  const plaza = new Mesh(
    new PlaneGeometry(36, 24).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ map: tiles }),
  );
  plaza.receiveShadow = true;
  const grass = new Mesh(
    new PlaneGeometry(260, 260).rotateX(-Math.PI / 2).translate(0, -0.05, 0),
    new MeshLambertMaterial({ color: "#7fb55e" }),
  );
  grass.receiveShadow = true;
  scene.add(grass, plaza);

  // Hồ nước hai đầu sân, tháp cổ nhỏ trên gò và cầu gỗ đỏ.
  const props: BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const lake = new Mesh(
      new PlaneGeometry(56, 110).rotateX(-Math.PI / 2),
      new MeshLambertMaterial({ color: "#5fa9a0", emissive: "#1f5a58", emissiveIntensity: 0.5 }),
    );
    lake.position.set(side * 50, -0.02, 0);
    venue.end(side).add(lake);
    const tower: BufferGeometry[] = [
      round(5, "#6fa95a", 14).scale(1.4, 0.22, 1).translate(0, 0, 0),
      box(3.4, 1.7, 2.6, "#cfc3a4").translate(0, 1.6, 0),
      box(2.7, 1.4, 2.1, "#d8ccb0").translate(0, 3.1, 0),
      box(1.8, 1.2, 1.5, "#cfc3a4").translate(0, 4.4, 0),
      ...[2.5, 3.85, 5.05].map((y, index) =>
        box(3.9 - index * 0.85, 0.16, 3.1 - index * 0.65, "#8a7f68").translate(0, y, 0),
      ),
      cone(1.3, 0.9, "#8a7f68", 4)
        .rotateY(Math.PI / 4)
        .translate(0, 5.55, 0),
      ...[-1, 0, 1].flatMap((i) => [
        box(0.6, 0.9, 2.7, "#5c5342").translate(i * 1.05, 1.5, 0),
        box(3.5, 0.9, 0.55, "#5c5342").translate(0, 1.5, i * 0.8),
      ]),
    ];
    const bridge: BufferGeometry[] = [];
    for (let i = -8; i <= 8; i++) {
      const lift = Math.cos((i / 8) * 1.4) * 1.1;
      bridge.push(
        box(1.7, 0.14, 1.25, "#c9362c").translate(0, lift, i * 1.2),
        ...[-0.8, 0.8].flatMap((x) => [
          tube(0.05, 0.05, 1, "#d8453a", 6).translate(x, lift + 0.5, i * 1.2),
          box(0.08, 0.08, 1.25, "#e8584c").translate(x, lift + 0.95, i * 1.2),
        ]),
      );
    }
    props.push(
      ...tower.map((part) => part.scale(1.5, 1.5, 1.5).translate(side * 45, 0, -7)),
      ...bridge.map((part) => part.translate(side * 34, 0, 19)),
    );
  }
  for (let i = 0; i < 46; i++) {
    const isSide = i < 26;
    const x = isSide ? -34 + (i % 13) * 5.6 + rng() * 2 : (i % 2 ? 1 : -1) * (19 + rng() * 4);
    const z = isSide ? (i < 13 ? 1 : -1) * (12.5 + rng() * 9) : (rng() - 0.5) * 44;
    if (!isSide && Math.abs(z) < 7) continue;
    const size = 0.85 + rng() * 0.75;
    props.push(
      ...tree(rng, rng() < 0.22).map((part) => part.scale(size, size, size).translate(x, 0, z)),
    );
  }
  // Ghế đá, đèn công viên, xe đạp dựng cạnh sân.
  for (const z of [-1, 1])
    for (const x of [-9, -3.2, 3.2, 9]) {
      props.push(
        box(2.1, 0.13, 0.55, "#d9d4c8").translate(x, 0.46, z * 7.4),
        box(0.18, 0.44, 0.5, "#c5bfb1").translate(x - 0.75, 0.22, z * 7.4),
        box(0.18, 0.44, 0.5, "#c5bfb1").translate(x + 0.75, 0.22, z * 7.4),
      );
    }
  for (const [x, z] of [
    [-12.5, -7.8],
    [12.5, -7.8],
    [-12.5, 7.8],
    [12.5, 7.8],
  ] as const)
    props.push(
      tube(0.06, 0.1, 3.4, "#2f4a3e", 8).translate(x, 1.7, z),
      round(0.26, "#fff3cf", 12).translate(x, 3.5, z),
    );
  scene.add(solid(props));
  officials(venue);

  const fans: Fan[] = [];
  for (const z of [-1, 1])
    for (const bench of [-9, -3.2, 3.2, 9])
      for (const seat of [-0.6, 0, 0.6])
        if (rng() < 0.8)
          fans.push({ x: bench + seat, y: 0.42, z: z * 7.35, turn: z > 0 ? Math.PI : 0 });
  for (let i = 0; i < (isFine ? 60 : 36); i++) {
    const z = (i % 2 ? 1 : -1) * (8.6 + rng() * 2);
    fans.push({ x: (rng() - 0.5) * 26, y: 0, z, turn: z > 0 ? Math.PI : 0 });
  }
  venue.seat(scene, fans, rng);
  for (const side of [-1, 1] as const)
    venue.seat(
      venue.end(side),
      Array.from({ length: 12 }, () => ({
        x: side * (12.5 + rng() * 3),
        y: 0,
        z: (rng() - 0.5) * 15,
        turn: (-side * Math.PI) / 2,
      })),
      rng,
    );

  // Lá rơi lững lờ.
  const leaves = solid(
    Array.from({ length: 26 }, () =>
      box(0.13, 0.015, 0.09, rng() < 0.5 ? "#f2a0bd" : "#e9c35a").translate(
        (rng() - 0.5) * 30,
        rng() * 6,
        (rng() < 0.5 ? 1 : -1) * (5 + rng() * 5),
      ),
    ),
  );
  leaves.receiveShadow = false;
  const twin = leaves.clone();
  scene.add(leaves, twin);
  venue.onFrame((seconds) => {
    const drop = (seconds * 0.5) % 6;
    leaves.position.set(Math.sin(seconds * 0.7) * 0.8, -drop, 0);
    twin.position.set(Math.sin(seconds * 0.7) * 0.8, 6 - drop, 0);
  });
}

// --- Sân thượng ban đêm ------------------------------------------------------------------------------

function neon(text: string, color: string, width: number): Mesh {
  const map = canvasTexture(512, 160, (ctx) => {
    ctx.fillStyle = "#140d22";
    ctx.fillRect(0, 0, 512, 160);
    ctx.font = "900 96px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = color;
    ctx.shadowBlur = 26;
    ctx.fillStyle = color;
    for (let i = 0; i < 3; i++) ctx.fillText(text, 256, 84, 460);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff6ee";
    ctx.globalAlpha = 0.55;
    ctx.fillText(text, 256, 84, 460);
  });
  return new Mesh(
    new PlaneGeometry(width, width * 0.3125),
    new MeshBasicMaterial({ map, fog: false }),
  );
}

function rooftop(venue: Venue, rng: Rng, isFine: boolean): void {
  const { scene } = venue;
  const deck = new Mesh(
    new PlaneGeometry(31, 21).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ color: "#7d6a72" }),
  );
  deck.receiveShadow = true;
  scene.add(deck);
  const parts: BufferGeometry[] = [box(31, 40, 21, "#4a3f52").translate(0, -20.02, 0)];
  const lit: BufferGeometry[] = [];
  // Lan can và lưới chắn cầu bay ra ngoài.
  for (const z of [-1, 1]) {
    parts.push(box(31, 0.9, 0.3, "#a7746a").translate(0, 0.45, z * 10.4));
    for (let x = -15; x <= 15; x += 3)
      parts.push(tube(0.05, 0.05, 3.6, "#8f9bb8", 6).translate(x, 1.8, z * 10.4));
  }
  for (const side of [-1, 1] as const) {
    const wall = [box(0.3, 0.9, 21, "#a7746a").translate(side * 15.4, 0.45, 0)];
    for (let z = -9; z <= 9; z += 3)
      wall.push(tube(0.05, 0.05, 3.6, "#8f9bb8", 6).translate(side * 15.4, 1.8, z));
    // Bồn nước inox, dàn dây phơi, chậu hoa giấy.
    for (const z of [-7.4, 7.6])
      wall.push(
        ...[-0.6, 0.6].map((d) =>
          box(0.12, 1.2, 1.4, "#6b7488").translate(side * 13.4 + d, 0.6, z),
        ),
        tube(0.95, 0.95, 2.3, "#ccd6e2", 16)
          .rotateX(Math.PI / 2)
          .translate(side * 13.4, 2.1, z),
      );
    wall.push(
      ...[-3, 3].map((z) => tube(0.05, 0.05, 2.3, "#d9dee8", 6).translate(side * 13.6, 1.15, z)),
      ...["#e8584c", "#f4f1ea", "#4a9be0", "#f6c342", "#e88fc0"].map((color, index) =>
        box(0.04, 0.95, 0.8, color).translate(side * 13.6, 1.75, -2.2 + index * 1.1),
      ),
    );
    venue.end(side).add(solid(wall, true));
  }
  for (const [x, z] of [
    [-12.5, -9.3],
    [-7, -9.4],
    [7.5, -9.4],
    [12, -9.3],
    [-10, 9.3],
    [10.5, 9.3],
  ] as const)
    parts.push(
      tube(0.42, 0.3, 0.55, "#b5573a", 10).translate(x, 0.28, z),
      ...[0, 2, 4].map((a) =>
        ball(0.42, a ? "#e0407f" : "#4c9a45").translate(
          x + Math.cos(a) * 0.3,
          0.95 + a * 0.08,
          z + Math.sin(a) * 0.3,
        ),
      ),
    );
  scene.add(solid(parts));

  // Dây bóng đèn vắt ngang sân; dây gần máy quay thì ẩn theo đầu sân.
  for (const x of [-9, -3, 3, 9]) {
    const bulbs = Array.from({ length: 19 }, (_, i) => {
      const part = i / 18;
      return ball(0.09, i % 4 ? "#ffd98a" : "#ff9a6b", 1).translate(
        x + Math.sin(part * 5) * 0.3,
        6.2 - Math.sin(part * Math.PI) * 1.1,
        -10.4 + part * 20.8,
      );
    });
    if (Math.abs(x) < 5) lit.push(...bulbs);
    else venue.end(x < 0 ? -1 : 1).add(glowing(bulbs));
  }

  // Phố nhà ống và cao ốc sáng đèn bên dưới.
  const city: BufferGeometry[] = [];
  for (let i = 0; i < 74; i++) {
    const angle = rng() * Math.PI * 2;
    const far = 24 + rng() * 75;
    const [x, z] = [Math.cos(angle) * far * 1.25, Math.sin(angle) * far];
    if (Math.abs(x) < 20 && Math.abs(z) < 15) continue;
    const isTower = far > 55 && rng() < 0.55;
    const [size, top] = [4 + rng() * 5, isTower ? 6 + rng() * 26 : -7 + rng() * 7];
    const height = top + 24;
    const wall = ["#3a3763", "#46406f", "#564a78", "#2f335f"][i % 4]!;
    const turn = -angle;
    city.push(
      box(size, height, size, wall)
        .rotateY(turn)
        .translate(x, top - height / 2, z),
    );
    for (let w = 0; w < (isFine ? 16 : 9); w++)
      lit.push(
        box(0.12, 0.95, 0.75, rng() < 0.6 ? "#ffd58a" : "#a9ccff")
          .translate(
            -size / 2 - 0.03,
            top - 1 - rng() * Math.min(18, height),
            (rng() - 0.5) * size * 0.8,
          )
          .rotateY(turn)
          .translate(x, 0, z),
      );
  }
  scene.add(solid(city), glowing(lit));
  for (const side of [-1, 1] as const) {
    const signs = [
      neon("PHỞ", "#ff5a6e", 5),
      neon("KARAOKE", "#4ad8ff", 7),
      neon("GÓC CHƠI", "#ffd23c", 8),
    ];
    signs.forEach((sign, index) => {
      sign.position.set(side * (27 + index * 5), 3.6 + index * 2.6, (index - 1) * 12);
      sign.rotation.y = (-side * Math.PI) / 2;
      venue.end(side).add(sign);
    });
  }
  officials(venue);
  const fans: Fan[] = [];
  for (let i = 0; i < (isFine ? 52 : 34); i++) {
    const z = i % 2 ? 1 : -1;
    fans.push({
      x: -12 + (i >> 1) * 0.95 + rng() * 0.4,
      y: 0,
      z: z * (7.6 + rng() * 1.6),
      turn: z > 0 ? Math.PI : 0,
    });
  }
  venue.seat(scene, fans, rng);
}
