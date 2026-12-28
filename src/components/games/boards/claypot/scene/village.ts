import {
  type BufferGeometry,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  RepeatWrapping,
  Scene,
  TubeGeometry,
  Vector3,
} from "three";
import { seededRng } from "@/games/rng";
import { ball, box, cone, faceted, merge, paint, round, tube } from "../../three/shapes";
import { canvasTexture } from "../../three/kit";
import { createSky, type SkyTheme } from "../../three/sky";

export const ROPE_HEIGHT = 3.35;
const POLE_X = 5.3;
const DUSK: SkyTheme = {
  sky: { top: "#2b2a6b", middle: "#c5548a", horizon: "#ffb463" },
  sun: { color: "#ffd28a", direction: [-0.35, 0.16, -0.9] },
  isNight: false,
};
/** Năm màu cờ hội. */
const FESTIVE = ["#e5322d", "#f7b500", "#1f9d61", "#2f7de0", "#f6f0e2"];
const WOOD = "#7a3f22";
const BAMBOO = "#b9a24a";

const painted = () => new MeshLambertMaterial({ vertexColors: true });
const solid = (parts: BufferGeometry[], isShading = true) => {
  const mesh = new Mesh(merge(parts), painted());
  mesh.castShadow = isShading;
  mesh.receiveShadow = true;
  return mesh;
};
const cord = (points: [number, number, number][], radius: number, color: string) =>
  paint(
    new TubeGeometry(
      new CatmullRomCurve3(points.map((point) => new Vector3(...point))),
      24,
      radius,
      5,
    ),
    color,
  );

/** Sân gạch Bát Tràng: gạch vuông đỏ, mạch vữa sáng, viên đậm viên nhạt. */
function bricks() {
  const rng = seededRng(5);
  const map = canvasTexture(512, 512, (ctx, size) => {
    ctx.fillStyle = "#7d6257";
    ctx.fillRect(0, 0, size, size);
    const cell = size / 8;
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        ctx.fillStyle = `hsl(${13 + rng() * 12} ${27 + rng() * 14}% ${45 + rng() * 11}%)`;
        ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
        ctx.fillStyle = "rgb(255 220 180 / 0.13)";
        ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, 4);
      }
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rng() < 0.5 ? "rgb(60 25 15 / 0.16)" : "rgb(255 225 190 / 0.13)";
      ctx.fillRect(rng() * size, rng() * size, 2 + rng() * 3, 2 + rng() * 3);
    }
  });
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(6, 7);
  return map;
}

/** Mái đình: dốc võng, bốn góc đao cong vút lên. */
function curvedRoof(halfWidth: number, halfDepth: number, height: number): BufferGeometry {
  const roof = new PlaneGeometry(halfWidth * 2, halfDepth * 2, 48, 26).rotateX(-Math.PI / 2);
  const position = roof.getAttribute("position");
  const colors: number[] = [];
  const color = new Color();
  const ridge = halfWidth * 0.55;
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [Math.abs(position.getX(i)), Math.abs(position.getZ(i))];
    const down = Math.max(z / halfDepth, (x - ridge) / (halfWidth - ridge), 0);
    const corner = (x / halfWidth) ** 7 * (z / halfDepth) ** 5;
    position.setY(i, height * (1 - down) ** 1.35 + corner * 1.9 + (x / halfWidth) ** 6 * 0.35);
    color.set(i % 2 ? "#a8402c" : "#8d3021").lerp(new Color("#d8763f"), (1 - down) * 0.35);
    colors.push(color.r, color.g, color.b);
  }
  roof.setAttribute("color", new Float32BufferAttribute(colors, 3));
  roof.computeVertexNormals();
  return roof;
}

