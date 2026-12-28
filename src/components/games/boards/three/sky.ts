import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";

export type SkyTheme = {
  sky: { top: string; middle: string; horizon: string };
  sun: { color: string; direction: [number, number, number] };
  isNight: boolean;
};

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    vec4 spot = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
    gl_Position = spot.xyww;
  }`;
const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 top; uniform vec3 middle; uniform vec3 horizon;
  uniform vec3 sunColor; uniform vec3 sunDirection; uniform float night;
  varying vec3 vDirection;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float a = hash(vec3(i, 0.0)); float b = hash(vec3(i + vec2(1.0, 0.0), 0.0));
    float c = hash(vec3(i + vec2(0.0, 1.0), 0.0)); float d = hash(vec3(i + vec2(1.0), 0.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  void main() {
    vec3 dir = normalize(vDirection);
    float h = max(dir.y, 0.0);
    vec3 color = mix(horizon, middle, smoothstep(0.0, 0.24, h));
    color = mix(color, top, smoothstep(0.18, 0.8, h));
    float sun = max(dot(dir, normalize(sunDirection)), 0.0);
    color += sunColor * (pow(sun, 900.0) * 3.0 + pow(sun, 24.0) * 0.22) * (night > 0.5 ? 0.5 : 1.0);
    if (dir.y > 0.03) {
      vec2 p = dir.xz / (dir.y + 0.18) * 1.7;
      float cloud = noise(p) * 0.55 + noise(p * 2.3 + 4.0) * 0.3 + noise(p * 5.1) * 0.15;
      float cover = smoothstep(0.54, 0.74, cloud) * smoothstep(0.03, 0.22, dir.y);
      color = mix(color, night > 0.5 ? middle * 1.5 : vec3(1.0, 0.985, 0.96), cover * (night > 0.5 ? 0.35 : 0.8));
    }
    if (night > 0.5) {
      vec3 cell = floor(dir * 190.0);
      float star = step(0.9965, hash(cell)) *
        (1.0 - smoothstep(0.12, 0.42, length(fract(dir * 190.0) - 0.5)));
      color += vec3(0.8, 0.88, 1.0) * star * smoothstep(0.12, 0.4, h);
    }
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }`;

/** Vòm trời: ba dải màu, mặt trời hoặc trăng, mây, và sao nếu là đêm. */
export function createSky(theme: SkyTheme): Mesh {
  const color = (value: string) => ({ value: new Color(value) });
  const mesh = new Mesh(
    new SphereGeometry(10, 32, 20),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: {
        top: color(theme.sky.top),
        middle: color(theme.sky.middle),
        horizon: color(theme.sky.horizon),
        sunColor: color(theme.sun.color),
        sunDirection: { value: new Vector3(...theme.sun.direction) },
        night: { value: theme.isNight ? 1 : 0 },
      },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
