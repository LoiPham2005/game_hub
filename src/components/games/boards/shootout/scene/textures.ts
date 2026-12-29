import { RepeatWrapping, type Texture } from "three";
import { canvasTexture } from "../../three/kit";

/** Hoạ tiết vẽ bằng thang xám, màu thật nhân vào từ từng khối nên một tấm dùng được cho mọi màu. */
export type Skin =
  "metal" | "wood" | "concrete" | "plaster" | "tiles" | "brick" | "stripes" | "vent";

const grey = (value: number, alpha = 1) => `rgb(${value} ${value} ${value} / ${alpha})`;

function speckle(ctx: CanvasRenderingContext2D, size: number, count: number, strength: number) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = grey(Math.random() < 0.5 ? 0 : 255, Math.random() * strength);
    const r = Math.random() * 2.4 + 0.6;
    ctx.fillRect(Math.random() * size, Math.random() * size, r, r);
  }
}
function stains(ctx: CanvasRenderingContext2D, size: number, count: number, strength: number) {
  for (let i = 0; i < count; i++) {
    const [x, y, r] = [Math.random() * size, Math.random() * size, 14 + Math.random() * size * 0.2];
    const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, grey(40, strength * Math.random()));
    spot.addColorStop(1, grey(40, 0));
    ctx.fillStyle = spot;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

const PAINTERS: Record<Skin, (ctx: CanvasRenderingContext2D, size: number) => void> = {
  metal: (ctx, size) => {
    // Vách tôn gợn sóng của thùng hàng.
    const step = size / 8;
    for (let x = 0; x < size; x += step) {
      const wave = ctx.createLinearGradient(x, 0, x + step, 0);
      wave.addColorStop(0, grey(176));
      wave.addColorStop(0.25, grey(255));
      wave.addColorStop(0.55, grey(238));
      wave.addColorStop(0.75, grey(150));
      wave.addColorStop(1, grey(176));
      ctx.fillStyle = wave;
      ctx.fillRect(x, 0, step + 1, size);
    }
    ctx.fillStyle = grey(205);
    ctx.fillRect(0, 0, size, size * 0.06);
    ctx.fillRect(0, size * 0.94, size, size * 0.06);
    ctx.fillStyle = grey(110);
    ctx.fillRect(0, size * 0.06, size, 3);
    ctx.fillRect(0, size * 0.94 - 3, size, 3);
    stains(ctx, size, 9, 0.24);
  },
  wood: (ctx, size) => {
    ctx.fillStyle = grey(222);
    ctx.fillRect(0, 0, size, size);
    const plank = size / 5;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = grey(196 + ((i * 37) % 5) * 11);
      ctx.fillRect(0, i * plank, size, plank);
      ctx.strokeStyle = grey(120, 0.22);
      for (let line = 0; line < 6; line++) {
        const y = i * plank + Math.random() * plank;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(size * 0.3, y + 5, size * 0.6, y - 5, size, y + 2);
        ctx.stroke();
      }
      ctx.fillStyle = grey(70, 0.75);
      ctx.fillRect(0, i * plank, size, 3);
    }
    // Khung gỗ và thanh chéo.
    ctx.lineWidth = size * 0.13;
    ctx.strokeStyle = grey(236);
    ctx.beginPath();
    ctx.moveTo(0, size);
    ctx.lineTo(size, 0);
    ctx.stroke();
    ctx.strokeRect(size * 0.05, size * 0.05, size * 0.9, size * 0.9);
    ctx.lineWidth = 3;
    ctx.strokeStyle = grey(80, 0.7);
    ctx.strokeRect(size * 0.115, size * 0.115, size * 0.77, size * 0.77);
    ctx.fillStyle = grey(70);
    for (const [x, y] of [
      [0.05, 0.05],
      [0.95, 0.05],
      [0.05, 0.95],
      [0.95, 0.95],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x * size, y * size, 4, 0, 7);
      ctx.fill();
    }
  },
  concrete: (ctx, size) => {
    ctx.fillStyle = grey(232);
    ctx.fillRect(0, 0, size, size);
    stains(ctx, size, 12, 0.14);
    speckle(ctx, size, 700, 0.12);
    ctx.fillStyle = grey(120, 0.55);
    ctx.fillRect(0, size / 2 - 1, size, 3);
    ctx.fillRect(size / 2 - 1, 0, 3, size);
  },
  plaster: (ctx, size) => {
    ctx.fillStyle = grey(240);
    ctx.fillRect(0, 0, size, size);
    stains(ctx, size, 16, 0.16);
    speckle(ctx, size, 260, 0.08);
    ctx.strokeStyle = grey(90, 0.28);
    for (let i = 0; i < 3; i++) {
      let [x, y] = [Math.random() * size, Math.random() * size];
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) ctx.lineTo((x += (Math.random() - 0.5) * 30), (y += 16));
      ctx.stroke();
    }
  },
  tiles: (ctx, size) => {
    ctx.fillStyle = grey(140);
    ctx.fillRect(0, 0, size, size);
    const step = size / 6;
    for (let row = 0; row < 7; row++)
      for (let column = -1; column < 7; column++) {
        const x = column * step + (row % 2) * (step / 2);
        const y = row * step - step / 2;
        const tile = ctx.createLinearGradient(0, y, 0, y + step * 1.1);
        tile.addColorStop(0, grey(150));
        tile.addColorStop(1, grey(214 + ((row * 7 + column * 13) % 5) * 9));
        ctx.fillStyle = tile;
        ctx.beginPath();
        ctx.roundRect(x + 1, y, step - 2, step * 1.05, [0, 0, step / 2, step / 2]);
        ctx.fill();
      }
  },
  brick: (ctx, size) => {
    ctx.fillStyle = grey(150);
    ctx.fillRect(0, 0, size, size);
    const [w, h] = [size / 4, size / 8];
    for (let row = 0; row < 8; row++)
      for (let column = -1; column < 5; column++) {
        ctx.fillStyle = grey(200 + ((row * 31 + column * 17) % 6) * 9);
        ctx.fillRect(column * w + (row % 2) * (w / 2) + 2, row * h + 2, w - 4, h - 4);
      }
    stains(ctx, size, 8, 0.18);
  },
  stripes: (ctx, size) => {
    ctx.fillStyle = grey(250);
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = grey(42);
    for (let i = -2; i < 6; i += 2) {
      ctx.beginPath();
      ctx.moveTo((i * size) / 4, size);
      ctx.lineTo(((i + 1) * size) / 4, size);
      ctx.lineTo(((i + 3) * size) / 4, 0);
      ctx.lineTo(((i + 2) * size) / 4, 0);
      ctx.fill();
    }
    stains(ctx, size, 6, 0.2);
  },
  vent: (ctx, size) => {
    ctx.fillStyle = grey(236);
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = grey(60);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.38, 0, 7);
    ctx.fill();
    ctx.strokeStyle = grey(190);
    ctx.lineWidth = 4;
    for (let r = 0.1; r < 0.38; r += 0.07) {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * r, 0, 7);
      ctx.stroke();
    }
    ctx.fillStyle = grey(150);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.rotate((i * Math.PI) / 2);
      ctx.fillRect(-3, 0, 6, size * 0.38);
      ctx.restore();
    }
    ctx.strokeStyle = grey(110);
    ctx.strokeRect(4, 4, size - 8, size - 8);
  },
};