function communalHouse(): Group {
  const group = new Group();
  const parts = [
    box(23, 0.5, 11, "#a89684").translate(0, 0.25, 0),
    box(24.4, 0.26, 12.4, "#8f7f70").translate(0, 0.13, 0),
    box(8, 0.17, 1.4, "#b7a693").translate(0, 0.42, 6.1),
    box(18.5, 4.1, 0.3, "#6d2f1c").translate(0, 2.5, -2.6),
    // Xà ngang và diềm chạm sơn son.
    box(21.4, 0.42, 0.4, "#b3261e").translate(0, 4.35, 4.3),
    box(21.4, 0.14, 0.5, "#f0b429").translate(0, 4.08, 4.3),
    // Bức hoành phi.
    box(5.4, 1.05, 0.16, "#8c1712").translate(0, 3.45, 4.42),
    box(5.7, 0.12, 0.2, "#f0b429").translate(0, 4.0, 4.46),
    box(5.7, 0.12, 0.2, "#f0b429").translate(0, 2.92, 4.46),
  ];
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const x = i * 3.1;
    parts.push(
      tube(0.27, 0.3, 4, "#b3261e", 12).translate(x, 2.45, 4.2),
      tube(0.42, 0.5, 0.3, "#c9bba9", 12).translate(x, 0.62, 4.2),
      box(1.9, 3, 0.12, "#8a3b20").translate(x, 2, -2.35),
      box(1.5, 1.2, 0.14, "#ffcf6e").translate(x, 2.5, -2.33),
    );
  }
  // Bốn chữ thiếp vàng trên hoành phi: chỉ là hoạ tiết.
  for (let i = -1.5; i <= 1.5; i++) {
    parts.push(
      box(0.62, 0.1, 0.05, "#ffd257").translate(i * 1.1, 3.68, 4.52),
      box(0.1, 0.62, 0.05, "#ffd257").translate(i * 1.1, 3.44, 4.52),
      box(0.46, 0.09, 0.05, "#ffd257").translate(i * 1.1, 3.3, 4.52),
    );
  }
  group.add(solid(parts));
  const roof = new Mesh(curvedRoof(13.4, 7.6, 5.2), painted());
  roof.position.y = 4.5;
  roof.castShadow = true;
  group.add(roof);
  const eaves = new Mesh(curvedRoof(13.4, 7.6, 0.3), painted());
  eaves.position.y = 4.38;
  eaves.scale.y = -0.15;
  const crest = [
    box(14.8, 0.5, 0.5, "#e8d6b8").translate(0, 9.75, 0),
    ball(0.62, "#ffcf5c", 2).translate(0, 10.7, 0),
    cone(0.4, 1.1, "#ff9b3d", 6).translate(0, 11.5, 0),
  ];
  for (const side of [-1, 1]) {
    // Rồng chầu cách điệu ở hai đầu nóc.
    crest.push(
      box(1.7, 0.42, 0.36, "#2d9c86")
        .rotateZ(side * 0.5)
        .translate(side * 6.3, 10.3, 0),
      ball(0.42, "#39b89d", 1).translate(side * 5.5, 10.75, 0),
      cone(0.2, 0.7, "#ffcf5c", 5)
        .rotateZ(side * -0.7)
        .translate(side * 6.95, 10.95, 0),
    );
  }
  group.add(eaves, solid(crest));
  group.position.set(0, 0, -20);
  return group;
}

/** Cây đa đầu làng: thân nhiều múi, rễ phụ buông, tán tầng tầng. */
function banyan(rng: () => number): Mesh {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    parts.push(
      tube(0.32, 0.75, 6, i % 2 ? "#6b4a33" : "#7c573c", 7)
        .rotateZ(Math.cos(angle) * 0.12)
        .rotateX(Math.sin(angle) * -0.12)
        .translate(Math.cos(angle) * 0.75, 3, Math.sin(angle) * 0.75),
    );
  }
  for (let i = 0; i < 26; i++) {
    const angle = rng() * Math.PI * 2;
    const far = Math.sqrt(rng()) * 5.6;
    const y = 7 + (1 - far / 6) * 3 + rng() * 0.9;
    const green = ["#2f6b3a", "#3c8144", "#4a934a", "#2a5d3b"][i % 4]!;
    parts.push(
      faceted(ball(1.5 + rng() * 0.9, green, 1))
        .scale(1.2, 0.75, 1.2)
        .translate(Math.cos(angle) * far, y, Math.sin(angle) * far),
    );
    if (i % 2) continue;
    const length = 2.5 + rng() * 3;
    parts.push(
      tube(0.03, 0.05, length, "#8a6a4c", 4).translate(
        Math.cos(angle) * far * 0.8,
        y - 0.5 - length / 2,
        Math.sin(angle) * far * 0.8,
      ),
    );
  }
  return solid(parts);
}

