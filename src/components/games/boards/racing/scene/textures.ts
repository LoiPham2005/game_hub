import {
  CanvasTexture,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";
import { seededRng } from "@/games/rng";
import type { Theme } from "./themes";

type Paint = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

export function canvasTexture(width: number, height: number, paint: Paint): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

function repeating(texture: CanvasTexture): Texture {
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Mặt đường: hạt nhựa, vệt bánh xe, vạch giữa đứt đoạn và hai vạch mép. */
export function roadTexture({ road }: Theme): Texture {
  return repeating(
    canvasTexture(512, 512, (ctx, width, height) => {
      const rng = seededRng(7);
      ctx.fillStyle = road.base;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = road.speckle;
      for (let i = 0; i < 2600; i++) {
        ctx.globalAlpha = 0.25 + rng() * 0.5;
        ctx.fillRect(rng() * width, rng() * height, 1 + rng() * 2.5, 1 + rng() * 2.5);
      }
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = "#000";
      for (const x of [0.2, 0.31, 0.69, 0.8]) ctx.fillRect(width * x - 14, 0, 28, height);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = road.line;
      for (const x of [0.03, 0.962]) ctx.fillRect(width * x, 0, 5, height);
      ctx.fillRect(width / 2 - 4, 0, 8, height * 0.42);
    }),
  );
}

export function stripes([one, two]: [string, string]): Texture {
  return repeating(
    canvasTexture(16, 64, (ctx, width, height) => {
      ctx.fillStyle = one;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = two;
      ctx.fillRect(0, height / 2, width, height / 2);
    }),
  );
}

export function checker(columns: number, rows: number): Texture {
  return canvasTexture(columns * 16, rows * 16, (ctx) => {
    for (let x = 0; x < columns; x++) {
      for (let y = 0; y < rows; y++) {
        ctx.fillStyle = (x + y) % 2 ? "#15171f" : "#ffffff";
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
  });
}

/** Mũi tên trên tấm tăng tốc; cuộn dọc để thấy như đang chạy. */
export function chevrons(): Texture {
  return repeating(
    canvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = "#ff7a1a";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "#ffe95c";
      for (const top of [-64, 0, 64]) {
        ctx.beginPath();
        ctx.moveTo(64, top + 6);
        ctx.lineTo(120, top + 50);
        ctx.lineTo(120, top + 80);
        ctx.lineTo(64, top + 36);
        ctx.lineTo(8, top + 80);
        ctx.lineTo(8, top + 50);
        ctx.fill();
      }
    }),
  );
}

export function questionMark(): Texture {
  return canvasTexture(128, 128, (ctx) => {
    const paint = ctx.createLinearGradient(0, 0, 128, 128);
    for (const [at, color] of [
      [0, "#ff5fa8"],
      [0.35, "#ffb13d"],
      [0.65, "#4fd0ff"],
      [1, "#8d6bff"],
    ] as const) {
      paint.addColorStop(at, color);
    }
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 9;
    ctx.strokeRect(5, 5, 118, 118);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 92px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", 64, 70);
  });
}

/** Mặt nhà cao tầng ban đêm: lưới cửa sổ, mỗi ô sáng tối ngẫu nhiên. */
export function windows(seed: number): Texture {
  const rng = seededRng(seed);
  const lights = ["#ffd98a", "#ffe9b8", "#9fd8ff", "#ffc46b"];
  return repeating(
    canvasTexture(128, 256, (ctx, width, height) => {
      ctx.fillStyle = "#12142c";
      ctx.fillRect(0, 0, width, height);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 8; x++) {
          const isLit = rng() < 0.46;
          ctx.fillStyle = isLit ? lights[Math.floor(rng() * lights.length)]! : "#23274a";
          ctx.globalAlpha = isLit ? 0.55 + rng() * 0.45 : 1;
          ctx.fillRect(x * 16 + 3, y * 16 + 4, 10, 9);
        }
      }
    }),
  );
}

export type SignStyle = { text: string; color: string; background: string };
export function sign({ text, color, background }: SignStyle, isVertical = false): Texture {
  const [width, height] = isVertical ? [96, 384] : [512, 128];
  return canvasTexture(width, height, (ctx) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, width - 16, height - 16);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (isVertical) {
      const letters = [...text];
      const size = Math.min(62, 340 / letters.length);
      ctx.font = `900 ${size}px system-ui, sans-serif`;
      letters.forEach((letter, index) => {
        ctx.fillText(
          letter,
          width / 2,
          height / 2 + (index - (letters.length - 1) / 2) * size * 1.06,
        );
      });
      return;
    }
    let size = 84;
    do ctx.font = `900 ${size}px system-ui, sans-serif`;
    while (ctx.measureText(text).width > width - 60 && --size > 20);
    ctx.fillText(text, width / 2, height / 2 + 5);
  });
}

/** Đốm sáng tròn mờ dần, dùng cho đèn và bóng dưới gầm xe. */
export function softDot(): Texture {
  return canvasTexture(64, 64, (ctx) => {
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "#ffffffff");
    glow.addColorStop(0.35, "#ffffff99");
    glow.addColorStop(1, "#ffffff00");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
  });
}