export function skinTexture(skin: Skin): Texture {
  const texture = canvasTexture(256, 256, (ctx, size) => PAINTERS[skin](ctx, size));
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Mặt tiền nhà cao tầng ban đêm: ô cửa sáng tối lẫn lộn. */
export function windowsTexture(): Texture {
  const texture = canvasTexture(256, 512, (ctx, width, height) => {
    ctx.fillStyle = "#0d1230";
    ctx.fillRect(0, 0, width, height);
    const lights = ["#ffd88a", "#ffe9bd", "#8fd3ff", "#ffb46b"];
    for (let y = 8; y < height; y += 20)
      for (let x = 8; x < width; x += 20) {
        const isLit = Math.random() < 0.42;
        ctx.globalAlpha = isLit ? 0.45 + Math.random() * 0.55 : 1;
        ctx.fillStyle = isLit ? lights[Math.floor(Math.random() * lights.length)]! : "#161d44";
        ctx.fillRect(x, y, 11, 12);
      }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Bảng hiệu nê-ông. */
export function neonSign(text: string, color: string, back: string): Texture {
  return canvasTexture(512, 256, (ctx, width, height) => {
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.shadowColor = color;
    ctx.shadowBlur = 28;
    ctx.strokeRect(20, 20, width - 40, height - 40);
    ctx.font = "900 108px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 3; i++) ctx.fillText(text, width / 2, height / 2 + 6, width - 70);
  });
}

/** Mặt đất của cả sân đấu, vẽ một tấm to theo đúng kích thước thật. */
export function groundTexture(
  halfX: number,
  halfZ: number,
  size: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): Texture {
  const [width, height] = [halfX * 2, halfZ * 2];
  return canvasTexture(Math.round(width * size), Math.round(height * size), (ctx) => {
    ctx.scale(size, size);
    ctx.translate(halfX, halfZ);
    paint(ctx);
  });
}
