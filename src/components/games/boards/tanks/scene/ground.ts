import { DataTexture, LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, Color } from "three";
import { COLUMNS, FIELDS, ROWS, type MapId, type Tile } from "@/games/tanks/field";
import { canvasTexture } from "../../three/kit";

type Ctx = CanvasRenderingContext2D;
const { PI, random } = Math;

export function eachTile(map: MapId, visit: (tile: Tile, column: number, row: number) => void) {
  FIELDS[map].tiles.forEach((tile, index) =>
    visit(tile, index % COLUMNS, Math.floor(index / COLUMNS)),
  );
}

/** Mảng màu loang mềm, cho mặt đất đỡ phẳng lì. */
function blotch(ctx: Ctx, color: string, count: number, size: number) {
  for (let i = 0; i < count; i++) {
    const [x, z] = [random() * COLUMNS, random() * ROWS];
    const radius = size * (0.5 + random());
    const soft = ctx.createRadialGradient(x, z, 0, x, z, radius);
    soft.addColorStop(0, `rgb(${color} / ${0.1 + random() * 0.18})`);
    soft.addColorStop(1, `rgb(${color} / 0)`);
    ctx.fillStyle = soft;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }
}

/** Đất trống quanh căn cứ và lối mòn nối các chỗ có quà. */
function trails(ctx: Ctx, map: MapId, color: string) {
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [width, alpha] of [
    [2.6, 0.35],
    [1.9, 0.5],
    [1.2, 0.35],
  ] as const) {
    ctx.strokeStyle = `rgb(${color} / ${alpha})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    const spots = FIELDS[map].pickups;
    for (const end of [
      { x: COLUMNS / 2, z: 5 },
      { x: COLUMNS / 2, z: ROWS - 5 },
    ])
      for (const { x, z } of spots) {
        ctx.moveTo(end.x, end.z);
        ctx.bezierCurveTo(end.x, (end.z + z) / 2, (end.x + x) / 2, z, x, z);
      }
    ctx.stroke();
  }
}

function strokes(ctx: Ctx, color: string, count: number, draw: (size: number) => void) {
  ctx.strokeStyle = ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate(random() * COLUMNS, random() * ROWS);
    ctx.rotate(random() * PI * 2);
    draw(0.5 + random());
    ctx.restore();
  }
}

const PAINTS: Record<MapId, (ctx: Ctx) => void> = {
  meadow: (ctx) => {
    ctx.fillStyle = "#86c95c";
    ctx.fillRect(0, 0, COLUMNS, ROWS);
    for (let x = 0; x < COLUMNS; x += 2)
      for (let z = 0; z < ROWS; z += 2) {
        if ((x + z) % 4 !== 0) continue;
        ctx.fillStyle = "rgb(60 140 50 / 0.1)";
        ctx.fillRect(x, z, 2, 2);
      }
    blotch(ctx, "58 138 52", 70, 3);
    blotch(ctx, "196 224 120", 46, 2.6);
    trails(ctx, "meadow", "206 172 112");
    ctx.lineWidth = 0.05;
    strokes(ctx, "rgb(46 118 44 / 0.5)", 900, (size) => {
      ctx.beginPath();
      ctx.moveTo(-0.09 * size, 0);
      ctx.lineTo(0, -0.2 * size);
      ctx.lineTo(0.09 * size, 0);
      ctx.stroke();
    });
    for (const color of ["#ffffff", "#ffe25a", "#ff9ac0"])
      strokes(ctx, color, 80, (size) => {
        for (let i = 0; i < 4; i++) {
          ctx.rotate(PI / 2);
          ctx.beginPath();
          ctx.arc(0.05 * size, 0, 0.045 * size, 0, PI * 2);
          ctx.fill();
        }
      });
  },
  desert: (ctx) => {
    ctx.fillStyle = "#e6bd7c";
    ctx.fillRect(0, 0, COLUMNS, ROWS);
    blotch(ctx, "196 138 76", 70, 3.4);
    blotch(ctx, "255 230 170", 60, 2.8);
    trails(ctx, "desert", "205 156 96");
    // Gợn cát lượn sóng.
    ctx.lineWidth = 0.06;
    for (let row = 0; row < ROWS * 1.6; row++) {
      ctx.strokeStyle = `rgb(172 116 60 / ${0.1 + random() * 0.14})`;
      const from = random() * COLUMNS;
      ctx.beginPath();
      for (let step = 0; step < 24; step++)
        ctx.lineTo(from + step * 0.4, row / 1.6 + Math.sin(step * 0.55 + row) * 0.17);
      ctx.stroke();
    }
    ctx.lineWidth = 0.045;
    strokes(ctx, "rgb(140 88 46 / 0.45)", 60, (size) => {
      ctx.beginPath();
      ctx.moveTo(-0.5 * size, 0);
      ctx.lineTo(-0.1 * size, 0.1 * size);
      ctx.lineTo(0.15 * size, -0.08 * size);
      ctx.lineTo(0.5 * size, 0.06 * size);
      ctx.moveTo(-0.1 * size, 0.1 * size);
      ctx.lineTo(0, 0.4 * size);
      ctx.stroke();
    });
    strokes(ctx, "rgb(150 104 62 / 0.6)", 240, (size) =>
      ctx.fillRect(0, 0, 0.09 * size, 0.07 * size),
    );
  },
  snow: (ctx) => {
    ctx.fillStyle = "#e9f2fb";
    ctx.fillRect(0, 0, COLUMNS, ROWS);
    blotch(ctx, "150 186 224", 80, 3.2);
    blotch(ctx, "255 255 255", 60, 2.6);
    trails(ctx, "snow", "178 194 214");
    strokes(ctx, "rgb(120 158 204 / 0.25)", 260, (size) => {
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.3 * size, 0.09 * size, 0, 0, PI * 2);
      ctx.fill();
    });
    // Mặt băng: vẽ thừa ra một chút rồi bo góc cho liền mảng.
    for (const [grow, color] of [
      [0.42, "rgb(255 255 255 / 0.95)"],
      [0.2, "#a6d9f5"],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      eachTile("snow", (tile, x, z) => {
        if (tile === "ice") ctx.roundRect(x - grow, z - grow, 1 + grow * 2, 1 + grow * 2, 0.5);
      });
      ctx.fill();
    }
    ctx.save();
    ctx.beginPath();
    eachTile("snow", (tile, x, z) => tile === "ice" && ctx.rect(x, z, 1, 1));
    ctx.clip();
    blotch(ctx, "214 241 255", 90, 2.6);
    blotch(ctx, "120 190 232", 40, 2.2);
    ctx.lineWidth = 0.05;
    strokes(ctx, "rgb(255 255 255 / 0.85)", 420, (size) => {
      ctx.beginPath();
      ctx.moveTo(-0.7 * size, 0);
      ctx.quadraticCurveTo(0, 0.18 * size, 0.8 * size, -0.05);
      ctx.stroke();
    });
    ctx.lineWidth = 0.22;
    strokes(ctx, "rgb(255 255 255 / 0.35)", 60, (size) => {
      ctx.beginPath();
      ctx.moveTo(-0.6 * size, 0);
      ctx.lineTo(0.6 * size, 0);
      ctx.stroke();
    });
    ctx.restore();
  },
};

export const groundTexture = (map: MapId, sharpness: number) =>
  canvasTexture(COLUMNS * sharpness, ROWS * sharpness, (ctx) => {
    ctx.scale(sharpness, sharpness);
    PAINTS[map](ctx);
    // Bóng tối mềm ôm chân tường, đá và thùng.
    for (const [grow, alpha] of [
      [0.28, 0.1],
      [0.14, 0.16],
    ] as const) {
      ctx.fillStyle = `rgb(30 24 40 / ${alpha})`;
      ctx.beginPath();
      eachTile(map, (tile, x, z) => {
        if (tile === "brick" || tile === "steel" || tile === "rock" || tile === "barrel")
          ctx.roundRect(x - grow, z - grow, 1 + grow * 2, 1 + grow * 2, 0.25);
      });
      ctx.fill();
    }
    ctx.fillStyle = "rgb(226 198 138)";
    ctx.beginPath();
    eachTile(map, (tile, x, z) => {
      if (tile === "water") ctx.roundRect(x - 0.34, z - 0.34, 1.68, 1.68, 0.5);
    });
    ctx.fill();
  });

const WET_CELLS = 6;
/** Mặt nước chảy, sủi bọt trắng ở mép bờ. */
export function createWater(map: MapId): { mesh: Mesh; animate: (seconds: number) => void } | null {
  const { tiles } = FIELDS[map];
  if (!tiles.includes("water")) return null;
  const isWet = (column: number, row: number) => {
    if (row < 0 || row >= ROWS) return false;
    const inside = Math.min(COLUMNS - 1, Math.max(0, column));
    const tile = tiles[row * COLUMNS + inside];
    return tile === "water" || tile === "bridge";
  };
  const [width, height] = [COLUMNS * WET_CELLS, ROWS * WET_CELLS];
  const depth = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py++)
    for (let px = 0; px < width; px++) {
      const [x, z] = [(px + 0.5) / WET_CELLS, (py + 0.5) / WET_CELLS];
      const [column, row] = [Math.floor(x), Math.floor(z)];
      let far = isWet(column, row) ? 1 : 0;
      if (far > 0)
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            if (isWet(column + dx, row + dz)) continue;
            const gapX = Math.max(column + dx - x, 0, x - column - dx - 1);
            const gapZ = Math.max(row + dz - z, 0, z - row - dz - 1);
            far = Math.min(far, Math.hypot(gapX, gapZ));
          }
      depth[((height - 1 - py) * width + px) * 4] = Math.round(far * 255);
    }
  const shore = new DataTexture(depth, width, height);
  shore.magFilter = shore.minFilter = LinearFilter;
  shore.needsUpdate = true;
  const uniforms = {
    shore: { value: shore },
    time: { value: 0 },
    deep: { value: new Color("#1d7fd0") },
    shallow: { value: new Color("#6fd6f0") },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWorld;
      void main() {
        vUv = uv; vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D shore; uniform float time; uniform vec3 deep; uniform vec3 shallow;
      varying vec2 vUv; varying vec3 vWorld;
      float wave(vec2 p) {
        return sin(p.x * 2.1 + time * 1.5) * sin(p.y * 2.9 - time * 0.7) +
          0.6 * sin(p.x * 4.7 - p.y * 3.1 + time * 2.3);
      }
      void main() {
        float far = texture2D(shore, vUv).r;
        float ripple = wave(vWorld.xz + vec2(time * 0.9, 0.0));
        float edge = far + ripple * 0.035;
        if (far < 0.01 || edge < 0.04) discard;
        vec3 color = mix(shallow, deep, smoothstep(0.08, 0.75, far));
        color += smoothstep(1.05, 1.5, ripple) * 0.35;
        float foam = smoothstep(0.17, 0.05, edge) +
          0.55 * smoothstep(0.05, 0.0, abs(edge - 0.27 - 0.04 * sin(time * 1.2)));
        color = mix(color, vec3(1.0), clamp(foam, 0.0, 0.92));
        gl_FragColor = vec4(color, 0.96);
        #include <colorspace_fragment>
      }`,
  });
  // `disposeTree` chỉ dọn `map`, nên tấm này tự dọn theo chất liệu.
  material.addEventListener("dispose", () => shore.dispose());
  const mesh = new Mesh(
    new PlaneGeometry(COLUMNS, ROWS).rotateX(-PI / 2).translate(COLUMNS / 2, 0.02, ROWS / 2),
    material,
  );
  return { mesh, animate: (seconds) => void (uniforms.time.value = seconds) };
}
