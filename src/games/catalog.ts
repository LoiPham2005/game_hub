import { DECK_PRESETS } from "./werewolf/roles";

/** Thông tin game an toàn cho trình duyệt — không kéo theo luật và bot vào bundle. */
export const GAME_IDS = [
  "caro",
  "ludo",
  "tienlen",
  "chess",
  "xiangqi",
  "billiards",
  "werewolf",
  "bomber",
  "tycoon",
  "racing",
  "artillery",
  "colorcards",
  "snake",
  "brawl",
  "loto",
  "baucua",
  "claypot",
  "football",
  "badminton",
  "shootout",
  "tanks",
  "zombie",
  "prophunt",
  "fishing",
  "archery",
  "blocks",
] as const;
export type GameId = (typeof GAME_IDS)[number];

export type GameOptionField = {
  key: string;
  values: readonly (string | number)[];
  defaultValue: string | number;
};

export type GameInfo = {
  id: GameId;
  minPlayers: number;
  maxPlayers: number;
  /** Số người chọn sẵn ở sảnh và khi ghép nhanh; không ghi thì lấy tối đa. */
  defaultPlayers?: number;
  /** Kết quả tính theo phe, không xếp hạng từng người. */
  party?: boolean;
  /** Cả phòng cùng một phe nếu là true hoặc khớp tuỳ chọn. Cùng thắng (hạng 1) hoặc cùng thua (hạng 2). */
  coopWhen?: true | { key: string; value: string };
  /** Bàn tự vẽ người chơi nên lúc đang chơi không cần danh sách ghế. */
  ownSeats?: boolean;
  minutes: number;
  options: readonly GameOptionField[];
};

