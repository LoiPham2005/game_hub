import type { FighterId } from "@/games/brawl/moves";
import { disc, line } from "../bomber/sprites";
import { HEADS, INK, inked, type Mood } from "./heads";
import type { Joints, Point } from "./poses";

type Ctx = CanvasRenderingContext2D;
export type Look = {
  fur: string;
  furShade: string;
  suit: string;
  suitShade: string;
  trim: string;
  belt: string;
  shoe: string;
  /** Màu của vệt đòn và hào quang. */
  glow: string;
};

const BASE: Record<FighterId, Look> = {
  dragon: {
    fur: "#35a35b",
    furShade: "#24804a",
    suit: "#2b4fb8",
    suitShade: "#1e3888",
    trim: "#ffd75e",
    belt: "#e8452c",
    shoe: "#22264a",
    glow: "#ff7a1f",
  },
  tiger: {
    fur: "#f5952e",
    furShade: "#c96f16",
    suit: "#f8f2e6",
    suitShade: "#d3c8b8",
    trim: "#2a2540",
    belt: "#2a2540",
    shoe: "#2a2540",
    glow: "#ffd23e",
  },
  monkey: {
    fur: "#8a4f2c",
    furShade: "#653618",
    suit: "#ffc928",
    suitShade: "#d99b12",
    trim: "#c7202e",
    belt: "#c7202e",
    shoe: "#3b1d3f",
    glow: "#ff4d5e",
  },
  crane: {
    fur: "#ffffff",
    furShade: "#cfdcec",
    suit: "#159aa8",
    suitShade: "#0d6f7c",
    trim: "#ffffff",
    belt: "#e5262f",
    shoe: "#27304a",
    glow: "#7af0ff",
  },
};
/** Hai người chọn trùng võ sĩ thì ghế sau mặc bộ khác. */
const SECOND_SUIT: Record<FighterId, Partial<Look>> = {
  dragon: { suit: "#8d2350", suitShade: "#651538", belt: "#ffd75e" },
  tiger: { suit: "#454b63", suitShade: "#30354a", trim: "#ffd23e", belt: "#e8452c" },
  monkey: { suit: "#7b4bd6", suitShade: "#58329f", trim: "#ffc928", belt: "#ffc928" },
  crane: { suit: "#ef6a9b", suitShade: "#c1467a", belt: "#27304a" },
};
export const lookOf = (id: FighterId, isSecond: boolean): Look => ({
  ...BASE[id],
  ...(isSecond ? SECOND_SUIT[id] : {}),
});

const flatten = (points: readonly Point[]) => points.flatMap(([x, y]) => [x, y]);

function limb(
  ctx: Ctx,
  [a, b, c]: readonly [Point, Point, Point],
  upper: [number, string],
  lower: [number, string],
): void {
  line(ctx, flatten([b, c]), lower[0] + 6, INK);
  line(ctx, flatten([a, b]), upper[0] + 6, INK);
  line(ctx, flatten([b, c]), lower[0], lower[1]);
  line(ctx, flatten([a, b]), upper[0], upper[1]);
}

function fist(ctx: Ctx, [, elbow, [x, y]]: Joints["armF"], fill: string, wrap: string): void {
  const [dx, dy] = [x - elbow[0], y - elbow[1]];
  const far = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / far, dy / far];
  // Băng quấn cổ tay.
  line(ctx, [x - ux * 9, y - uy * 9, x - ux * 4, y - uy * 4], 13, wrap);
  disc(ctx, x + ux * 3, y + uy * 3, 11.5, INK);
  disc(ctx, x + ux * 3, y + uy * 3, 8.6, fill);
  line(
    ctx,
    [x + ux * 7 - uy * 4, y + uy * 7 + ux * 4, x + ux * 7 + uy * 3, y + uy * 7 - ux * 3],
    1.6,
    INK,
  );
}

function shoe(ctx: Ctx, [, knee, [x, y]]: Joints["legF"], fill: string): void {
  const angle = Math.atan2(y - knee[1], x - knee[0]) - Math.PI / 2;
  // Bàn chân đang ở sát sàn thì đặt phẳng.
  const isPlanted = y > -FLAT_AT && Math.abs(angle) < 1.25;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(isPlanted ? 0 : angle);
  inked(ctx, "M-9-8H5C13-6 19-1 19 6V8H-9Z", fill, 2.8);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-9, 4.6, 28, 3.6);
  ctx.restore();
}
const FLAT_AT = 16;

