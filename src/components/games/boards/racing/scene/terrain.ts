import {
  BufferAttribute,
  Color,
  Group,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
} from "three";
import { WALL, type Track } from "@/games/racing/tracks";
import { DECK_HEIGHT } from "./road";
import { createSky } from "../../three/sky";
import type { Theme } from "./themes";

const SIZE = 760;
const CELLS = 150;
export const WATER_LEVEL = -0.6;

const smooth = (low: number, high: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const waves = (x: number, z: number) =>
  Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.018 - 0.4) + 0.5 * Math.sin(x * 0.047 + z * 0.039);

/** Khoảng cách tới mặt đường gần nhất, và độ cao mặt đường ở đó. */
export function nearestRoad(track: Track, x: number, z: number): { distance: number; y: number } {
  let best = Infinity;
  let y = 0;
  for (let i = 0; i < track.count; i++) {
    const distance = (track.x[i]! - x) ** 2 + (track.z[i]! - z) ** 2;
    if (distance < best) [best, y] = [distance, track.y[i]!];
  }
  return { distance: Math.sqrt(best), y };
}

/** Đất tự nhiên khi chưa có đường. */
function wild(track: Track, x: number, z: number): number {
  const far = Math.hypot(x, z);
  if (track.id === "city") return -0.1;
  if (track.id === "bay") return -5 + waves(x, z) * 2;
  return 6 + waves(x, z) * 5 + smooth(150, 360, far) * (34 + waves(x * 1.7, z * 1.7) * 26);
}

export function groundAt(track: Track, x: number, z: number): number {
  const { distance, y } = nearestRoad(track, x, z);
  const natural = wild(track, x, z);
  // Đoạn cầu: đất giữ nguyên bên dưới, không dâng lên ôm lấy đường.
  const deck = DECK_HEIGHT[track.id];
  const lifted = Number.isFinite(deck) ? 1 - smooth(deck - 0.8, deck, y) : 1;
  const reach = track.id === "bay" ? 30 : 42;
  const near = (1 - smooth(WALL + 4, WALL + reach, distance)) * lifted;
  const height = natural + (y - 0.35 - natural) * near;
  return lifted < 1 ? Math.min(height, y - 2.4 * (1 - lifted) - 0.35) : height;
}

export function createGround(track: Track, theme: Theme): Mesh {
  const geometry: BufferGeometry = new PlaneGeometry(SIZE, SIZE, CELLS, CELLS).rotateX(
    -Math.PI / 2,
  );
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const [low, middle, high] = [theme.ground.low, theme.ground.middle, theme.ground.high].map(
    (color) => new Color(color),
  ) as [Color, Color, Color];
  const mixed = new Color();
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const y = groundAt(track, x, z);
    position.setY(i, y);
    const patch = waves(x * 3.1, z * 2.7) * 0.5 + 0.5;
    if (track.id === "bay") mixed.lerpColors(low, middle, smooth(0.9, 1.9, y + patch * 0.5));
    else mixed.lerpColors(low, middle, patch);
    mixed.lerp(high, smooth(8, 26, y) * 0.8 + patch * 0.15);
    colors.set([mixed.r, mixed.g, mixed.b], i * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
}

const WATER_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const WATER_FRAGMENT = /* glsl */ `
  uniform float time; uniform vec3 deep; uniform vec3 shallow; uniform vec3 sky;
  uniform vec3 fogTint; uniform vec2 fogRange; uniform vec3 sunDirection;
  varying vec3 vWorld;
  vec2 slope(vec2 p) {
    vec2 n = vec2(0.0);
    n += cos(dot(p, vec2(0.21, 0.13)) + time * 1.1) * vec2(0.21, 0.13);
    n += cos(dot(p, vec2(-0.17, 0.31)) + time * 1.4) * vec2(-0.17, 0.31);
    n += cos(dot(p, vec2(0.62, -0.47)) + time * 2.1) * vec2(0.62, -0.47) * 0.45;
    n += cos(dot(p, vec2(0.9, 1.1)) + time * 2.7) * vec2(0.9, 1.1) * 0.22;
    return n;
  }
  void main() {
    vec3 view = cameraPosition - vWorld;
    float range = length(view);
    view /= range;
    vec2 tilt = slope(vWorld.xz) * 0.32 / (1.0 + range * 0.008);
    vec3 normal = normalize(vec3(-tilt.x, 1.0, -tilt.y));
    float fresnel = pow(1.0 - max(dot(view, normal), 0.0), 3.0);
    vec3 color = mix(mix(deep, shallow, 0.45 + tilt.x * 1.2), sky, clamp(fresnel, 0.0, 1.0) * 0.75);
    vec3 halfway = normalize(view + normalize(sunDirection));
    color += vec3(1.0, 0.96, 0.85) * pow(max(dot(normal, halfway), 0.0), 220.0) * 1.3;
    float foam = smoothstep(0.52, 0.6, tilt.x + tilt.y) * (1.0 - smoothstep(40.0, 160.0, range));
    color = mix(color, vec3(1.0), foam * 0.35);
    color = mix(color, fogTint, smoothstep(fogRange.x, fogRange.y, range));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }`;

/** Mặt vịnh: sóng tính ngay trong shader, không tốn thêm hình khối. */
export function createWater(theme: Theme): { mesh: Mesh; animate: (seconds: number) => void } {
  const uniforms = {
    time: { value: 0 },
    deep: { value: new Color("#0a6fa3") },
    shallow: { value: new Color("#25b7bd") },
    sky: { value: new Color("#bfe6fb") },
    fogTint: { value: new Color(theme.fog.color) },
    fogRange: { value: [theme.fog.near, theme.fog.far] },
    sunDirection: { value: new Vector3(...theme.sun.direction) },
  };
  const mesh = new Mesh(
    new PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2),
    new ShaderMaterial({ vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, uniforms }),
  );
  mesh.position.y = WATER_LEVEL;
  return { mesh, animate: (seconds) => void (uniforms.time.value = seconds) };
}

export function createBackdrop(track: Track, theme: Theme): Group {
  return new Group().add(createSky(theme), createGround(track, theme));
}
