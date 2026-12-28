export const TICK_MS = 50;
export const STEP = TICK_MS / 1000;

/** Sân nằm dọc theo trục x, lưới ở x = 0, tính bằng mét. Đội 0 đứng phía −x, đội 1 phía +x. */
export const HALF_LENGTH = 6.7;
export const NET_HEIGHT = 1.55;
/** Vạch giao cầu ngắn cách lưới. */
export const SHORT_LINE = 1.98;
export const DOUBLES_LONG_LINE = HALF_LENGTH - 0.76;
/** Nửa bề ngang sân đơn và sân đôi. */
export const SINGLES_HALF = 2.59;
export const DOUBLES_HALF = 3.05;
/** Lưới căng ra hai cột đặt trên vạch sân đôi. */
export const POST = DOUBLES_HALF + 0.05;

export const VENUE_IDS = ["arena", "park", "rooftop"] as const;
export type VenueId = (typeof VENUE_IDS)[number];

export type Team = 0 | 1;
/** Phía sân nhà của đội trên trục x. */
export const sideOf = (team: Team): 1 | -1 => (team === 0 ? -1 : 1);
export const rivalOf = (team: Team): Team => (team === 0 ? 1 : 0);

export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));
