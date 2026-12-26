import type { StageId } from "@/games/brawl/logic";
import { seededRng } from "@/games/rng";
import { box, disc, line, makeCanvas } from "../bomber/sprites";

type Ctx = CanvasRenderingContext2D;

/** Bề rộng và cao của ảnh nền (cm); mặt sàn nơi võ sĩ đứng nằm ở `GROUND`. */
export const SCENE = { width: 1720, height: 820 } as const;
export const GROUND = 700;
/** Mép xa của mặt sàn. */
const EDGE = GROUND - 62;
const SHARP = 1.25;

export type Layer = {
  image: HTMLCanvasElement;
  /** 0: đứng yên như trời, 1: đi cùng sàn. */ depth: number;
};
export type Stage = {
  layers: Layer[];
  sky: string;
  soil: string;
  /** Thứ bay trong gió: cánh hoa, tàn đèn, lá tre. */
  drift: { colors: string[]; size: number; isGlow: boolean };
};

const poly = (ctx: Ctx, points: number[], fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.fill();
};
const layer = (depth: number, draw: (ctx: Ctx) => void): Layer => ({
  depth,
  image: makeCanvas(SCENE.width, SCENE.height, SHARP, draw),
});

/** Sàn nhìn hơi chếch: các khe toả ra từ một điểm ở xa. */
function floor(
  ctx: Ctx,
  colors: { base: string; far: string; seam: string; lip: string },
  gaps: number[],
) {
  const { width, height } = SCENE;
  ctx.fillStyle = colors.base;
  ctx.fillRect(0, EDGE, width, height - EDGE);
  ctx.fillStyle = colors.far;
  ctx.fillRect(0, EDGE, width, 26);
  for (let i = -16; i <= 16; i++) {
    const x = width / 2 + i * 82;
    line(ctx, [x, EDGE, width / 2 + i * 128, height], 3, colors.seam);
  }
  for (const gap of gaps) line(ctx, [0, EDGE + gap, width, EDGE + gap], 3, colors.seam);
  ctx.fillStyle = colors.lip;
  ctx.fillRect(0, EDGE - 9, width, 9);
}

function hills(ctx: Ctx, base: number, tall: number, step: number, seed: number, fill: string) {
  const rng = seededRng(seed);
  const points = [0, SCENE.height, 0, base];
  for (let x = 0; x <= SCENE.width + step; x += step) {
    points.push(x, base - tall * (0.35 + rng() * 0.65), x + step / 2, base - tall * rng() * 0.4);
  }
  poly(ctx, [...points, SCENE.width, SCENE.height], fill);
}

/** Mái đình cong. */
function roof(
  ctx: Ctx,
  x: number,
  y: number,
  half: number,
  tall: number,
  tile: string,
  edge: string,
) {
  const path = new Path2D(
    `M${x - half * 0.56} ${y - tall}Q${x - half * 0.7} ${y - tall * 0.2} ${x - half - 26} ${y - 16}Q${x - half} ${y + 4} ${x - half * 0.9} ${y}H${x + half * 0.9}Q${x + half} ${y + 4} ${x + half + 26} ${y - 16}Q${x + half * 0.7} ${y - tall * 0.2} ${x + half * 0.56} ${y - tall}Z`,
  );
  ctx.fillStyle = tile;
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  for (let i = -14; i <= 14; i++)
    line(ctx, [x + i * half * 0.045, y - tall, x + i * half * 0.08, y + 6], 3, edge);
  ctx.restore();
  box(ctx, x - half * 0.94, y - 5, half * 1.88, 9, 4, edge);
  box(ctx, x - half * 0.6, y - tall - 9, half * 1.2, 14, 6, edge);
}

function lantern(ctx: Ctx, x: number, y: number, size: number, fill: string) {
  line(ctx, [x, y - size * 1.7, x, y - size], 3, "#4a1626");
  disc(ctx, x, y, size * 1.7, "#ffcf5a2e");
  disc(ctx, x, y, size, fill, size * 0.86);
  disc(ctx, x, y, size * 0.45, "#ffd98a", size * 0.8);
  box(ctx, x - size * 0.5, y - size, size, size * 0.24, 3, "#ffc83d");
  box(ctx, x - size * 0.5, y + size * 0.76, size, size * 0.24, 3, "#ffc83d");
  line(ctx, [x, y + size, x, y + size * 1.7], 4, "#ffc83d");
}

