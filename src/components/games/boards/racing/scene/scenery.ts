import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  Vector3,
  BufferGeometry,
  Float32BufferAttribute,
  BoxGeometry,
  type Material,
} from "three";
import { seededRng } from "@/games/rng";
import { HALF_ROAD, SHOULDER, heightAt, type Track } from "@/games/racing/tracks";
import type { Rng } from "@/games/types";
import { DECK_HEIGHT, headingAt, spotOn } from "./road";
import { ball, box, cone, faceted, merge, paint, tube } from "../../three/shapes";
import { WATER_LEVEL, groundAt, nearestRoad } from "./terrain";
import { softDot } from "../../three/kit";
import { sign, windows, type SignStyle } from "./textures";

const EDGE = HALF_ROAD + SHOULDER;
type Placement = {
  x: number;
  y: number;
  z: number;
  turn?: number;
  scale?: number;
  stretch?: number;
  tint?: string;
};
export type Scenery = { group: Group; animate: (seconds: number) => void };

const painted = () => new MeshLambertMaterial({ vertexColors: true });

/** Vẽ cùng một hình ở rất nhiều chỗ chỉ trong một lần gọi. */
function scatter(
  geometry: BufferGeometry,
  placements: Placement[],
  material: Material = painted(),
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(1, placements.length));
  mesh.count = placements.length;
  const matrix = new Matrix4();
  const up = new Vector3(0, 1, 0);
  placements.forEach(({ x, y, z, turn = 0, scale = 1, stretch = 1, tint }, index) => {
    matrix.compose(
      new Vector3(x, y, z),
      new Quaternion().setFromAxisAngle(up, turn),
      new Vector3(scale, scale * stretch, scale),
    );
    mesh.setMatrixAt(index, matrix);
    if (tint) mesh.setColorAt(index, new Color(tint));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Rải ngẫu nhiên trong bán kính `radius`, tránh mặt đường ít nhất `clear` mét. */
function sprinkle(
  track: Track,
  rng: Rng,
  count: number,
  radius: number,
  clear: number,
  accept: (y: number, distance: number) => boolean = () => true,
): Placement[] {
  const spots: Placement[] = [];
  for (let tries = 0; spots.length < count && tries < count * 12; tries++) {
    const angle = rng() * Math.PI * 2;
    const far = Math.sqrt(rng()) * radius;
    const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
    const { distance } = nearestRoad(track, x, z);
    if (distance < clear) continue;
    const y = groundAt(track, x, z);
    if (!accept(y, distance)) continue;
    spots.push({ x, y, z, turn: rng() * Math.PI * 2, scale: 0.8 + rng() * 0.5 });
  }
  return spots;
}

/** Dọc hai bên đường, cách nhau `gap` mét; `side` 0 là cả hai bên. */
function alongRoad(track: Track, gap: number, lateral: number, side: -1 | 0 | 1 = 0): Placement[] {
  const spots: Placement[] = [];
  let index = 0;
  for (let s = 0; s < track.length; s += gap, index++) {
    const sign = side || (index % 2 ? 1 : -1);
    const [x, , z] = spotOn(track, s, sign * lateral);
    const { distance } = nearestRoad(track, x, z);
    if (distance < lateral - 1) continue;
    spots.push({
      x,
      y: groundAt(track, x, z),
      z,
      turn: headingAt(track, s) + (sign > 0 ? Math.PI : 0),
    });
  }
  return spots;
}

const isOverDeck = (track: Track, s: number) => heightAt(track, s) >= DECK_HEIGHT[track.id] - 0.6;

export function createScenery(track: Track): Scenery {
  return { bay, highland, city }[track.id](track);
}

// --- Vịnh Hạ Long -----------------------------------------------------------------------

/** Núi đá vôi: thân phình giữa, chân bị sóng khoét, vách có rãnh dọc và vân đá ngang. */
function karst(rng: Rng): BufferGeometry {
  const rock = paint(new CylinderGeometry(1, 1, 26, 13, 9), "#ffffff");
  const position = rock.getAttribute("position");
  const color = rock.getAttribute("color");
  const [light, dark, stain] = [new Color("#c3c8bd"), new Color("#7f8b88"), new Color("#a89f86")];
  const [one, two] = [rng() * 6, rng() * 6];
  const mixed = new Color();
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const height = y / 26 + 0.5;
    const angle = Math.atan2(z, x);
    const core = Math.hypot(x, z);
    const girth = 7.6 - height * 3.2 + Math.sin(height * 3.1) * 1.3 - (height < 0.12 ? 1.5 : 0);
    const groove = Math.sin(angle * 5 + one) * 0.6 + Math.sin(angle * 3 + height * 4 + two) * 0.95;
    const ledge = Math.sin(height * 21 + two + Math.sin(angle * 2)) * 0.42;
    const radius = core * (girth + groove + ledge);
    const lean = Math.sin(height * 2.4 + one) * 1.1;
    position.setXYZ(i, Math.cos(angle) * radius + lean, y, Math.sin(angle) * radius);
    mixed.lerpColors(dark, light, 0.5 + groove * 0.3 + ledge * 0.5);
    mixed.lerp(stain, Math.max(0, Math.sin(height * 9 + angle * 2)) * 0.4);
    color.setXYZ(i, mixed.r, mixed.g, mixed.b);
  }
  const parts = [rock.translate(0, 11, 0)];
  const greens = ["#3f8f4a", "#57a84f", "#2f7a45"];
  for (let i = 0; i < 9; i++) {
    const angle = rng() * Math.PI * 2;
    const height = 6 + rng() * 20;
    const out = (1 - height / 46) * 7;
    parts.push(
      ball(1.8 + rng() * 2.4, greens[i % 3]!)
        .scale(1.2, 0.75, 1.2)
        .translate(Math.cos(angle) * out, height, Math.sin(angle) * out),
    );
  }
  parts.push(ball(5.2, greens[0]!).scale(1, 0.62, 1).translate(0, 24.4, 0));
  return faceted(merge(parts));
}

function palm(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    parts.push(
      tube(0.17, 0.23, 1.3, i % 2 ? "#c79a68" : "#b58753", 6).translate(
        i * i * 0.05,
        0.6 + i * 1.2,
        0,
      ),
    );
  }
  for (let i = 0; i < 8; i++) {
    const leaf = box(3.1, 0.06, 0.75, i % 2 ? "#4fb352" : "#6cc858");
    const position = leaf.getAttribute("position");
    for (let v = 0; v < position.count; v++) {
      const x = position.getX(v) + 1.55;
      position.setXYZ(
        v,
        x,
        position.getY(v) + 0.5 * x - 0.27 * x * x,
        position.getZ(v) * (1.15 - x * 0.3),
      );
    }
    parts.push(leaf.rotateY((i / 8) * Math.PI * 2).translate(1.25, 7.1, 0));
  }
  parts.push(
    ball(0.3, "#7a4f28").translate(1.5, 6.7, 0.2),
    ball(0.3, "#7a4f28").translate(1, 6.7, -0.2),
  );
  return faceted(merge(parts));
}

