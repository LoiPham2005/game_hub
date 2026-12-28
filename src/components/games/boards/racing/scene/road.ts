import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Matrix4,
  MeshLambertMaterial,
  Vector3,
  PlaneGeometry,
  type Material,
  type Texture,
} from "three";
import {
  HALF_ROAD,
  SHOULDER,
  directionAt,
  heightAt,
  pointAt,
  type Track,
} from "@/games/racing/tracks";
import { box, merge } from "../../three/shapes";
import { checker, chevrons, roadTexture, sign, stripes } from "./textures";
import type { Theme } from "./themes";

const EDGE = HALF_ROAD + SHOULDER;
const KERB = 0.95;
/** Đường cao hơn mốc này là đang trên cầu: đất bên dưới không dâng theo. */
export const DECK_HEIGHT = { bay: 5.6, highland: Infinity, city: 0.9 } as const;

type Edge = { lateral: number; lift: number };

/** Dải băng chạy dọc cả vòng đua, giữa hai mép cho trước. `repeat` là số mét cho một lần lặp hình. */
function ribbon(track: Track, left: Edge, right: Edge, repeat: number): BufferGeometry {
  const { count, step, length } = track;
  const loops = Math.max(1, Math.round(length / repeat));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= count; i++) {
    const at = i % count;
    for (const [u, { lateral, lift }] of [
      [0, left],
      [1, right],
    ] as const) {
      positions.push(
        track.x[at]! - track.tz[at]! * lateral,
        track.y[at]! + lift,
        track.z[at]! + track.tx[at]! * lateral,
      );
      uvs.push(u, ((i * step) / length) * loops);
    }
    if (i < count) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export type Road = { group: Group; animate: (seconds: number) => void };

export function createRoad(track: Track, theme: Theme): Road {
  const group = new Group();
  const add = (geometry: BufferGeometry, material: Material) => {
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const lit = (map: Texture) => new MeshLambertMaterial({ map, side: DoubleSide });

  add(
    ribbon(track, { lateral: -HALF_ROAD, lift: 0 }, { lateral: HALF_ROAD, lift: 0 }, 14),
    lit(roadTexture(theme)),
  );
  const kerb = theme.isNight
    ? new MeshBasicMaterial({ map: stripes(theme.kerb), side: DoubleSide })
    : lit(stripes(theme.kerb));
  const shoulder = new MeshLambertMaterial({ color: theme.shoulder, side: DoubleSide });
  const barrier = lit(stripes(theme.barrier));
  const skirt = new MeshLambertMaterial({
    color: theme.isNight ? "#2a2c4a" : "#a99f92",
    side: DoubleSide,
  });
  for (const side of [-1, 1]) {
    const pair = (inner: Edge, outer: Edge): [Edge, Edge] =>
      side < 0 ? [outer, inner] : [inner, outer];
    const at = (lateral: number, lift: number): Edge => ({ lateral: lateral * side, lift });
    add(ribbon(track, ...pair(at(HALF_ROAD, 0.01), at(HALF_ROAD + KERB, 0.1)), 4), kerb);
    add(ribbon(track, ...pair(at(HALF_ROAD + KERB, 0.1), at(EDGE, 0.02)), 8), shoulder);
    add(ribbon(track, at(EDGE, 0.35), at(EDGE, 1.05), 6), barrier);
    add(ribbon(track, at(EDGE + 0.3, 0.35), at(EDGE + 0.3, 1.05), 6), barrier);
    add(ribbon(track, at(EDGE, 1.05), at(EDGE + 0.3, 1.05), 6), barrier);
    add(ribbon(track, at(EDGE + 0.02, -1.5), at(EDGE + 0.02, 0.36), 8), skirt);
  }
  group.add(startLine(track), arch(track, theme), bridge(track, theme));

  const arrows = chevrons();
  const padMaterial = new MeshBasicMaterial({ map: arrows });
  for (const pad of track.pads) {
    const mesh = new Mesh(new PlaneGeometry(4.4, 5.6), padMaterial);
    mesh.position.set(...spotOn(track, pad.s, pad.lateral, 0.05));
    mesh.rotation.set(-Math.PI / 2, pad.heading + Math.PI, 0, "YXZ");
    group.add(mesh);
  }
  return { group, animate: (seconds) => void (arrows.offset.y = -(seconds * 1.6) % 1) };
}

/** Toạ độ 3D của một chỗ trên đường. */
export function spotOn(track: Track, s: number, lateral = 0, lift = 0): [number, number, number] {
  const { x, z } = pointAt(track, s, lateral);
  return [x, heightAt(track, s) + lift, z];
}

export function headingAt(track: Track, s: number): number {
  const { tx, tz } = directionAt(track, s);
  return Math.atan2(tx, tz);
}

function startLine(track: Track): Mesh {
  const mesh = new Mesh(
    new PlaneGeometry(HALF_ROAD * 2, 2.4),
    new MeshLambertMaterial({ map: checker(20, 3) }),
  );
  mesh.rotation.set(-Math.PI / 2, headingAt(track, 0), 0, "YXZ");
  mesh.position.set(...spotOn(track, 0, 0, 0.04));
  mesh.receiveShadow = true;
  return mesh;
}

/** Cổng xuất phát bắc ngang đường. */
function arch(track: Track, theme: Theme): Group {
  const group = new Group();
  const pillar = theme.isNight ? "#35e0ff" : "#1d50b0";
  const frame = new Mesh(
    merge([
      box(1, 8.4, 1, pillar).translate(-EDGE - 0.9, 4.2, 0),
      box(1, 8.4, 1, pillar).translate(EDGE + 0.9, 4.2, 0),
      box(EDGE * 2 + 3.2, 0.5, 1.2, "#ffc93c").translate(0, 9.2, 0),
      box(EDGE * 2 + 3.2, 0.5, 1.2, "#ffc93c").translate(0, 6.3, 0),
    ]),
    new MeshLambertMaterial({ vertexColors: true }),
  );
  frame.castShadow = true;
  const banner = sign({ text: "GÓC CHƠI", color: "#ffffff", background: "#1d50b0" });
  for (const side of [0, Math.PI]) {
    const face = new Mesh(
      new PlaneGeometry(EDGE * 2 + 2, 2.5),
      new MeshBasicMaterial({ map: banner }),
    );
    face.rotation.y = side;
    face.position.set(0, 7.75, side === 0 ? 0.45 : -0.45);
    group.add(face);
  }
  const squares = new Mesh(
    new PlaneGeometry(EDGE * 2 + 2, 0.7),
    new MeshBasicMaterial({ map: checker(40, 2), side: DoubleSide }),
  );
  squares.position.set(0, 5.75, 0);
  group.add(frame, squares);
  group.rotation.y = headingAt(track, 0);
  group.position.set(...spotOn(track, 0));
  return group;
}

/** Trụ cầu, và dây văng ở đoạn cầu qua vịnh. */
function bridge(track: Track, theme: Theme): Mesh {
  const parts: BufferGeometry[] = [];
  const deck = DECK_HEIGHT[track.id];
  const put = (geometry: BufferGeometry, s: number, lateral: number, lift: number) =>
    parts.push(geometry.rotateY(headingAt(track, s)).translate(...spotOn(track, s, lateral, lift)));
  const concrete = theme.isNight ? "#4a4c70" : "#d9d3c6";
  for (let s = 0; s < track.length; s += 18) {
    if (heightAt(track, s) < deck) continue;
    const tall = heightAt(track, s) + 8;
    put(box(15, 1, 2, concrete), s, 0, -1.6);
    for (const lateral of [-5.5, 5.5])
      put(box(1.6, tall, 1.6, concrete), s, lateral, -2 - tall / 2);
    if (track.id !== "bay" || Math.round(s / 18) % 3 !== 0) continue;
    for (const side of [-1, 1]) {
      const lateral = side * (EDGE + 1);
      put(box(0.9, 17, 0.9, "#e2513a"), s, lateral, 7.5);
      for (const reach of [-24, -16, -8, 8, 16, 24]) {
        const top = new Vector3(...spotOn(track, s, lateral, 15.4));
        const foot = new Vector3(...spotOn(track, s + reach, lateral, 1.1));
        if (!cutsRoad(track, top, foot)) parts.push(cable(top, foot));
      }
    }
  }
  const mesh = new Mesh(
    parts.length > 0 ? merge(parts) : new BufferGeometry(),
    new MeshLambertMaterial({ vertexColors: true }),
  );
  mesh.visible = parts.length > 0;
  mesh.castShadow = true;
  return mesh;
}

function cable(from: Vector3, to: Vector3): BufferGeometry {
  const turn = new Matrix4().lookAt(from, to, new Vector3(0, 1, 0));
  const middle = from.clone().add(to).divideScalar(2);
  return box(0.13, 0.13, from.distanceTo(to), "#fff4e6")
    .applyMatrix4(turn)
    .translate(middle.x, middle.y, middle.z);
}

/** Ở chỗ cầu cong, dây thẳng có thể vắt ngang mặt đường; những dây đó thì bỏ. */
function cutsRoad(track: Track, from: Vector3, to: Vector3): boolean {
  const spot = new Vector3();
  for (let part = 0.3; part < 1; part += 0.1) {
    spot.lerpVectors(from, to, part);
    for (let i = 0; i < track.count; i += 2) {
      if (Math.hypot(track.x[i]! - spot.x, track.z[i]! - spot.z) < EDGE - 0.4) return true;
    }
  }
  return false;
}