function bambooClump(rng: () => number): Mesh {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const [x, z] = [(rng() - 0.5) * 4, (rng() - 0.5) * 3];
    const height = 7 + rng() * 4;
    const lean = (rng() - 0.5) * 0.36;
    parts.push(
      tube(0.07, 0.11, height, i % 3 ? "#6f9a3c" : "#8fae4a", 6)
        .translate(0, height / 2, 0)
        .rotateZ(lean)
        .translate(x, 0, z),
    );
    for (let leaf = 0; leaf < 5; leaf++) {
      const y = height * (0.55 + leaf * 0.1);
      parts.push(
        faceted(cone(0.75, 1.5, leaf % 2 ? "#4f8f3a" : "#6aa943", 4))
          .scale(1, 1, 0.35)
          .rotateZ(leaf % 2 ? 2 : -2)
          .rotateY(rng() * 6)
          .translate(x - Math.sin(lean) * y, y, z),
      );
    }
  }
  return solid(parts);
}

function arecaPalm(height: number): BufferGeometry[] {
  const parts = [
    tube(0.13, 0.19, height, "#a08c74", 7).translate(0, height / 2, 0),
    tube(0.17, 0.15, 1, "#7aa04b", 7).translate(0, height + 0.3, 0),
  ];
  for (let i = 0; i < 9; i++) {
    parts.push(
      faceted(box(0.36, 0.06, 2.3, i % 2 ? "#3f8745" : "#54a04d"))
        .translate(0, 0, 1.15)
        .rotateX(i % 3 ? 0.35 : -0.25)
        .rotateY((i / 9) * Math.PI * 2)
        .translate(0, height + 0.75, 0),
    );
  }
  return parts;
}

function hut(roof: string): BufferGeometry[] {
  return [
    box(5, 2.4, 3.6, "#e4c998").translate(0, 1.2, 0),
    box(1.1, 1.8, 0.1, "#6e4327").translate(0, 0.9, 1.82),
    box(0.9, 0.8, 0.1, "#ffd27a").translate(1.6, 1.4, 1.82),
    box(0.9, 0.8, 0.1, "#ffd27a").translate(-1.6, 1.4, 1.82),
    faceted(cone(4.3, 2.4, roof, 4))
      .rotateY(Math.PI / 4)
      .scale(1, 1, 0.78)
      .translate(0, 3.55, 0),
  ];
}

/** Trống hội trên giá, cạnh sân. */
function drum(): BufferGeometry[] {
  return [
    tube(0.72, 0.72, 1.25, "#b3261e", 18).rotateX(Math.PI / 2),
    tube(0.8, 0.8, 0.4, "#c93327", 18).rotateX(Math.PI / 2),
    tube(0.68, 0.68, 1.3, "#f3e2bd", 18).rotateX(Math.PI / 2),
    ...[-0.5, 0.5].map((z) =>
      tube(0.76, 0.76, 0.1, "#f0b429", 18)
        .rotateX(Math.PI / 2)
        .translate(0, 0, z),
    ),
    ...[-1, 1].flatMap((side) => [
      box(0.14, 2.4, 0.14, WOOD).translate(side * 0.95, -0.35, 0),
      box(0.14, 0.14, 1.5, WOOD).translate(side * 0.95, -1.5, 0),
    ]),
    box(2.2, 0.14, 0.14, WOOD).translate(0, 0.9, 0),
  ].map((part) => part.translate(0, 1.55, 0));
}

function haystack(): BufferGeometry[] {
  return [
    round(1.7, "#e0b04a", 14).scale(1, 1.25, 1).translate(0, 1.3, 0),
    round(1.4, "#edc566", 14).scale(1, 1.2, 1).translate(0, 2.3, 0),
    tube(0.06, 0.06, 1.4, WOOD, 5).translate(0, 4.4, 0),
  ];
}

/** Hàng rào tre thấp bao quanh sân. */
function fence(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const run = (x1: number, z1: number, x2: number, z2: number) => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const turn = Math.atan2(x2 - x1, z2 - z1);
    const count = Math.round(length / 0.85);
    for (let i = 0; i <= count; i++) {
      const part = i / count;
      parts.push(
        tube(0.05, 0.06, 0.95, BAMBOO, 6).translate(
          x1 + (x2 - x1) * part,
          0.47,
          z1 + (z2 - z1) * part,
        ),
      );
    }
    for (const y of [0.38, 0.74]) {
      parts.push(
        tube(0.04, 0.04, length, "#cdb75c", 6)
          .rotateX(Math.PI / 2)
          .rotateY(turn)
          .translate((x1 + x2) / 2, y, (z1 + z2) / 2),
      );
    }
  };
  run(-6.5, 8.7, -6.5, -5);
  run(6.5, 8.7, 6.5, -5);
  run(-6.5, -5, 6.5, -5);
  run(-6.5, 8.7, -1.7, 8.7);
  run(6.5, 8.7, 1.7, 8.7);
  return parts;
}