function junkBoat(): BufferGeometry {
  const parts = [
    box(3.4, 1.4, 9, "#7b4a27").translate(0, 0.4, 0),
    box(2.6, 1.3, 2.2, "#7b4a27").translate(0, 0.9, 5),
    box(3, 1.6, 3.6, "#c98a4b").translate(0, 1.8, -1.8),
    box(3.4, 0.25, 4, "#5f3519").translate(0, 2.7, -1.8),
    tube(0.12, 0.12, 9, "#5f3519", 5).translate(0, 5, 1.8),
    tube(0.12, 0.12, 6.4, "#5f3519", 5).translate(0, 4, -4),
  ];
  for (const [z, size] of [
    [1.8, 1],
    [-4, 0.66],
  ] as const) {
    for (let row = 0; row < 5; row++) {
      const width = (3.6 + Math.sin(row * 0.9) * 1.4) * size;
      parts.push(
        box(0.1, 1.25 * size, width, row % 2 ? "#d2502f" : "#e2633b").translate(
          0.1,
          3 + row * 1.3 * size,
          z + width * 0.18,
        ),
      );
    }
  }
  return faceted(merge(parts));
}

function bay(track: Track): Scenery {
  const rng = seededRng(21);
  const group = new Group();
  const islands: Placement[] = [];
  for (let tries = 0; islands.length < 46 && tries < 900; tries++) {
    const angle = rng() * Math.PI * 2;
    const far = 30 + rng() * 420;
    const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
    if (nearestRoad(track, x, z).distance < 40) continue;
    if (islands.some((other) => Math.hypot(other.x - x, other.z - z) < 24)) continue;
    const scale = 0.7 + rng() * 0.8 + far / 420;
    islands.push({
      x,
      y: WATER_LEVEL - 2,
      z,
      turn: rng() * 6.3,
      scale,
      stretch: 0.7 + rng() * 0.6,
    });
  }
  const shapes = [karst(rng), karst(rng), karst(rng)];
  shapes.forEach((shape, kind) =>
    group.add(
      scatter(
        shape,
        islands.filter((_, index) => index % shapes.length === kind),
      ),
    ),
  );

  const isBeach = (y: number) => y > WATER_LEVEL + 0.9;
  const palms = [
    ...alongRoad(track, 13, EDGE + 3.4),
    ...sprinkle(track, rng, 130, 190, EDGE + 5, isBeach),
  ]
    .filter(({ y }) => isBeach(y))
    .map((spot) => ({ ...spot, scale: 0.85 + rng() * 0.5, turn: rng() * 6.3 }));
  group.add(scatter(palm(), palms));

  const umbrella = faceted(
    merge([
      tube(0.06, 0.06, 2.4, "#ffffff", 5).translate(0, 1.2, 0),
      cone(1.7, 0.8, "#ffffff", 10).translate(0, 2.6, 0),
      box(0.8, 0.25, 2, "#ffffff").translate(1.4, 0.3, 0),
    ]),
  );
  const tints = ["#ff5a4e", "#ffc93c", "#2fa7e0", "#ff8fb8", "#4cc38a"];
  group.add(
    scatter(
      umbrella,
      sprinkle(track, rng, 60, 170, EDGE + 4, isBeach).map((spot, i) => ({
        ...spot,
        scale: 1,
        tint: tints[i % tints.length]!,
      })),
    ),
  );

  const boats = new Group();
  const boat = junkBoat();
  const material = painted();
  const berths: { mesh: Mesh; angle: number; phase: number }[] = [];
  for (let tries = 0; berths.length < 9 && tries < 300; tries++) {
    const [x, z] = [(rng() - 0.5) * 420, (rng() - 0.5) * 420];
    if (nearestRoad(track, x, z).distance < 38) continue;
    if (islands.some((other) => Math.hypot(other.x - x, other.z - z) < 20)) continue;
    const mesh = new Mesh(boat, material);
    mesh.position.set(x, WATER_LEVEL, z);
    mesh.scale.setScalar(1.25);
    berths.push({ mesh, angle: rng() * 6.3, phase: rng() * 6.3 });
    boats.add(mesh);
  }
  group.add(boats);
  return {
    group,
    animate: (seconds) => {
      for (const { mesh, angle, phase } of berths) {
        mesh.position.y = WATER_LEVEL + Math.sin(seconds * 0.9 + phase) * 0.22;
        mesh.rotation.set(
          Math.sin(seconds * 0.7 + phase) * 0.03,
          angle,
          Math.sin(seconds + phase) * 0.05,
        );
      }
    },
  };
}

