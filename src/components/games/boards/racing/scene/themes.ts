import type { TrackId } from "@/games/racing/tracks";

/** Màu và ánh sáng của từng đường đua. Mọi thứ trong cảnh vẽ bằng code, không có tệp hình nào. */
export type Theme = {
  sky: { top: string; middle: string; horizon: string };
  fog: { color: string; near: number; far: number };
  sun: { color: string; power: number; direction: [number, number, number] };
  ambient: { sky: string; ground: string; power: number };
  road: { base: string; line: string; speckle: string };
  kerb: [string, string];
  shoulder: string;
  barrier: [string, string];
  ground: { low: string; middle: string; high: string };
  isNight: boolean;
};

export const THEMES: Record<TrackId, Theme> = {
  bay: {
    sky: { top: "#1d78d6", middle: "#6fc0f5", horizon: "#e6f6ff" },
    fog: { color: "#cfeaf8", near: 130, far: 620 },
    sun: { color: "#fff1d0", power: 3.1, direction: [0.55, 0.75, -0.35] },
    ambient: { sky: "#cfeaff", ground: "#c8b88a", power: 1.5 },
    road: { base: "#5b606c", line: "#ffffff", speckle: "#676d7a" },
    kerb: ["#e23b2e", "#ffffff"],
    shoulder: "#ecd9a0",
    barrier: ["#ffffff", "#1f7fd0"],
    ground: { low: "#f1dda4", middle: "#8ccb52", high: "#5fa83c" },
    isNight: false,
  },
  highland: {
    sky: { top: "#4b5fb5", middle: "#f19a86", horizon: "#ffe0a6" },
    fog: { color: "#f7c79c", near: 90, far: 520 },
    sun: { color: "#ffc27a", power: 3.3, direction: [-0.72, 0.42, 0.42] },
    ambient: { sky: "#ffd9d0", ground: "#b3a472", power: 2.1 },
    road: { base: "#6f6a78", line: "#fff3d6", speckle: "#766a71" },
    kerb: ["#c9455f", "#fff3e2"],
    shoulder: "#93b355",
    barrier: ["#9a6a43", "#7d5232"],
    ground: { low: "#a3c957", middle: "#82b54e", high: "#5f9850" },
    isNight: false,
  },
  city: {
    sky: { top: "#070b26", middle: "#1f2560", horizon: "#7a3f8c" },
    fog: { color: "#33265f", near: 90, far: 480 },
    sun: { color: "#9db4ff", power: 1.9, direction: [0.4, 0.8, 0.3] },
    ambient: { sky: "#8c93ff", ground: "#7a4f94", power: 2.9 },
    road: { base: "#4c4f69", line: "#ffe27a", speckle: "#585b78" },
    kerb: ["#ff3d8b", "#35e0ff"],
    shoulder: "#686c92",
    barrier: ["#343a74", "#35e0ff"],
    ground: { low: "#454878", middle: "#454878", high: "#454878" },
    isNight: true,
  },
};