/** Giàn treo niêu: hai cột tre bắt chéo, dây chão võng nhẹ, buộc dải lụa. */
function potFrame(): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (const lean of [-0.22, 0.22]) {
      parts.push(
        tube(0.075, 0.1, 4.1, BAMBOO, 7)
          .translate(0, 2.05, 0)
          .rotateX(lean)
          .translate(side * POLE_X, 0, -lean * 3.5),
      );
    }
    parts.push(tube(0.13, 0.13, 0.3, "#e5322d", 8).translate(side * POLE_X, 3.45, 0));
  }
  parts.push(
    tube(0.07, 0.07, POLE_X * 2 + 1, "#cdb75c", 7)
      .rotateZ(Math.PI / 2)
      .translate(0, ROPE_HEIGHT, 0),
  );
  for (let i = 0; i < 12; i++) {
    const x = -POLE_X + 0.45 + i * ((POLE_X * 2 - 0.9) / 11);
    parts.push(
      box(0.16, 0.62, 0.02, FESTIVE[i % 5]!)
        .rotateZ(Math.sin(i * 2.1) * 0.15)
        .translate(x, ROPE_HEIGHT - 0.3, 0.09),
    );
  }
  return parts;
}

/** Cờ hội vuông viền tua, năm vòng màu. */
function festivalFlag(): BufferGeometry[] {
  const parts = [tube(0.05, 0.07, 6.4, "#8a5a2c", 7).translate(0, 3.2, 0)];
  FESTIVE.forEach((color, index) => {
    const size = 2 - index * 0.38;
    parts.push(box(size, size, 0.03 + index * 0.012, color).translate(1.1, 5.2, 0));
  });
  for (let i = 0; i < 8; i++) {
    parts.push(
      cone(0.15, 0.32, "#f7b500", 4)
        .rotateZ(-Math.PI / 2)
        .translate(2.22, 4.35 + i * 0.245, 0),
    );
  }
  return parts;
}

export type Village = {
  scene: Scene;
  /** `cheer` từ 0 tới 1: dân làng nhảy mừng cao tới đâu. */
  animate: (seconds: number, cheer: number) => void;
  dropShadows: () => void;
  dispose: () => void;
};

