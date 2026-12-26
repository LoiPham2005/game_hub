import { shuffle } from "../rng";
import type { Rng } from "../types";

/** Xếp theo phe: Sói, dân, rồi những vai chơi một mình. */
export const ROLES = [
  "wolf",
  "alpha",
  "cub",
  "shadow",
  "traitor",
  "seer",
  "guard",
  "witch",
  "hunter",
  "elder",
  "prince",
  "mayor",
  "detective",
  "cupid",
  "girl",
  "priest",
  "silencer",
  "villager",
  "jester",
  "killer",
  "piper",
] as const;
export type Role = (typeof ROLES)[number];
export type Camp = "wolves" | "village" | "jester" | "killer" | "piper" | "lovers";

const WOLVES: ReadonlySet<Role> = new Set(["wolf", "alpha", "cub", "shadow"]);
/** Đi cắn ban đêm và được tính vào số sói; kẻ phản bội theo phe sói nhưng là người. */
export const isWolf = (role: Role | null) => role !== null && WOLVES.has(role);

export function campOf(role: Role): Exclude<Camp, "lovers"> {
  if (isWolf(role) || role === "traitor") return "wolves";
  return role === "jester" || role === "killer" || role === "piper" ? role : "village";
}

/** Vai có lợi cho làng bao nhiêu, để ước lượng ván nghiêng về phe nào. Chỉnh theo kết quả máy tự đấu. */
export const ROLE_WEIGHT: Record<Role, number> = {
  wolf: -6,
  alpha: -8,
  cub: -7,
  shadow: -8,
  traitor: -4,
  seer: 6,
  guard: 3,
  witch: 4,
  hunter: 3,
  elder: 2,
  prince: 2,
  mayor: 2,
  detective: 3,
  cupid: 0,
  girl: 3,
  priest: 2,
  silencer: 1,
  villager: 1,
  jester: -1,
  killer: -5,
  piper: -4,
};

/** Dương là làng có lợi, âm là sói (hoặc vai chơi một mình) có lợi. */
export const balanceOf = (deck: readonly Role[]) =>
  deck.reduce((sum, role) => sum + ROLE_WEIGHT[role], 0);

export const DECK_PRESETS = ["balanced", "simple", "chaos", "random"] as const;
export type DeckPreset = (typeof DECK_PRESETS)[number];

/** Vai có phép của từng bộ theo số người; chỗ còn lại là dân làng. */
const DECKS: Record<Exclude<DeckPreset, "random">, Record<number, Role[]>> = {
  balanced: {
    5: ["wolf", "seer", "guard"],
    6: ["wolf", "seer", "hunter", "jester"],
    7: ["wolf", "cub", "seer", "witch", "elder"],
    8: ["wolf", "alpha", "seer", "witch", "hunter", "mayor"],
    9: ["wolf", "alpha", "seer", "guard", "witch", "girl", "prince", "jester"],
    10: ["wolf", "alpha", "cub", "seer", "guard", "witch", "hunter", "mayor", "detective"],
    11: ["wolf", "alpha", "cub", "seer", "guard", "witch", "girl", "elder", "cupid", "jester"],
    12: [
      "wolf",
      "alpha",
      "shadow",
      "seer",
      "guard",
      "witch",
      "hunter",
      "mayor",
      "detective",
      "priest",
      "cupid",
    ],
  },
  simple: {
    5: ["wolf", "seer", "guard"],
    6: ["wolf", "seer", "hunter"],
    7: ["wolf", "wolf", "seer", "guard", "hunter"],
    8: ["wolf", "wolf", "seer", "guard", "hunter"],
    9: ["wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter"],
    10: ["wolf", "wolf", "wolf", "seer", "guard", "witch"],
    11: ["wolf", "wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter"],
    12: ["wolf", "wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter"],
  },
  chaos: {
    5: ["alpha", "seer", "girl", "priest", "jester"],
    6: ["shadow", "seer", "witch", "cupid", "prince", "jester"],
    7: ["alpha", "traitor", "seer", "witch", "girl", "cupid", "elder"],
    8: ["alpha", "cub", "seer", "guard", "witch", "hunter", "silencer", "piper"],
    9: ["alpha", "shadow", "seer", "guard", "witch", "priest", "cupid", "mayor", "killer"],
    10: ["alpha", "cub", "traitor", "seer", "guard", "witch", "girl", "hunter", "cupid", "piper"],
    11: [
      "alpha",
      "cub",
      "seer",
      "guard",
      "witch",
      "girl",
      "priest",
      "prince",
      "silencer",
      "cupid",
      "killer",
    ],
    12: [
      "alpha",
      "cub",
      "shadow",
      "seer",
      "guard",
      "witch",
      "girl",
      "hunter",
      "detective",
      "cupid",
      "mayor",
      "killer",
    ],
  },
};