// --- Đà Lạt --------------------------------------------------------------------------------

function pine(): BufferGeometry {
  return faceted(
    merge([
      tube(0.25, 0.36, 2.2, "#6b4a30", 6).translate(0, 1.1, 0),
      cone(2.3, 3.4, "#2f6b45", 8).translate(0, 3.3, 0),
      cone(1.8, 3, "#387a4c", 8).rotateY(0.4).translate(0, 5.2, 0),
      cone(1.2, 2.6, "#458d55", 8).translate(0, 7, 0),
    ]),
  );
}

function cherry(): BufferGeometry {
  const parts = [
    tube(0.18, 0.3, 2.6, "#5e4038", 6).translate(0, 1.3, 0),
    tube(0.1, 0.16, 1.6, "#5e4038", 5).rotateZ(0.7).translate(-0.6, 2.8, 0),
    tube(0.1, 0.16, 1.6, "#5e4038", 5).rotateZ(-0.7).translate(0.6, 2.9, 0.2),
  ];
  for (const [x, y, z, size, color] of [
    [0, 4.3, 0, 1.6, "#ff9ec4"],
    [-1.4, 3.7, 0.3, 1.1, "#ffb6d3"],
    [1.3, 3.9, -0.4, 1.2, "#ff8bb8"],
    [0.3, 3.6, 1.3, 1, "#ffc4dc"],
    [-0.2, 3.7, -1.3, 1, "#ff9ec4"],
  ] as const) {
    parts.push(ball(size, color).scale(1, 0.8, 1).translate(x, y, z));
  }
  return faceted(merge(parts));
}