const BUILD: Record<StageId, () => Stage> = {
  // Sân đình lúc hoàng hôn.
  temple: () => ({
    sky: "#f7894a",
    soil: "#b98263",
    drift: { colors: ["#ffb3c7", "#ff8fae", "#ffe1ea"], size: 7, isGlow: false },
    layers: [
      layer(0.08, (ctx) => {
        for (const [i, fill] of ["#f7894a", "#fb9d52", "#ffb35f", "#ffc877", "#ffdb95"].entries()) {
          ctx.fillStyle = fill;
          ctx.fillRect(0, i === 0 ? 0 : 150 + i * 78, SCENE.width, SCENE.height);
        }
        disc(ctx, 1040, 420, 172, "#ffe9a8");
        disc(ctx, 1040, 420, 138, "#fff6d3");
        for (const [x, y, w] of [
          [420, 270, 260],
          [560, 296, 200],
          [1240, 350, 300],
          [1080, 376, 180],
          [180, 390, 220],
        ] as const)
          box(ctx, x, y, w, 20, 10, "#ffe2b4");
      }),
      layer(0.25, (ctx) => {
        hills(ctx, 590, 190, 210, 5, "#d9744f");
        hills(ctx, 640, 150, 160, 9, "#b65a4a");
      }),
      layer(0.6, (ctx) => {
        // Đình hai tầng mái.
        box(ctx, 610, 420, 500, 230, 0, "#8e2a2c");
        box(ctx, 640, 470, 440, 180, 0, "#5e1a24");
        for (const x of [628, 742, 940, 1054]) box(ctx, x, 440, 38, 210, 3, "#c8362f");
        for (const x of [686, 994]) {
          box(ctx, x, 500, 46, 90, 3, "#ffcf6b");
          for (let i = 1; i < 3; i++) line(ctx, [x + i * 15, 500, x + i * 15, 590], 3, "#8e2a2c");
          line(ctx, [x, 545, x + 46, 545], 3, "#8e2a2c");
        }
        box(ctx, 800, 480, 120, 170, 4, "#3a0f1a");
        box(ctx, 812, 494, 46, 156, 2, "#7a2027");
        box(ctx, 862, 494, 46, 156, 2, "#7a2027");
        disc(ctx, 850, 572, 5, "#ffc83d");
        disc(ctx, 870, 572, 5, "#ffc83d");
        roof(ctx, 860, 440, 330, 92, "#31565c", "#1f3b44");
        box(ctx, 740, 268, 240, 84, 0, "#a5302e");
        for (const x of [748, 830, 912]) box(ctx, x, 280, 60, 54, 3, "#ffcf6b");
        roof(ctx, 860, 276, 212, 96, "#31565c", "#1f3b44");
        for (const x of [560, 1160]) lantern(ctx, x, 480, 30, "#e5383b");
        // Hoa anh đào hai bên.
        for (const side of [-1, 1]) {
          const x = 860 + side * 560;
          line(ctx, [x, 660, x + side * 14, 520, x - side * 50, 400], 30, "#5b2b2d");
          line(ctx, [x + side * 14, 520, x + side * 90, 420], 20, "#5b2b2d");
          const rng = seededRng(side + 7);
          for (let i = 0; i < 34; i++) {
            const angle = rng() * 6.28;
            const far = Math.sqrt(rng());
            disc(
              ctx,
              x + Math.cos(angle) * far * 190,
              370 + Math.sin(angle) * far * 105,
              30 + rng() * 26,
              ["#ff9dba", "#ffb9cd", "#f57fa2"][i % 3]!,
            );
          }
        }
      }),
      layer(1, (ctx) => {
        // Lan can đá.
        for (let x = 20; x < SCENE.width; x += 118) {
          box(ctx, x, EDGE - 66, 24, 64, 4, "#c9b3a4");
          box(ctx, x - 5, EDGE - 76, 34, 14, 6, "#e8d6c8");
        }
        box(ctx, 0, EDGE - 46, SCENE.width, 14, 4, "#d8c3b4");
        box(ctx, 0, EDGE - 18, SCENE.width, 14, 0, "#a48c7f");
        floor(
          ctx,
          { base: "#d9a87f", far: "#c08f6c", seam: "#b98263", lip: "#8f6550" },
          [26, 74, 138],
        );
        ctx.lineWidth = 9;
        ctx.strokeStyle = "#c4552f66";
        ctx.beginPath();
        ctx.ellipse(SCENE.width / 2, GROUND + 6, 290, 38, 0, 0, Math.PI * 2);
        ctx.stroke();
      }),
    ],
  }),

  // Sân thượng thành phố ban đêm.
  rooftop: () => ({
    sky: "#141a3f",
    soil: "#2c2f52",
    drift: { colors: ["#ffd76a", "#ff8fd0", "#8be9ff"], size: 3, isGlow: true },
    layers: [
      layer(0.06, (ctx) => {
        for (const [i, fill] of ["#141a3f", "#1d2454", "#2b2f6b", "#46397f", "#6b4390"].entries()) {
          ctx.fillStyle = fill;
          ctx.fillRect(0, i === 0 ? 0 : 160 + i * 80, SCENE.width, SCENE.height);
        }
        const rng = seededRng(3);
        for (let i = 0; i < 110; i++)
          disc(ctx, rng() * SCENE.width, rng() * 460, 1 + rng() * 1.8, "#ffffffb0");
        disc(ctx, 640, 270, 92, "#fff3c42e");
        disc(ctx, 640, 270, 72, "#fff3c4");
        disc(ctx, 618, 252, 13, "#eedda0");
        disc(ctx, 662, 296, 18, "#eedda0");
        disc(ctx, 668, 240, 8, "#eedda0");
      }),
      layer(0.25, (ctx) => city(ctx, 11, 58, 190, 420, "#2a2a63", ["#ffd76a66", "#8be9ff44"])),
      layer(0.5, (ctx) => {
        city(ctx, 23, 92, 130, 330, "#1b1d49", ["#ffd76a", "#ffb84d", "#8be9ff"]);
        // Biển đèn.
        sign(ctx, 470, 380, 54, 170, "#ff4fa3");
        sign(ctx, 1150, 340, 60, 190, "#35e0e8");
        ctx.lineWidth = 8;
        ctx.strokeStyle = "#ffd23e";
        ctx.beginPath();
        ctx.arc(860, 420, 46, 0, Math.PI * 2);
        ctx.stroke();
        poly(ctx, [868, 384, 838, 428, 858, 428, 850, 458, 884, 412, 863, 412], "#ffd23e");
      }),
      layer(1, (ctx) => {
        // Bồn nước, cục nóng, rào lưới.
        for (const x of [170, 240]) line(ctx, [x, EDGE, x + 6, EDGE - 96], 10, "#11132f");
        box(ctx, 142, EDGE - 210, 134, 118, 10, "#3f4377");
        box(ctx, 132, EDGE - 222, 154, 20, 8, "#555a96");
        for (const y of [180, 150, 120]) line(ctx, [144, EDGE - y, 274, EDGE - y], 4, "#2b2f5c");
        for (const x of [1400, 1500]) {
          box(ctx, x, EDGE - 78, 86, 74, 8, "#4a4f86");
          disc(ctx, x + 43, EDGE - 41, 27, "#252850");
          line(ctx, [x + 24, EDGE - 41, x + 62, EDGE - 41], 5, "#6a70ae");
          line(ctx, [x + 43, EDGE - 60, x + 43, EDGE - 22], 5, "#6a70ae");
        }
        for (let x = 330; x < 1370; x += 104) box(ctx, x, EDGE - 88, 8, 84, 3, "#6a70ae");
        for (const y of [84, 48]) line(ctx, [330, EDGE - y, 1366, EDGE - y], 5, "#6a70ae");
        // Dây đèn.
        ctx.strokeStyle = "#0d0f28";
        ctx.lineWidth = 3;
        for (let x = 330; x < 1360; x += 208) {
          ctx.beginPath();
          ctx.moveTo(x, EDGE - 150);
          ctx.quadraticCurveTo(x + 104, EDGE - 96, x + 208, EDGE - 150);
          ctx.stroke();
          for (const [i, t] of [0.17, 0.39, 0.61, 0.83].entries()) {
            const y = EDGE - 150 + 108 * t * (1 - t) + 6;
            disc(ctx, x + 208 * t, y, 15, "#ffd76a26");
            disc(ctx, x + 208 * t, y, 6, ["#ffd76a", "#ff8fd0", "#8be9ff", "#b5f27a"][i]!);
          }
          line(ctx, [x + 4, EDGE - 150, x + 4, EDGE - 80], 6, "#6a70ae");
        }
        floor(
          ctx,
          { base: "#474b7e", far: "#383c6b", seam: "#3a3e6e", lip: "#5d629c" },
          [26, 74, 138],
        );
        ctx.lineWidth = 9;
        ctx.strokeStyle = "#ffd23e88";
        ctx.beginPath();
        ctx.ellipse(SCENE.width / 2, GROUND + 6, 290, 38, 0, 0, Math.PI * 2);
        ctx.stroke();
      }),
    ],
  }),

  // Rừng tre buổi sớm.
  bamboo: () => ({
    sky: "#cdeec4",
    soil: "#8a5c36",
    drift: { colors: ["#7cc44f", "#a4d95f", "#4f9e3f"], size: 8, isGlow: false },
    layers: [
      layer(0.08, (ctx) => {
        for (const [i, fill] of ["#cdeec4", "#d9f3cb", "#e6f8d4", "#f1fbdf"].entries()) {
          ctx.fillStyle = fill;
          ctx.fillRect(0, i === 0 ? 0 : 140 + i * 100, SCENE.width, SCENE.height);
        }
        disc(ctx, 720, 330, 120, "#fffbe0");
        hills(ctx, 640, 230, 260, 17, "#b2dfb2");
      }),
      layer(0.25, (ctx) => grove(ctx, 5, 44, 11, "#9ad29a", "#86c48a")),
      layer(0.5, (ctx) => {
        grove(ctx, 8, 78, 20, "#63b06b", "#4c9a58");
        // Thác nước mảnh giữa rừng.
        poly(
          ctx,
          [700, 662, 742, 520, 790, 440, 806, 330, 914, 326, 940, 450, 986, 540, 1030, 662],
          "#6d8f86",
        );
        poly(ctx, [742, 662, 776, 540, 812, 470, 820, 662], "#87a89e");
        poly(ctx, [822, 662, 832, 338, 890, 338, 904, 662], "#e3f7fb");
        line(ctx, [848, 344, 846, 650], 6, "#a9dcea");
        line(ctx, [874, 344, 878, 650], 6, "#a9dcea");
        for (const [x, y, r] of [
          [760, 440, 38],
          [806, 336, 46],
          [862, 306, 44],
          [918, 334, 48],
          [964, 452, 40],
          [1010, 560, 34],
          [716, 560, 34],
        ] as const)
          disc(ctx, x, y, r, "#4c9a58", r * 0.62);
        disc(ctx, 862, 656, 84, "#ffffffb0", 24);
      }),
      layer(1, (ctx) => {
        grove(ctx, 21, 270, 32, "#3a8a45", "#2a6d37");
        for (const x of [330, 1330]) {
          // Đèn đá.
          box(ctx, x - 14, EDGE - 74, 28, 72, 3, "#8c9a92");
          box(ctx, x - 34, EDGE - 88, 68, 16, 4, "#a6b3ab");
          box(ctx, x - 25, EDGE - 132, 50, 44, 4, "#7d8b83");
          box(ctx, x - 13, EDGE - 122, 26, 26, 3, "#ffdf7a");
          poly(
            ctx,
            [x - 48, EDGE - 130, x - 20, EDGE - 160, x + 20, EDGE - 160, x + 48, EDGE - 130],
            "#a6b3ab",
          );
          disc(ctx, x, EDGE - 164, 9, "#8c9a92");
        }
        const rng = seededRng(31);
        for (let x = -10; x < SCENE.width; x += 26) {
          disc(
            ctx,
            x,
            EDGE - 4,
            20 + rng() * 16,
            rng() < 0.5 ? "#4b9a45" : "#3a8a45",
            12 + rng() * 12,
          );
        }
        floor(ctx, { base: "#b9824f", far: "#a06d3f", seam: "#8a5c36", lip: "#6f4726" }, [26]);
        ctx.lineWidth = 9;
        ctx.strokeStyle = "#7a4a2888";
        ctx.beginPath();
        ctx.ellipse(SCENE.width / 2, GROUND + 6, 290, 38, 0, 0, Math.PI * 2);
        ctx.stroke();
      }),
    ],
  }),
};