export const GAME_CATALOG: Record<GameId, GameInfo> = {
  caro: {
    id: "caro",
    minPlayers: 2,
    maxPlayers: 2,
    minutes: 5,
    options: [{ key: "rule", values: ["free", "blocked"], defaultValue: "free" }],
  },
  ludo: {
    id: "ludo",
    minPlayers: 2,
    maxPlayers: 4,
    minutes: 15,
    options: [
      { key: "pieceCount", values: [2, 4], defaultValue: 2 },
      { key: "luck", values: ["classic", "lucky"], defaultValue: "classic" },
    ],
  },
  tienlen: { id: "tienlen", minPlayers: 2, maxPlayers: 4, ownSeats: true, minutes: 5, options: [] },
  chess: { id: "chess", minPlayers: 2, maxPlayers: 2, minutes: 20, options: [] },
  xiangqi: { id: "xiangqi", minPlayers: 2, maxPlayers: 2, minutes: 20, options: [] },
  billiards: { id: "billiards", minPlayers: 2, maxPlayers: 2, minutes: 10, options: [] },
  werewolf: {
    id: "werewolf",
    minPlayers: 5,
    maxPlayers: 12,
    defaultPlayers: 8,
    party: true,
    ownSeats: true,
    minutes: 15,
    options: [
      { key: "roles", values: DECK_PRESETS, defaultValue: "balanced" },
      { key: "discussSeconds", values: [45, 90, 180], defaultValue: 90 },
    ],
  },
  bomber: {
    id: "bomber",
    minPlayers: 2,
    maxPlayers: 4,
    ownSeats: true,
    minutes: 3,
    options: [{ key: "arena", values: ["garden", "snow", "volcano"], defaultValue: "garden" }],
  },
  tycoon: {
    id: "tycoon",
    minPlayers: 2,
    maxPlayers: 4,
    ownSeats: true,
    minutes: 16,
    options: [],
  },
  racing: {
    id: "racing",
    minPlayers: 2,
    maxPlayers: 6,
    ownSeats: true,
    minutes: 2,
    options: [{ key: "track", values: ["bay", "highland", "city"], defaultValue: "bay" }],
  },
  artillery: {
    id: "artillery",
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 2,
    ownSeats: true,
    minutes: 5,
    options: [{ key: "map", values: ["terrace", "islands", "moon"], defaultValue: "terrace" }],
  },
  colorcards: {
    id: "colorcards",
    minPlayers: 2,
    maxPlayers: 6,
    defaultPlayers: 4,
    ownSeats: true,
    minutes: 4,
    options: [{ key: "cardMode", values: ["classic", "chaos"], defaultValue: "classic" }],
  },
  snake: {
    id: "snake",
    minPlayers: 2,
    maxPlayers: 8,
    defaultPlayers: 8,
    ownSeats: true,
    minutes: 3,
    options: [
      { key: "seconds", values: [120, 180, 300], defaultValue: 180 },
      { key: "field", values: ["meadow", "night", "candy"], defaultValue: "meadow" },
    ],
  },
  brawl: {
    id: "brawl",
    minPlayers: 2,
    maxPlayers: 2,
    ownSeats: true,
    minutes: 3,
    options: [
      { key: "wins", values: [1, 2], defaultValue: 2 },
      { key: "stage", values: ["temple", "rooftop", "bamboo"], defaultValue: "temple" },
    ],
  },
  loto: {
    id: "loto",
    minPlayers: 2,
    maxPlayers: 12,
    defaultPlayers: 6,
    ownSeats: true,
    minutes: 5,
    options: [
      { key: "speed", values: ["slow", "normal", "fast"], defaultValue: "normal" },
      { key: "goal", values: [1, 2], defaultValue: 1 },
      { key: "hint", values: ["on", "off"], defaultValue: "on" },
    ],
  },
  baucua: {
    id: "baucua",
    minPlayers: 2,
    maxPlayers: 8,
    defaultPlayers: 5,
    ownSeats: true,
    minutes: 4,
    options: [{ key: "rounds", values: [6, 10, 15], defaultValue: 10 }],
  },
  claypot: {
    id: "claypot",
    minPlayers: 2,
    maxPlayers: 8,
    defaultPlayers: 5,
    ownSeats: true,
    minutes: 4,
    options: [{ key: "laps", values: [1, 2, 3], defaultValue: 2 }],
  },
  football: {
    id: "football",
    minPlayers: 2,
    maxPlayers: 8,
    defaultPlayers: 2,
    party: true,
    ownSeats: true,
    minutes: 5,
    options: [
      { key: "pitch", values: ["stadium", "street", "beach"], defaultValue: "stadium" },
      { key: "minutes", values: [2, 3, 5], defaultValue: 3 },
    ],
  },
  badminton: {
    id: "badminton",
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 2,
    party: true,
    ownSeats: true,
    minutes: 5,
    options: [
      { key: "venue", values: ["arena", "park", "rooftop"], defaultValue: "arena" },
      { key: "points", values: [5, 11, 15], defaultValue: 11 },
    ],
  },
  shootout: {
    id: "shootout",
    minPlayers: 2,
    maxPlayers: 8,
    defaultPlayers: 6,
    party: true,
    ownSeats: true,
    minutes: 4,
    options: [
      { key: "map", values: ["harbor", "oldtown", "rooftop"], defaultValue: "harbor" },
      { key: "mode", values: ["solo", "team"], defaultValue: "solo" },
      { key: "minutes", values: [2, 3, 5], defaultValue: 3 },
    ],
  },
  fishing: {
    id: "fishing",
    minPlayers: 2,
    maxPlayers: 4,
    ownSeats: true,
    minutes: 2,
    options: [
      { key: "water", values: ["bay", "reef"], defaultValue: "bay" },
      { key: "duration", values: [90, 150], defaultValue: 90 },
    ],
  },
  archery: {
    id: "archery",
    minPlayers: 2,
    maxPlayers: 4,
    ownSeats: true,
    minutes: 2,
    options: [
      { key: "range", values: ["valley", "storm"], defaultValue: "valley" },
      { key: "arrows", values: [8, 12], defaultValue: 8 },
    ],
  },
  blocks: {
    id: "blocks",
    minPlayers: 2,
    maxPlayers: 2,
    ownSeats: true,
    minutes: 2,
    options: [{ key: "pace", values: ["classic", "blitz"], defaultValue: "classic" }],
  },
  zombie: {
    id: "zombie",
    minPlayers: 1,
    maxPlayers: 8,
    defaultPlayers: 3,
    party: true,
    coopWhen: true,
    minutes: 2,
    options: [{ key: "waves", values: [5, 10], defaultValue: 5 }],
  },
  prophunt: {
    id: "prophunt",
    minPlayers: 2,
    maxPlayers: 12,
    defaultPlayers: 4,
    minutes: 2,
    party: true,
    options: [{ key: "firstRole", values: ["hide", "seek"], defaultValue: "hide" }],
  },
  tanks: {
    id: "tanks",
    minPlayers: 2,
    maxPlayers: 8,
    defaultPlayers: 4,
    party: true,
    coopWhen: { key: "mode", value: "defend" },
    ownSeats: true,
    minutes: 4,
    options: [
      { key: "mode", values: ["solo", "team", "defend"], defaultValue: "solo" },
      { key: "map", values: ["meadow", "desert", "snow"], defaultValue: "meadow" },
      { key: "minutes", values: [2, 3, 5], defaultValue: 3 },
    ],
  },
};

export const GAMES: readonly GameInfo[] = GAME_IDS.map((id) => GAME_CATALOG[id]);

export function isGameId(value: unknown): value is GameId {
  return typeof value === "string" && (GAME_IDS as readonly string[]).includes(value);
}

/** Ván này cả phòng cùng phe chống lại máy. */
export function isCoop(gameId: GameId, options: Readonly<Record<string, unknown>>): boolean {
  const { coopWhen } = GAME_CATALOG[gameId];
  return coopWhen === true || (coopWhen !== undefined && options[coopWhen.key] === coopWhen.value);
}
