import { ITEM_KINDS, type Field, type ItemKind } from "@/games/snake/logic";
import { seededRng } from "@/games/rng";
import { disc, makeCanvas } from "../bomber/sprites";

type Ctx = CanvasRenderingContext2D;

export type Theme = {
  /** Nền trong sân và ngoài hàng rào. */
  ground: string;
  outside: string;
  /** Hai màu xen kẽ của hàng rào. */
  fence: [string, string];
  fenceEdge: string;
  shadow: string;
  food: string[];
  glow: boolean;
};

export const THEMES: Record<Field, Theme> = {
  meadow: {
    ground: "#9ad36a",
    outside: "#4f8f45",
    fence: ["#f4e3c1", "#c98d4e"],
    fenceEdge: "#7a4a22",
    shadow: "#2c5a2a40",
    food: ["#e8463c", "#ff9a2e", "#ffd83d", "#ffffff", "#ff7fb0", "#7a5be0", "#2f8fe0", "#c43d8a"],
    glow: false,
  },
  night: {
    ground: "#141a3a",
    outside: "#080a1c",
    fence: ["#ff4fa3", "#7df0ff"],
    fenceEdge: "#3b1450",
    shadow: "#00000059",
    food: ["#ff5d6c", "#ffb03a", "#fff06a", "#7dff9b", "#5fe3ff", "#8f8bff", "#ff7ce5", "#ffffff"],
    glow: true,
  },
  candy: {
    ground: "#ffd9e6",
    outside: "#f2a3c0",
    fence: ["#ffffff", "#e8324f"],
    fenceEdge: "#a81f3a",
    shadow: "#a8406040",
    food: ["#e8324f", "#ff8a1f", "#f5c400", "#22b573", "#1e9be0", "#6a4be0", "#d63aa8", "#7b4a2b"],
    glow: false,
  },
};

export const TILE = 480;

/** Mảnh nền lặp lại vô tận: hoa cỏ, ô lục giác phát sáng, hoặc cốm rắc. */
export function groundTile(field: Field, scale: number): HTMLCanvasElement {
  const rng = seededRng(field.length * 17);
  /** Vật nằm sát mép được vẽ cả sang mảnh bên cạnh, để chỗ nối không bị cắt. */
  const scatter = (ctx: Ctx, count: number, draw: (index: number) => void) => {
    for (let i = 0; i < count; i++) {
      const [x, y, turn] = [rng() * TILE, rng() * TILE, rng() * Math.PI];
      for (const dx of [-TILE, 0, TILE]) {
        for (const dy of [-TILE, 0, TILE]) {
          if (Math.abs(x + dx - TILE / 2) > TILE || Math.abs(y + dy - TILE / 2) > TILE) continue;
          ctx.save();
          ctx.translate(x + dx, y + dy);
          ctx.rotate(field === "meadow" ? 0 : turn);
          draw(i);
          ctx.restore();
        }
      }
    }
  };
  return makeCanvas(TILE, TILE, scale, (ctx) => {
    ctx.fillStyle = THEMES[field].ground;
    ctx.fillRect(0, 0, TILE, TILE);
    ctx.lineCap = "round";
    if (field === "meadow") {
      scatter(ctx, 7, () => disc(ctx, 0, 0, 58, "#8fca60", 34));
      ctx.lineWidth = 3;
      scatter(ctx, 26, (i) => {
        ctx.strokeStyle = i % 3 ? "#7dba51" : "#b4e385";
        ctx.beginPath();
        for (const lean of [-6, 0, 6]) {
          ctx.moveTo(lean * 0.5, 0);
          ctx.quadraticCurveTo(lean * 0.6, -7, lean * 1.3, -12);
        }
        ctx.stroke();
      });
      scatter(ctx, 9, (i) => {
        const petal = ["#ffffff", "#ffe27a", "#ffc1dc"][i % 3]!;
        for (let p = 0; p < 5; p++) {
          const turn = (p / 5) * Math.PI * 2;
          disc(ctx, Math.cos(turn) * 4.5, Math.sin(turn) * 4.5, 3.6, petal);
        }
        disc(ctx, 0, 0, 2.8, "#f2a51f");
      });
    } else if (field === "night") {
      ctx.strokeStyle = "#232c5c";
      ctx.lineWidth = 2;
      // Lục giác bề ngang 80, bốn hàng vừa khít một mảnh sau khi ép nhẹ chiều cao.
      const [w, h] = [80, 60];
      for (let row = -1; row <= TILE / h; row++) {
        for (let col = -1; col <= TILE / w; col++) {
          const [x, y] = [col * w + (row & 1 ? w / 2 : 0), row * h];
          ctx.beginPath();
          ctx.moveTo(x, y + 20);
          ctx.lineTo(x + w / 2, y);
          ctx.lineTo(x + w, y + 20);
          ctx.moveTo(x, y + 20);
          ctx.lineTo(x, y + h);
          ctx.stroke();
        }
      }
      scatter(ctx, 16, (i) => disc(ctx, 0, 0, i % 4 ? 1.6 : 2.8, i % 2 ? "#4b5cae" : "#7a4fae"));
    } else {
      ctx.fillStyle = "#ffe4ed";
      for (let x = -TILE; x < TILE * 2; x += 120) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 60, 0);
        ctx.lineTo(x + 60 - TILE, TILE);
        ctx.lineTo(x - TILE, TILE);
        ctx.fill();
      }
      ctx.lineWidth = 6;
      const sprinkles = ["#ff8fb3", "#ffffff", "#ffc46b", "#9fdcf5", "#b9e8b0"];
      scatter(ctx, 34, (i) => {
        ctx.strokeStyle = sprinkles[i % sprinkles.length]!;
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
      });
    }
  });
}