function villa(): BufferGeometry {
  const roof = cone(5.4, 3.6, "#c2492f", 4)
    .rotateY(Math.PI / 4)
    .scale(1.05, 1, 0.8)
    .translate(0, 5.8, 0);
  const parts = [
    box(7, 4, 5.4, "#fff3dd").translate(0, 2, 0),
    roof,
    box(0.9, 2.6, 0.9, "#a4553d").translate(2, 6.4, 0.6),
    box(1.3, 2.4, 0.2, "#7a4a2b").translate(0, 1.2, 2.72),
  ];
  for (const x of [-2.3, 2.3]) {
    parts.push(
      box(1.3, 1.4, 0.2, "#ffd77a").translate(x, 2.4, 2.72),
      box(1.6, 0.3, 0.3, "#8a5a35").translate(x, 1.55, 2.76),
    );
  }
  return faceted(merge(parts));
}

function balloon(one: string, two: string): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const skin = ball(5, one, 3).scale(1, 1.15, 1);
  const position = skin.getAttribute("position");
  const color = skin.getAttribute("color");
  const [a, b] = [new Color(one), new Color(two)];
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const stripe = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 10) % 2 ? a : b;
    for (let v = 0; v < 3; v++) color.setXYZ(i + v, stripe.r, stripe.g, stripe.b);
  }
  parts.push(
    skin.translate(0, 9, 0),
    cone(2.6, 3, two, 10).rotateX(Math.PI).translate(0, 3.6, 0),
    box(1.5, 1.2, 1.5, "#8a5a35").translate(0, 0.4, 0),
  );
  return merge(parts);
}

