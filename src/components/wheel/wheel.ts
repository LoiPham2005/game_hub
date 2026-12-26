/** Góc tính bằng độ, chiều kim đồng hồ, 0 là hướng kim chỉ (bên phải). */
export const ENTRY_MAX = 100;
export const LABEL_MAX = 40;
export const TITLE_MAX = 60;

export type Wheel = { title: string; text: string };

/** Mỗi dòng một mục; dòng trống thì bỏ. */
export const entriesOf = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim().slice(0, LABEL_MAX))
    .filter(Boolean)
    .slice(0, ENTRY_MAX);

export const without = (entries: readonly string[], index: number): string[] =>
  entries.filter((_, at) => at !== index);

const turn = (angle: number) => ((angle % 360) + 360) % 360;

/** Mục nằm dưới kim khi vòng đã quay một góc `rotation`. */
export const entryAt = (rotation: number, count: number): number =>
  Math.min(count - 1, Math.floor(turn(-rotation) / (360 / count)));

/** Góc dừng để kim chỉ vào mục `index`; `within` (0–1) là chỗ dừng bên trong ô đó. */
export function landingOf(options: {
  from: number;
  index: number;
  count: number;
  within: number;
  turns: number;
  direction: 1 | -1;
}): number {
  const { from, index, count, within, turns, direction } = options;
  const goal = 360 - (index + within) * (360 / count);
  const rest = turn((goal - from) * direction);
  return from + direction * (turns * 360 + rest);
}

/** Lao nhanh rồi rề rề dừng lại. */
export const glide = (share: number): number => 1 - (1 - Math.min(1, share)) ** 3.4;

/** Số nguyên ngẫu nhiên đều nhau, lấy từ bộ sinh số của trình duyệt. */
export function fairIndex(count: number): number {
  const limit = Math.floor(2 ** 32 / count) * count;
  const box = new Uint32Array(1);
  do crypto.getRandomValues(box);
  while (box[0]! >= limit);
  return box[0]! % count;
}

export function shuffled(entries: readonly string[]): string[] {
  const out = [...entries];
  for (let i = out.length - 1; i > 0; i--) {
    const j = fairIndex(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Danh sách nằm sau dấu `#` của link nên không bao giờ gửi lên máy chủ. */
export function encodeWheel({ title, text }: Wheel): string {
  const bytes = new TextEncoder().encode(JSON.stringify([title, entriesOf(text)]));
  const raw = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(raw).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function decodeWheel(code: string): Wheel | null {
  try {
    const raw = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(raw, (char) => char.charCodeAt(0));
    const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(data) || typeof data[0] !== "string" || !Array.isArray(data[1])) return null;
    const lines = data[1].filter((line) => typeof line === "string");
    return { title: data[0].slice(0, TITLE_MAX), text: entriesOf(lines.join("\n")).join("\n") };
  } catch {
    return null;
  }
}

const PALETTE = [
  { fill: "#e5383b", ink: "#ffffff" },
  { fill: "#ffd023", ink: "#2b1206" },
  { fill: "#2a6fdb", ink: "#ffffff" },
  { fill: "#ff8c1a", ink: "#2b1206" },
  { fill: "#1f9d57", ink: "#ffffff" },
  { fill: "#ef5da8", ink: "#2b0a1c" },
  { fill: "#7b4bd6", ink: "#ffffff" },
  { fill: "#19b5c4", ink: "#04262b" },
] as const;

/** Hai ô cạnh nhau không bao giờ trùng màu, kể cả ô cuối với ô đầu. */
export function colorOf(index: number, count: number): (typeof PALETTE)[number] {
  const isClash = index === count - 1 && index > 0 && index % PALETTE.length === 0;
  return PALETTE[isClash ? 4 : index % PALETTE.length]!;
}
