import type { MapId } from "@/games/artillery/maps";

export type Theme = {
  sky: readonly string[];
  /** Đất từ mặt xuống sâu. */
  soil: readonly string[];
  strata: string;
  strataLight: string;
  pebble: string;
  turf: string;
  turfLight: string;
  turfDark: string;
  outline: string;
  scorch: string;
  chips: readonly string[];
  water: readonly string[];
  foam: string;
  dust: string;
  /** Thứ bay theo gió: lá lúa, cánh hoa, bụi sao. */
  drift: readonly string[];
  cloud: string;
};

export const THEMES: Record<MapId, Theme> = {
  terrace: {
    sky: ["#3f8fc9", "#8cc6de", "#fbd9a0", "#ffbf73"],
    soil: ["#b9723a", "#8f4f2a", "#5c2f20", "#3a1d18"],
    strata: "rgb(70 32 18 / 0.32)",
    strataLight: "rgb(255 205 130 / 0.2)",
    pebble: "rgb(255 214 150 / 0.28)",
    turf: "#d9a92b",
    turfLight: "#ffe06a",
    turfDark: "#7f9a2c",
    outline: "#3a1d18",
    scorch: "rgb(38 16 10 / 0.6)",
    chips: ["#b9723a", "#8f4f2a", "#e0b04a", "#6b3a22"],
    water: ["rgb(86 178 190 / 0.82)", "rgb(22 86 116 / 0.96)"],
    foam: "#e9fbf5",
    dust: "#e8c48c",
    drift: ["#ffe06a", "#f2a93b", "#b7cf4a"],
    cloud: "rgb(255 244 222 / 0.85)",
  },
  islands: {
    sky: ["#1583cf", "#4fb9ea", "#b5ecf7", "#e9fbf4"],
    soil: ["#a88a6a", "#7d6a5c", "#5a5058", "#3c3848"],
    strata: "rgb(44 36 52 / 0.3)",
    strataLight: "rgb(255 240 214 / 0.2)",
    pebble: "rgb(255 246 224 / 0.26)",
    turf: "#4fae3f",
    turfLight: "#a6e45c",
    turfDark: "#2b7a3d",
    outline: "#2c2a3c",
    scorch: "rgb(30 22 34 / 0.6)",
    chips: ["#a88a6a", "#7d6a5c", "#4fae3f", "#5a5058"],
    water: ["rgb(48 196 208 / 0.84)", "rgb(8 92 140 / 0.97)"],
    foam: "#f4fffb",
    dust: "#e6dcc8",
    drift: ["#ffffff", "#ffc2d6", "#ff8fb3"],
    cloud: "rgb(255 255 255 / 0.92)",
  },
  moon: {
    sky: ["#0a0a26", "#1b1550", "#43277a", "#7b3f91"],
    soil: ["#a9a3d6", "#7a72b4", "#4b4488", "#2a2459"],
    strata: "rgb(38 30 92 / 0.34)",
    strataLight: "rgb(232 226 255 / 0.18)",
    pebble: "rgb(240 236 255 / 0.26)",
    turf: "#d8d2f7",
    turfLight: "#ffffff",
    turfDark: "#8f88c8",
    outline: "#211b4c",
    scorch: "rgb(28 14 60 / 0.6)",
    chips: ["#a9a3d6", "#7a72b4", "#e4defc", "#5a4fa0"],
    water: ["rgb(232 92 190 / 0.66)", "rgb(92 26 140 / 0.94)"],
    foam: "#ffd1f3",
    dust: "#cfc8f2",
    drift: ["#fff3b0", "#c9f0ff", "#ffc9f2"],
    cloud: "rgb(190 160 255 / 0.16)",
  },
};