function highland(track: Track): Scenery {
  const rng = seededRng(5);
  const group = new Group();
  const forest = sprinkle(track, rng, 760, 350, EDGE + 7).map((spot) => ({
    ...spot,
    scale: 0.9 + rng() * 1,
  }));
  group.add(scatter(pine(), forest));
  group.add(
    scatter(
      cherry(),
      alongRoad(track, 11, EDGE + 3.2).map((spot) => ({
        ...spot,
        scale: 0.95 + rng() * 0.35,
        turn: rng() * 6.3,
      })),
    ),
  );

  // Luống hoa cẩm tú cầu và oải hương dọc sườn đồi.
  const bush = faceted(merge([ball(0.62, "#ffffff").scale(1, 0.72, 1)]));
  const tints = ["#8d7bea", "#b18cf0", "#ff9ac2", "#ffd35c", "#7fb1ff", "#ffffff"];
  const flowers: Placement[] = [];
  for (let s = 0; s < track.length; s += 1.7) {
    const patch = Math.floor(s / 26);
    const side = patch % 2 ? 1 : -1;
    for (let row = 0; row < 3; row++) {
      const [x, , z] = spotOn(track, s, side * (EDGE + 1.2 + row * 0.95));
      if (nearestRoad(track, x, z).distance < EDGE + 0.8) continue;
      const tint = tints[(patch * 2 + row) % tints.length]!;
      flowers.push({ x, y: groundAt(track, x, z) + 0.15, z, scale: 0.75 + rng() * 0.4, tint });
    }
  }
  const beds = scatter(bush, flowers);
  beds.castShadow = false;
  group.add(beds);

  const homes: Placement[] = [];
  for (const spot of sprinkle(track, rng, 60, 210, EDGE + 13, (_, distance) => distance < 60)) {
    if (homes.length >= 14) break;
    if (homes.some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < 38)) continue;
    homes.push({ ...spot, y: spot.y - 0.4, scale: 1 + rng() * 0.4 });
  }
  group.add(scatter(villa(), homes));

  const balloons = (
    [
      ["#ff5a4e", "#ffd35c"],
      ["#4aa3ff", "#ffffff"],
      ["#8d6bff", "#ff9ac2"],
      ["#2fb98a", "#fff3b0"],
      ["#ff8a3c", "#fff3dd"],
    ] as const
  ).map(([one, two], index) => {
    const mesh = new Mesh(balloon(one, two), painted());
    const angle = index * 1.25 + 0.4;
    const far = 40 + index * 34;
    mesh.position.set(Math.cos(angle) * far, 46 + index * 7, Math.sin(angle) * far);
    mesh.scale.setScalar(1.3);
    group.add(mesh);
    return { mesh, y: mesh.position.y };
  });
  return {
    group,
    animate: (seconds) =>
      balloons.forEach(({ mesh, y }, index) => {
        mesh.position.y = y + Math.sin(seconds * 0.35 + index) * 2.2;
        mesh.rotation.y = seconds * 0.05 + index;
      }),
  };
}

// --- Sài Gòn đêm ------------------------------------------------------------------------------

const SIGNS: SignStyle[] = [
  { text: "PHỞ", color: "#ffe066", background: "#7a1220" },
  { text: "CÀ PHÊ", color: "#7ff0ff", background: "#10264f" },
  { text: "BÁNH MÌ", color: "#ffb35c", background: "#43210e" },
  { text: "KARAOKE", color: "#ff7ad1", background: "#2d0f4a" },
  { text: "TRÀ SỮA", color: "#b6ff8a", background: "#123a2b" },
  { text: "BÚN BÒ", color: "#ff8a6a", background: "#3d0f16" },
];

/** Hộp có uv đúng tỉ lệ: cửa sổ nhà cao nhà thấp đều to bằng nhau. */
function tower(width: number, height: number, depth: number): BufferGeometry {
  const geometry = new BoxGeometry(width, height, depth).translate(0, height / 2, 0);
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    // Mái và đáy lấy một điểm tối trong hình.
    if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.01);
    else uv.setXY(i, (uv.getX(i) * (face < 2 ? depth : width)) / 16, (uv.getY(i) * height) / 32);
  }
  return geometry;
}

