import type { FighterId } from "@/games/brawl/moves";
import { disc, line } from "../bomber/sprites";

type Ctx = CanvasRenderingContext2D;
export type Mood = "calm" | "fierce" | "hurt" | "dizzy";
export const INK = "#1b1230";

/** Tô một hình rồi viền mực quanh nó. */
export function inked(ctx: Ctx, path: string | Path2D, fill: string, width = 3): void {
  const shape = typeof path === "string" ? new Path2D(path) : path;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = width * 2;
  ctx.stroke(shape);
  ctx.fillStyle = fill;
  ctx.fill(shape);
}
const flat = (ctx: Ctx, path: string, fill: string) => {
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(path));
};

function eye(ctx: Ctx, x: number, y: number, mood: Mood, iris: string, size = 1): void {
  if (mood === "hurt") {
    line(ctx, [x - 4, y - 4, x + 3, y, x - 4, y + 4], 2.6, INK);
    return;
  }
  if (mood === "dizzy") {
    line(ctx, [x - 4, y - 4, x + 4, y + 4], 2.6, INK);
    line(ctx, [x + 4, y - 4, x - 4, y + 4], 2.6, INK);
    return;
  }
  disc(ctx, x, y, 5 * size, INK, 6.2 * size);
  disc(ctx, x, y, 3.8 * size, "#ffffff", 5 * size);
  disc(ctx, x + 1.4 * size, y + 0.4, 2.5 * size, iris, 3.6 * size);
  disc(ctx, x + 1.6 * size, y + 0.4, 1.3 * size, INK, 2 * size);
  // Mày nhíu lại.
  const drop = mood === "fierce" ? 3.4 : 1.6;
  line(ctx, [x - 6 * size, y - 7.5 * size, x + 5 * size, y - 7.5 * size + drop], 3.4, INK);
}

type Head = (ctx: Ctx, mood: Mood) => void;