function tail(ctx: Ctx, id: FighterId, [x, y]: Point, look: Look, time: number): void {
  if (id === "crane") {
    const sway = Math.sin(time / 260) * 3;
    ctx.save();
    ctx.translate(x - 8, y - 2);
    for (const [i, fill] of ["#ffffff", "#27304a", "#27304a"].entries()) {
      ctx.save();
      ctx.rotate(((i - 1) * 17 + sway) * (Math.PI / 180));
      inked(ctx, "M2-6C-14-10-30-5-38 4-26 8-10 8 2 6Z", fill, 2.4);
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  const sway = Math.sin(time / 210) * 9;
  const path = new Path2D();
  path.moveTo(x - 6, y - 2);
  if (id === "monkey")
    path.bezierCurveTo(x - 38, y + 14, x - 52, y - 20 + sway, x - 34, y - 42 + sway);
  else path.bezierCurveTo(x - 24, y + 24, x - 48, y + 14, x - 54, y - 14 + sway);
  const width = id === "dragon" ? 13 : 9;
  ctx.lineCap = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 6;
  ctx.stroke(path);
  ctx.strokeStyle = look.fur;
  ctx.lineWidth = width;
  ctx.stroke(path);
  if (id === "tiger") {
    ctx.save();
    ctx.setLineDash([5, 9]);
    ctx.lineCap = "butt";
    ctx.strokeStyle = INK;
    ctx.stroke(path);
    ctx.restore();
  }
  if (id === "dragon") {
    ctx.save();
    ctx.translate(x - 54, y - 16 + sway);
    inked(ctx, "M-6 6C-16-4-12-14-15-22-6-18 2-20 8-26 12-12 8 0 5 6Z", "#e8452c", 2.6);
    ctx.restore();
  }
}

/** Hai dải thắt lưng bay ngược chiều người đang lao. */
function sash(ctx: Ctx, [x, y]: Point, color: string, drift: number, time: number): void {
  for (const [length, phase] of [
    [30, 0],
    [24, 1.3],
  ] as const) {
    const flap = Math.sin(time / 130 + phase) * 4;
    const back = Math.max(-1, Math.min(1, drift)) * length;
    const path = new Path2D();
    path.moveTo(x - 8, y - 2);
    path.quadraticCurveTo(
      x - 12 - back * 0.5,
      y + 12,
      x - 12 - back,
      y + length * 0.86 - Math.abs(back) * 0.6 + flap,
    );
    ctx.lineCap = "round";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.stroke(path);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.stroke(path);
  }
}

export type Dress = {
  id: FighterId;
  look: Look;
  mood: Mood;
  /** Vận tốc ngang so với hướng mặt, để thắt lưng bay. */
  drift: number;
  time: number;
};

/** Vẽ một võ sĩ quay mặt sang phải, gốc toạ độ ở dưới chân. */
export function drawBody(ctx: Ctx, joints: Joints, { id, look, mood, drift, time }: Dress): void {
  const { hip, neck, head, armB, armF, legB, legF } = joints;
  tail(ctx, id, hip, look, time);
  // Tay chân phía xa tối hơn một chút.
  limb(ctx, armB, [15, look.suitShade], [12, look.furShade]);
  fist(ctx, armB, look.furShade, look.trim);
  limb(ctx, legB, [21, look.suitShade], [17, look.suitShade]);
  shoe(ctx, legB, look.shoe);

  const crane = id === "crane";
  if (crane) {
    line(ctx, flatten([neck, head]), 19, INK);
    line(ctx, flatten([neck, head]), 13, "#27304a");
  }
  ctx.save();
  ctx.translate(...hip);
  ctx.rotate(joints.bodyTurn);
  inked(
    ctx,
    "M-13 6C-15-10-22-26-19-42-13-50 13-50 19-42 21-28 15-10 14 6 6 11-6 11-13 6Z",
    look.suit,
    3,
  );
  ctx.fillStyle = look.suitShade;
  ctx.fill(new Path2D("M-13 6C-15-10-22-26-19-42L-13-46C-14-28-8-10-5 9Z"));
  // Vạt áo chéo.
  ctx.fillStyle = look.fur;
  ctx.fill(new Path2D("M-3-48 13-47 7-28Z"));
  line(ctx, [-6, -47, 7, -27, 14, -46], 4, look.trim);
  line(ctx, [7, -27, 5, -6], 3, look.trim);
  line(ctx, [-13, -1, 14, -1], 13, INK);
  line(ctx, [-13, -1, 14, -1], 7.5, look.belt);
  ctx.restore();
  sash(ctx, hip, look.belt, drift, time);

  limb(ctx, legF, [22, look.suit], [18, look.suit]);
  shoe(ctx, legF, look.shoe);

  const drawHead = () => {
    ctx.save();
    ctx.translate(...head);
    ctx.rotate(joints.headTurn);
    if (crane) ctx.scale(0.92, 0.92);
    HEADS[id](ctx, mood);
    ctx.restore();
  };
  // Tay giơ cao thì nằm sau đầu, không che mặt.
  const isRaised = armF[2][1] < head[1] - 18;
  if (!isRaised) drawHead();
  limb(ctx, armF, [16, look.suit], [12.5, look.fur]);
  fist(ctx, armF, look.fur, look.trim);
  if (isRaised) drawHead();
}