function city(track: Track): Scenery {
  const rng = seededRng(88);
  const group = new Group();
  const facades = [1, 2, 3].map((seed) => new MeshBasicMaterial({ map: windows(seed) }));
  const taken: { x: number; z: number; size: number }[] = [];
  const isFree = (x: number, z: number, size: number) =>
    nearestRoad(track, x, z).distance > EDGE + size * 0.75 + 1.5 &&
    !taken.some((other) => Math.hypot(other.x - x, other.z - z) < (other.size + size) * 0.62);

  const landmark = new Group();
  // Toà nhà nhiều ống bó lại, càng lên càng thu nhỏ, đỉnh có cột sáng.
  for (const [x, z, height] of [
    [0, 0, 118],
    [-7, 0, 96],
    [7, 0, 88],
    [0, -7, 80],
    [0, 7, 72],
    [-7, -7, 58],
    [7, 7, 52],
    [7, -7, 44],
    [-7, 7, 40],
  ] as const) {
    const part = new Mesh(tower(7, height, 7), facades[0]);
    part.position.set(x, 0, z);
    landmark.add(part);
  }
  const crown = new Mesh(
    merge([
      tube(0.2, 1.4, 22, "#bfe4ff", 8).translate(0, 129, 0),
      box(7.4, 1, 7.4, "#7fd8ff").translate(0, 118, 0),
    ]),
    new MeshBasicMaterial({ vertexColors: true }),
  );
  landmark.add(crown);
  landmark.position.set(12, 0, -34);
  taken.push({ x: 12, z: -34, size: 26 });
  group.add(landmark);

  // Tháp thon có sân đáp trực thăng nhô ra.
  const lotus = new Group();
  for (let i = 0; i < 7; i++) {
    const part = new Mesh(tower(19 - i * 1.7, 13, 15 - i * 1.4), facades[1]);
    part.position.y = i * 13;
    part.rotation.y = i * 0.06;
    lotus.add(part);
  }
  const pad = new Mesh(
    merge([
      tube(7, 5.6, 1, "#8fe3ff", 20).translate(0, 66, 9),
      tube(0.3, 0.8, 16, "#ffffff", 6).translate(0, 98, 0),
    ]),
    new MeshBasicMaterial({ vertexColors: true }),
  );
  lotus.add(pad);
  lotus.position.set(-14, 0, 78);
  taken.push({ x: -14, z: 78, size: 24 });
  group.add(lotus);

  const blocks: Placement[][] = [[], [], []];
  for (let tries = 0; tries < 2400; tries++) {
    const angle = rng() * Math.PI * 2;
    const far = 12 + Math.sqrt(rng()) * 330;
    const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
    const size = 11 + rng() * 11;
    if (!isFree(x, z, size)) continue;
    taken.push({ x, z, size });
    const { distance } = nearestRoad(track, x, z);
    const tall = 0.35 + rng() * 0.75 + Math.min(1.3, distance / 110);
    blocks[tries % 3]!.push({
      x,
      y: -0.2,
      z,
      turn: Math.round(rng() * 4) * (Math.PI / 2),
      scale: size / 14,
      stretch: tall,
      tint: ["#ffffff", "#c9d4ff", "#ffd9ea", "#d3fff4"][tries % 4]!,
    });
  }
  blocks.forEach((placements, index) => {
    const mesh = scatter(tower(14, 34, 14), placements, facades[index]);
    mesh.castShadow = mesh.receiveShadow = false;
    group.add(mesh);
  });

  // Dãy nhà phố sát đường, có biển hiệu.
  const boards = SIGNS.map((style, index) => ({
    material: new MeshBasicMaterial({ map: sign(style, index % 2 === 1), side: DoubleSide }),
    isVertical: index % 2 === 1,
    placements: [] as Placement[],
  }));
  const stalls: Placement[] = [];
  let kind = 0;
  for (let s = 4; s < track.length; s += 9.5) {
    if (isOverDeck(track, s)) continue;
    for (const side of [-1, 1]) {
      const lateral = side * (EDGE + 6.5);
      const [x, , z] = spotOn(track, s, lateral);
      if (nearestRoad(track, x, z).distance < EDGE + 5.5) continue;
      if (taken.some((other) => Math.hypot(other.x - x, other.z - z) < other.size * 0.62 + 4))
        continue;
      const turn = headingAt(track, s) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      const stretch = 0.8 + rng() * 0.7;
      stalls.push({
        x,
        y: -0.1,
        z,
        turn,
        stretch,
        tint: ["#ff9e80", "#ffd27a", "#8fd3c8", "#c5a3ff", "#9fc1ff"][kind % 5]!,
      });
      const board = boards[kind++ % boards.length]!;
      const out = board.isVertical ? 4.7 : 4;
      const [bx, , bz] = spotOn(track, s + (board.isVertical ? 3 : 0), side * (EDGE + 6.5 - out));
      board.placements.push({
        x: bx,
        y: board.isVertical ? 5.6 : 4.3,
        z: bz,
        turn: board.isVertical ? headingAt(track, s) + Math.PI : turn + Math.PI,
      });
    }
  }
  const house = merge([
    box(8.6, 9, 7.4, "#ffffff").translate(0, 4.5, 0),
    box(9, 0.4, 8, "#5a5f8a").translate(0, 9.1, 0),
    box(7.6, 2.6, 0.2, "#ffe7a8").translate(0, 1.7, -3.75),
    box(2, 1.7, 0.2, "#ffd98a").translate(-2.3, 6.4, -3.75),
    box(2, 1.7, 0.2, "#33406e").translate(2.3, 6.4, -3.75),
    box(8.8, 0.25, 1.9, "#d8415a").translate(0, 3.2, -4.4),
  ]);
  group.add(scatter(house, stalls));
  for (const { material, isVertical, placements } of boards) {
    const shape = isVertical ? new PlaneGeometry(1.5, 6) : new PlaneGeometry(7.4, 1.85);
    const mesh = scatter(shape, placements, material);
    mesh.castShadow = mesh.receiveShadow = false;
    group.add(mesh);
  }

  group.add(...streetLights(track));
  return { group, animate: () => undefined };
}

