import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, type Texture } from "three";
import { canvasTexture } from "./kit";

export type FlagKind = "vn" | "red" | "blue" | "gold";

/** Cờ đỏ sao vàng, cờ vàng sao trắng của căn cứ, hoặc cờ cổ động của đội đỏ, đội xanh. */
export function flagTexture(kind: FlagKind): Texture {
  return canvasTexture(192, 128, (ctx) => {
    ctx.fillStyle = { vn: "#da251d", red: "#da251d", blue: "#1f6fe0", gold: "#f5a81c" }[kind];
    ctx.fillRect(0, 0, 192, 128);
    if (kind === "vn" || kind === "gold") {
      ctx.fillStyle = kind === "vn" ? "#ffff00" : "#ffffff";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = i % 2 ? 15 : 39;
        ctx.lineTo(96 + Math.cos(angle) * radius, 66 + Math.sin(angle) * radius);
      }
      ctx.fill();
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 48, 192, 32);
    }
  });
}

/** Lá cờ phất trong gió ngay trong card đồ hoạ; gốc toạ độ ở mép cán cờ. */
export function createFlag(
  kind: FlagKind,
  size: number,
  beat: number,
): { mesh: Mesh; animate: (seconds: number) => void } {
  const uniforms = {
    map: { value: flagTexture(kind) },
    time: { value: 0 },
    beat: { value: beat },
  };
  const mesh = new Mesh(
    new PlaneGeometry(size * 1.5, size, 14, 4).translate(size * 0.75, 0, 0),
    new ShaderMaterial({
      uniforms,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        uniform float time; uniform float beat; varying vec2 vUv; varying float vShade;
        void main() {
          vUv = uv;
          vec3 spot = position;
          float wave = sin(position.x * 2.6 - time * 6.0 + beat);
          spot.z += wave * 0.22 * uv.x;
          spot.y -= uv.x * uv.x * 0.12;
          vShade = 0.86 + wave * 0.16 * uv.x;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(spot, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; varying vec2 vUv; varying float vShade;
        void main() {
          gl_FragColor = vec4(texture2D(map, vUv).rgb * vShade, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  return { mesh, animate: (seconds) => void (uniforms.time.value = seconds) };
}