/** Đầu vẽ quanh gốc toạ độ, bán kính chừng 26, mặt quay sang phải. */
export const HEADS: Record<FighterId, Head> = {
  tiger(ctx, mood) {
    inked(ctx, "M-21-14C-27-33-10-36-5-24Z", "#f08a24");
    inked(ctx, "M7-24C13-37 28-29 20-13Z", "#f08a24");
    flat(ctx, "M-18-17C-21-28-12-30-9-23Z", "#ffd9c2");
    flat(ctx, "M11-23C15-31 23-27 18-16Z", "#ffd9c2");
    inked(
      ctx,
      "M-27 2C-28-18-14-27 1-27 18-27 28-16 28 0 28 9 24 15 20 20 12 27-8 28-17 21-23 16-27 10-27 2Z",
      "#f5952e",
    );
    // Lông má và mõm trắng.
    flat(ctx, "M-27 5C-20 8-14 10-9 17L-13 23C-22 19-27 13-27 5Z", "#fff6e8");
    flat(ctx, "M3 9C6 3 27 2 28 6 28 15 22 24 10 25 2 25-1 15 3 9Z", "#fff6e8");
    flat(ctx, "M4-20C10-23 18-20 20-14 15-16 9-16 4-14Z", "#fff6e8");
    for (const stripe of [
      "M-6-27-2-15 0-27Z",
      "M5-27 6-17 11-26Z",
      "M-27-6-15-4-26 1Z",
      "M-24-15-13-11-19-20Z",
    ]) {
      flat(ctx, stripe, INK);
    }
    eye(ctx, 1, -3, mood, "#f2b705", 1.06);
    eye(ctx, 18, -3, mood, "#f2b705", 0.94);
    flat(ctx, "M14 5H25C25 10 21 12 19 12 17 12 14 9 14 5Z", "#e2556b");
    if (mood === "fierce" || mood === "hurt") {
      flat(ctx, "M7 14C14 17 21 16 25 13 25 21 19 25 14 25 9 24 7 19 7 14Z", "#7a1626");
      flat(ctx, "M9 14.500 12 21 14.500 15.800Z", "#ffffff");
      flat(ctx, "M19 15.500 22 21 24 13.700Z", "#ffffff");
    } else line(ctx, [8, 15, 14, 18, 19, 13, 25, 15], 2.4, INK);
    line(ctx, [-3, 12, -13, 10], 1.6, "#ffffff");
  },

  monkey(ctx, mood) {
    disc(ctx, -21, 2, 13, INK);
    disc(ctx, -21, 2, 10, "#8a4f2c");
    disc(ctx, -20, 3, 5.5, "#f7c9a0");
    inked(
      ctx,
      "M-25-2C-26-20-14-29-4-29L-6-37 4-31 11-36 11-28C22-24 27-14 26-1 26 15 14 25 1 25-14 25-25 15-25-2Z",
      "#8a4f2c",
    );
    // Mặt hồng hình trái tim.
    flat(
      ctx,
      "M4-11C-1-18-13-15-12-4-11 2-9 3-9 10-8 20 1 24 10 24 21 23 27 15 26 5 26 0 26-4 25-8 22-16 9-18 4-11Z",
      "#f9d3ac",
    );
    eye(ctx, -1, -2, mood, "#6b3a16");
    eye(ctx, 17, -2, mood, "#6b3a16", 0.94);
    disc(ctx, 13, 7, 1.5, INK, 2);
    disc(ctx, 19, 7, 1.5, INK, 2);
    if (mood === "fierce" || mood === "hurt") {
      flat(ctx, "M3 13C10 15 19 15 24 12 24 20 17 22 12 22 6 22 3 18 3 13Z", "#7a1626");
      flat(
        ctx,
        "M4 13.400C10 15.200 18 15 23.500 12.500L22.500 15.500C17 17.500 9 17.500 5 16.200Z",
        "#ffffff",
      );
    } else line(ctx, [4, 14, 11, 17, 20, 15, 23, 12], 2.4, INK);
    // Vòng kim cô.
    inked(ctx, "M-25-13C-10-21 12-22 26-13L25-7C11-15-9-14-24-6Z", "#ffc928", 2);
    disc(ctx, 11, -20, 6.5, INK);
    disc(ctx, 11, -20, 4.3, "#e5383b");
  },

  crane(ctx, mood) {
    // Mào lông sau gáy bay ngược.
    inked(
      ctx,
      "M-15-9C-27-15-36-12-41-5-32-7-27-3-25 1-33 1-38 5-40 12-31 6-20 8-13 8Z",
      "#27304a",
      2.6,
    );
    inked(ctx, "M20-4C30-6 47 0 57 9 44 13 29 14 18 11Z", "#f7b733");
    flat(ctx, "M19 5C31 4 45 7 57 9 44 13 29 14 18 11Z", "#d98b16");
    inked(
      ctx,
      "M-21 0C-21-15-11-23 2-23 16-23 24-13 24 0 24 13 14 22 1 22-12 22-21 13-21 0Z",
      "#ffffff",
    );
    flat(ctx, "M-21 2C-14 6-9 13-10 20-17 17-21 11-21 2Z", "#cfdcec");
    inked(ctx, "M-15-15C-11-28 13-29 18-13 9-18-5-18-15-15Z", "#e5262f", 2.6);
    eye(ctx, 9, -2, mood, "#1b9aa6", 1.15);
    line(ctx, [14, 3, 19, 3], 2, "#e5262f");
    if (mood === "fierce") line(ctx, [20, 6, 34, 6.5, 50, 9], 2.2, INK);
    if (mood === "hurt") flat(ctx, "M22 5C32 4 44 7 50 9 40 10 28 10 22 9Z", "#7a1626");
  },

  dragon(ctx, mood) {
    // Bờm lửa sau đầu.
    inked(ctx, "M-6-24-18-34-19-23-33-25-27-13-40-9-28-1-39 8-26 9-30 21-14 18-4 10Z", "#e8452c");
    flat(ctx, "M-8-18-16-26-17-18-26-18-21-9-30-6-20 0-27 6-17 8Z", "#ff9a3d");
    // Sừng.
    inked(ctx, "M-9-20C-13-31-22-38-31-39-26-33-23-26-19-15Z", "#ffd75e", 2.6);
    inked(ctx, "M6-23C5-33-1-41-9-44-6-36-5-30-5-21Z", "#ffd75e", 2.6);
    inked(
      ctx,
      "M-22-2C-23-18-12-26 1-26 13-26 19-19 22-10 32-11 39-6 39 2 39 7 37 11 32 13 30 21 20 25 7 25-10 25-21 14-22-2Z",
      "#35a35b",
    );
    flat(
      ctx,
      "M10 13C18 15 27 15 32 13 30 21 20 25 7 25 1 25-4 23-9 20-2 21 7 20 10 13Z",
      "#c8eeb0",
    );
    flat(ctx, "M-20-7C-12-7-8-3-7 3-13 0-18 1-21 4Z", "#24804a");
    disc(ctx, 33, -6, 4.2, "#24804a");
    disc(ctx, 34, -5, 1.7, INK);
    eye(ctx, 0, -7, mood, "#ff8a1f", 1.1);
    eye(ctx, 16, -9, mood, "#ff8a1f", 0.9);
    if (mood === "fierce" || mood === "hurt") {
      flat(ctx, "M8 7C18 9 30 8 37 4 36 15 26 20 17 19 10 18 7 13 8 7Z", "#7a1626");
      flat(ctx, "M11 7.500 14 14 17 8.500Z", "#ffffff");
      flat(ctx, "M28 7.500 31 13 34 6Z", "#ffffff");
    } else {
      line(ctx, [7, 8, 18, 11, 30, 9, 37, 5], 2.4, INK);
      flat(ctx, "M28 9.500 30.500 14 33 8Z", "#ffffff");
    }
    // Râu.
    ctx.strokeStyle = "#ffd75e";
    ctx.lineWidth = 2.6;
    ctx.stroke(new Path2D("M35 1C45 1 47 9 42 15M30 2C40 8 40 16 33 21"));
  },
};