/** Đèn đường, vầng sáng quanh bóng đèn và vệt sáng trên mặt nhựa. */
function streetLights(track: Track): (Mesh | InstancedMesh | Points)[] {
  const poles: Placement[] = [];
  const bulbs: number[] = [];
  const pools: Placement[] = [];
  let index = 0;
  for (let s = 8; s < track.length; s += 24, index++) {
    const side = index % 2 ? 1 : -1;
    const [x, y, z] = spotOn(track, s, side * (EDGE + 0.9));
    poles.push({ x, y, z, turn: headingAt(track, s) + (side > 0 ? 0 : Math.PI) });
    bulbs.push(...spotOn(track, s, side * (EDGE - 2.3), 7.5));
    const [px, py, pz] = spotOn(track, s, side * 4);
    pools.push({ x: px, y: py + 0.07, z: pz });
  }
  // Cần đèn vươn về phía mặt đường: bên phải là +x của khung đã xoay theo hướng đường.
  const pole = merge([
    tube(0.12, 0.2, 7.8, "#5c6196", 6).translate(0, 3.9, 0),
    box(3.4, 0.16, 0.16, "#5c6196").translate(1.6, 7.7, 0),
    box(1.1, 0.16, 0.5, "#fff0c0").translate(3.1, 7.6, 0),
  ]);
  const glow = new BufferGeometry();
  glow.setAttribute("position", new Float32BufferAttribute(bulbs, 3));
  const dot = softDot();
  const halo = new Points(
    glow,
    new PointsMaterial({
      map: dot,
      color: "#ffd591",
      size: 5.5,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  const pool = scatter(
    paint(new PlaneGeometry(15, 15).rotateX(-Math.PI / 2), "#ffffff"),
    pools,
    new MeshBasicMaterial({
      map: dot,
      color: "#8a6a3a",
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  pool.castShadow = pool.receiveShadow = false;
  const stand = scatter(pole, poles);
  stand.castShadow = false;
  return [stand, halo, pool];
}