/** Số sói vừa sức cho từng cỡ bàn. */
export const wolvesFor = (playerCount: number) =>
  playerCount >= 10 ? 3 : playerCount >= 7 ? 2 : 1;

export type DeckProblem = "noWolf" | "tooManyWolves" | "tooManyRoles";

/** Vì sao bộ vai này chưa chơi được với ngần này người. */
export function deckProblem(roles: readonly Role[], playerCount: number): DeckProblem | null {
  const wolves = roles.filter(isWolf).length;
  if (wolves === 0) return "noWolf";
  if (roles.length > playerCount) return "tooManyRoles";
  return wolves * 2 >= playerCount - 1 ? "tooManyWolves" : null;
}

const isPreset = (value: string): value is DeckPreset =>
  (DECK_PRESETS as readonly string[]).includes(value);

/**
 * Bộ vai nằm trong tuỳ chọn phòng dưới dạng một chuỗi: tên bộ có sẵn, hoặc các vai tự chọn nối bằng dấu chấm
 * (không ghi dân làng). Chỉ sói thường được lặp lại.
 */
export function parseDeck(value: string): DeckPreset | Role[] | null {
  if (isPreset(value)) return value;
  const roles = value.split(".") as Role[];
  const isValid = roles.every(
    (role, index) =>
      ROLES.includes(role) &&
      role !== "villager" &&
      (role === "wolf" || roles.indexOf(role) === index),
  );
  return isValid ? roles : null;
}

/** Các vai có phép của một lựa chọn; bộ ngẫu nhiên thì chưa biết trước. */
export function rolesOf(value: string, playerCount: number): Role[] | null {
  const deck = parseDeck(value);
  if (deck === "random" || deck === null) return null;
  return typeof deck === "string" ? DECKS[deck][playerCount]! : deck;
}

export const formatDeck = (roles: readonly Role[]) =>
  roles.toSorted((a, b) => ROLES.indexOf(a) - ROLES.indexOf(b)).join(".");

/** Bốc vai tới khi ván không nghiêng hẳn về bên nào. */
function randomDeck(playerCount: number, rng: Rng): Role[] {
  const wolves = ROLES.filter(isWolf);
  const others = ROLES.filter((role) => !isWolf(role) && role !== "villager");
  let best: Role[] = [];
  let bestGap = Infinity;
  for (let attempt = 0; attempt < 60; attempt++) {
    const pack = shuffle(wolves, rng).slice(0, wolvesFor(playerCount));
    const crowd = shuffle(others, rng).slice(0, playerCount - pack.length - 1);
    const solo = crowd.filter((role) => campOf(role) !== "village").length;
    const gap =
      Math.abs(balanceOf([...pack, ...crowd, "villager"]) - 1) + Math.max(0, solo - 2) * 9;
    if (gap < bestGap) [best, bestGap] = [[...pack, ...crowd], gap];
  }
  return best;
}

/** Bộ vai thật của một ván, đủ số người. Lựa chọn không hợp số người thì lấy bộ gợi ý. */
export function dealtDeck(value: string, playerCount: number, rng: Rng): Role[] {
  const chosen = value === "random" ? randomDeck(playerCount, rng) : rolesOf(value, playerCount);
  const roles = chosen && !deckProblem(chosen, playerCount) ? chosen : DECKS.balanced[playerCount]!;
  return [...roles, ...Array<Role>(playerCount - roles.length).fill("villager")];
}