export function createVillage(isDetailed: boolean): Village {
  const rng = seededRng(2027);
  const scene = new Scene();
  scene.background = new Color(DUSK.sky.horizon);
  scene.fog = new Fog(new Color("#e98f6c"), 30, 105);
  scene.add(createSky(DUSK));

  const sun = new DirectionalLight("#ffe4bd", 2.5);
  sun.position.set(-9, 15, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(isDetailed ? 2048 : 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, {
    left: -12,
    right: 12,
    top: 12,
    bottom: -12,
    near: 1,
    far: 45,
  });
  const glow = new PointLight("#ffb066", 18, 14, 1.7);
  glow.position.set(0, 4.7, 1.5);
  scene.add(sun, sun.target, glow, new HemisphereLight("#d9d6ff", "#7d6a62", 2.2));

  const yard = new Mesh(
    new PlaneGeometry(17, 20).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ map: bricks() }),
  );
  yard.position.set(0, 0.02, 0.5);
  yard.receiveShadow = true;
  const grass = new Mesh(
    paint(new PlaneGeometry(260, 260).rotateX(-Math.PI / 2), "#7d9a4a"),
    painted(),
  );
  grass.receiveShadow = true;
  scene.add(yard, grass, communalHouse());

  const tree = banyan(rng);
  tree.position.set(-15, 0, -9);
  const bamboo = bambooClump(rng);
  bamboo.position.set(15, 0, -10);
  const farBamboo = bamboo.clone();
  farBamboo.position.set(-15, 0, 15);
  scene.add(tree, bamboo, farBamboo);

  const props: BufferGeometry[] = [...fence(), ...potFrame()];
  const put = (parts: BufferGeometry[], x: number, z: number, turn = 0) =>
    props.push(...parts.map((part) => part.rotateY(turn).translate(x, 0, z)));
  put(drum(), 8.6, -3.6, -0.9);
  put(haystack(), 12.4, 2.4);
  put(haystack(), 14.8, 4.2);
  put(hut("#b98a44"), 17, 11, -1.9);
  put(hut("#a8763a"), -16, 5, 1.6);
  put(hut("#c0913f"), -8, 21, Math.PI - 0.2);
  put(hut("#a8763a"), 9, 22, Math.PI + 0.25);
  for (const [x, z, height] of [
    [-10.5, -7, 8],
    [10.8, -8.5, 9],
    [12, 9, 7.5],
    [-11.4, 9.5, 8.6],
    [3.6, 19, 8],
    [-3.4, 18, 9],
  ] as const)
    put(arecaPalm(height), x, z, x);
  for (const [x, z] of [
    [-7.3, -5.6],
    [7.3, -5.6],
    [-7.3, 3],
    [7.3, 5.6],
  ] as const)
    put(festivalFlag(), x, z, x > 0 ? 0.2 : Math.PI - 0.2);
  // Cổng làng sau lưng chỗ xuất phát.
  put(
    [
      ...[-1, 1].flatMap((side) => [
        box(1, 4, 1, "#d9b98a").translate(side * 2.6, 2, 0),
        box(1.3, 0.3, 1.3, "#a8402c").translate(side * 2.6, 4.1, 0),
        cone(0.5, 0.8, "#a8402c", 4).translate(side * 2.6, 4.6, 0),
      ]),
      box(4.6, 0.9, 0.7, "#c9a36f").translate(0, 3.7, 0),
      faceted(cone(3.4, 1.4, "#8d3021", 4))
        .rotateY(Math.PI / 4)
        .scale(1, 1, 0.42)
        .translate(0, 4.9, 0),
    ],
    0,
    13,
  );
  scene.add(solid(props));

  // Đồi xa.
  const hills = Array.from({ length: 13 }, (_, index) => {
    const angle = (index / 13) * Math.PI * 2;
    return round(13 + rng() * 9, index % 2 ? "#7a5b86" : "#8a6590", 12)
      .scale(1.6, 0.62, 1.3)
      .translate(Math.cos(angle) * 78, -2, Math.sin(angle) * 78);
  });
  scene.add(solid(hills, false));

  // Dây đèn lồng và cờ đuôi nheo chăng ngang sân.
  const lamps: Vector3[] = [];
  const strings: BufferGeometry[] = [];
  for (const [z, sag] of [
    [-4.4, 0.9],
    [2.4, 1.1],
    [7.6, 0.9],
  ] as const) {
    const point = (part: number): [number, number, number] => [
      -7.3 + part * 14.6,
      6.1 - Math.sin(part * Math.PI) * sag,
      z,
    ];
    strings.push(
      cord(
        Array.from({ length: 9 }, (_, i) => point(i / 8)),
        0.022,
        "#5a3626",
      ),
    );
    for (let i = 1; i < 16; i++) {
      const [x, y] = point(i / 16);
      if (i % 3 === 2) {
        lamps.push(new Vector3(x, y - 0.42, z));
        strings.push(
          tube(0.14, 0.14, 0.07, "#f0b429", 8).translate(x, y - 0.12, z),
          tube(0.14, 0.14, 0.07, "#f0b429", 8).translate(x, y - 0.72, z),
          tube(0.012, 0.05, 0.36, "#f0b429", 5).translate(x, y - 0.93, z),
        );
      } else {
        strings.push(
          cone(0.16, 0.38, FESTIVE[i % 5]!, 3)
            .rotateX(Math.PI)
            .translate(x, y - 0.2, z),
        );
      }
    }
  }
  scene.add(solid(strings, false));
  const lanterns = new InstancedMesh(
    round(0.31, "#ffffff", 14).scale(1, 0.92, 1),
    new MeshBasicMaterial({ vertexColors: true }),
    lamps.length,
  );
  scene.add(lanterns);

  // Dân làng đi xem hội.
  const people: { x: number; z: number; turn: number; beat: number; size: number }[] = [];
  const seatRow = (x: number, z: number) =>
    people.push({
      x: x + (rng() - 0.5) * 0.5,
      z: z + (rng() - 0.5) * 0.5,
      turn: Math.atan2(-x, 1.5 - z) + (rng() - 0.5) * 0.3,
      beat: rng() * 6,
      size: 0.78 + rng() * 0.3,
    });
  for (let z = -4; z <= 8.5; z += 1.15) {
    for (const side of [-1, 1]) {
      seatRow(side * 7.6, z);
      if (rng() < 0.65) seatRow(side * 8.8, z + 0.5);
    }
  }
  for (let x = -6; x <= 6; x += 1.2) seatRow(x, -6.2);
  for (const x of [-5.6, -4.3, -3, 3, 4.3, 5.6]) seatRow(x, 9.9);
  const clothes = new InstancedMesh(
    merge([
      tube(0.17, 0.33, 0.85, "#ffffff", 9).translate(0, 0.62, 0),
      tube(0.06, 0.07, 0.5, "#ffffff", 6).rotateZ(2.6).translate(0.3, 1.05, 0.05),
      tube(0.06, 0.07, 0.5, "#ffffff", 6).rotateZ(-2.6).translate(-0.3, 1.05, 0.05),
    ]),
    painted(),
    people.length,
  );
  const heads = new InstancedMesh(
    merge([
      round(0.23, "#f2c39b", 12).translate(0, 1.24, 0),
      tube(0.1, 0.13, 0.3, "#2c2430", 6).translate(0, 0.16, 0),
      ball(0.03, "#2a1d18").translate(0.08, 1.26, 0.215),
      ball(0.03, "#2a1d18").translate(-0.08, 1.26, 0.215),
    ]),
    painted(),
    people.length,
  );
  const hats = new InstancedMesh(
    merge([cone(0.42, 0.3, "#f0dfae", 14).translate(0, 1.5, 0)]),
    painted(),
    people.length,
  );
  people.forEach((_, index) => {
    const tint = ["#d8433b", "#2f7d6b", "#e3a02c", "#6a4fa0", "#d86f9a", "#3b6fb5", "#8b5a2b"];
    clothes.setColorAt(index, new Color(tint[Math.floor(rng() * tint.length)]));
  });
  for (const crowd of [clothes, heads, hats]) {
    crowd.castShadow = isDetailed;
    crowd.frustumCulled = false;
    scene.add(crowd);
  }

  const matrix = new Matrix4();
  const [spot, spin, size] = [new Vector3(), new Quaternion(), new Vector3()];
  const up = new Vector3(0, 1, 0);
  const forward = new Vector3(0, 0, 1);
  const lampColor = new Color();
  return {
    scene,
    animate: (seconds, cheer) => {
      people.forEach(({ x, z, turn, beat, size: scale }, index) => {
        const jump = Math.abs(Math.sin(seconds * (2 + cheer * 6) + beat)) * (0.04 + cheer * 0.38);
        const isBareheaded = index % 5 < 2;
        matrix.compose(
          spot.set(x, jump, z),
          spin.setFromAxisAngle(up, turn),
          size.setScalar(scale),
        );
        clothes.setMatrixAt(index, matrix);
        heads.setMatrixAt(index, matrix);
        if (isBareheaded) matrix.scale(size.setScalar(0.001));
        hats.setMatrixAt(index, matrix);
      });
      lamps.forEach((lamp, index) => {
        const sway = Math.sin(seconds * 1.3 + index * 1.7);
        matrix.compose(
          spot.copy(lamp).setX(lamp.x + sway * 0.05),
          spin.setFromAxisAngle(forward, sway * 0.12),
          size.setScalar(1),
        );
        lanterns.setMatrixAt(index, matrix);
        const flicker = 0.93 + Math.sin(seconds * 5 + index * 3) * 0.05;
        lanterns.setColorAt(
          index,
          lampColor.set(index % 2 ? "#ff5a34" : "#ffab3d").multiplyScalar(flicker),
        );
      });
      for (const mesh of [clothes, heads, hats, lanterns]) mesh.instanceMatrix.needsUpdate = true;
      if (lanterns.instanceColor) lanterns.instanceColor.needsUpdate = true;
    },
    dropShadows: () => void (sun.castShadow = false),
    dispose: () => sun.dispose(),
  };
}