export const FOOD_SIZE = 48;
/** Viên mồi vẽ sẵn ở cỡ lớn, lúc dùng thì thu lại. */
export function foodSprite(color: string, glow: boolean, scale: number): HTMLCanvasElement {
  return makeCanvas(FOOD_SIZE, FOOD_SIZE, scale, (ctx) => {
    const mid = FOOD_SIZE / 2;
    if (glow) {
      const halo = ctx.createRadialGradient(mid, mid, 4, mid, mid, mid);
      halo.addColorStop(0, color);
      halo.addColorStop(1, `${color}00`);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, FOOD_SIZE, FOOD_SIZE);
      ctx.globalAlpha = 1;
      disc(ctx, mid, mid, 11, color);
      disc(ctx, mid, mid, 6, "#ffffffb0");
      return;
    }
    disc(ctx, mid, mid + 2.5, 14, "#00000033");
    disc(ctx, mid, mid, 14, "#2b1a2659");
    disc(ctx, mid, mid, 12.4, color);
    disc(ctx, mid - 4, mid - 4.5, 4, "#ffffffb8");
  });
}

export const ITEM_LOOKS: Record<ItemKind, { icon: string; color: string }> = {
  magnet: { icon: "🧲", color: "#ff6b57" },
  ghost: { icon: "👻", color: "#8f7bff" },
  feast: { icon: "🍯", color: "#ffb01f" },
  apple: { icon: "🍎", color: "#3cc46a" },
};
export const ITEM_SIZE = 72;
export function itemSprites(scale: number): Record<ItemKind, HTMLCanvasElement> {
  const draw = (kind: ItemKind) =>
    makeCanvas(ITEM_SIZE, ITEM_SIZE, scale, (ctx) => {
      const { icon, color } = ITEM_LOOKS[kind];
      const mid = ITEM_SIZE / 2;
      disc(ctx, mid, mid + 3, 29, "#00000038");
      disc(ctx, mid, mid, 29, "#ffffff");
      disc(ctx, mid, mid, 25, color);
      disc(ctx, mid - 9, mid - 11, 6, "#ffffff66");
      ctx.font = "30px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#000";
      ctx.fillText(icon, mid, mid + 2);
    });
  return Object.fromEntries(ITEM_KINDS.map((kind) => [kind, draw(kind)])) as Record<
    ItemKind,
    HTMLCanvasElement
  >;
}
