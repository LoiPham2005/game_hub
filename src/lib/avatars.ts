/** Nhân vật dùng làm ảnh đại diện: 12 con giáp. Tranh ở `src/components/avatar.tsx`. */
export const AVATAR_IDS = [
  "rat",
  "buffalo",
  "tiger",
  "cat",
  "dragon",
  "snake",
  "horse",
  "goat",
  "monkey",
  "rooster",
  "dog",
  "pig",
] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];

const isAvatarId = (value: unknown): value is AvatarId =>
  (AVATAR_IDS as readonly unknown[]).includes(value);

/** Nhân vật đã chọn; chưa chọn (hoặc là khách) thì theo id, nên một người luôn ra cùng một con. */
export function avatarOf(chosen: unknown, seed: string): AvatarId {
  if (isAvatarId(chosen)) return chosen;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return AVATAR_IDS[hash % AVATAR_IDS.length]!;
}