function city(
  ctx: Ctx,
  seed: number,
  step: number,
  low: number,
  high: number,
  wall: string,
  lights: string[],
) {
  const rng = seededRng(seed);
  for (let x = -20; x < SCENE.width; x += step) {
    const wide = step * (0.8 + rng() * 0.35);
    const tall = low + rng() * (high - low);
    ctx.fillStyle = wall;
    ctx.fillRect(x, 680 - tall, wide, tall + 140);
    if (rng() < 0.3) line(ctx, [x + wide / 2, 680 - tall - 36, x + wide / 2, 680 - tall], 4, wall);
    for (let wx = x + 9; wx < x + wide - 12; wx += 17) {
      for (let wy = 680 - tall + 12; wy < 640; wy += 22) {
        if (rng() > 0.42) continue;
        ctx.fillStyle = lights[Math.floor(rng() * lights.length)]!;
        ctx.fillRect(wx, wy, 8, 11);
      }
    }
  }
}

function sign(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  box(ctx, x - 12, y - 12, w + 24, h + 24, 16, `${color}30`);
  box(ctx, x, y, w, h, 8, "#12142f");
  ctx.lineWidth = 5;
  ctx.strokeStyle = color;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  for (let i = 0; i < 3; i++) {
    const cy = y + h * (0.24 + i * 0.26);
    if (i === 1) line(ctx, [x + 18, cy, x + w - 18, cy], 6, color);
    else {
      ctx.beginPath();
      ctx.arc(x + w / 2, cy, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function grove(ctx: Ctx, seed: number, step: number, width: number, stem: string, shade: string) {
  const rng = seededRng(seed);
  for (let x = -20; x < SCENE.width + 40; x += step * (0.7 + rng() * 0.6)) {
    const bend = (rng() - 0.5) * 60;
    line(ctx, [x, 700, x + bend * 0.4, 350, x + bend, -20], width, stem);
    line(
      ctx,
      [x - width * 0.28, 700, x + bend * 0.4 - width * 0.28, 350, x + bend - width * 0.28, -20],
      width * 0.3,
      shade,
    );
    for (let y = 640 - rng() * 60; y > 0; y -= 92) {
      const at =
        x + (y > 350 ? ((700 - y) / 350) * bend * 0.4 : bend * (0.4 + ((350 - y) / 370) * 0.6));
      line(ctx, [at - width * 0.52, y, at + width * 0.52, y], Math.max(3, width * 0.2), shade);
      if (rng() < 0.5) {
        const side = rng() < 0.5 ? -1 : 1;
        for (const drop of [10, 30, -12]) {
          const long = width * 2.4 + 16;
          ctx.fillStyle = drop > 0 ? stem : shade;
          ctx.beginPath();
          ctx.moveTo(at, y);
          ctx.quadraticCurveTo(at + side * long * 0.5, y + drop - 12, at + side * long, y + drop);
          ctx.quadraticCurveTo(at + side * long * 0.5, y + drop + 8, at, y);
          ctx.fill();
        }
      }
    }
  }
}

export const buildStage = (id: StageId): Stage => BUILD[id]();
