import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { avatarOf, type AvatarId } from "./avatars";
import { env } from "./env";
import { PLAYER_NAME_MAX } from "./player-name";

/**
 * Vé vào phòng chơi: web ký, game server kiểm, chung `SESSION_SECRET`.
 *
 * Tách khỏi cookie phiên vì game server nằm ở cổng/tên miền khác nên không nhận được cookie.
 * `audience` riêng cho từng loại nên vé này không dùng làm token đăng nhập được, và ngược lại.
 */
const secretKey = new TextEncoder().encode(env.SESSION_SECRET);
const ALGORITHM = "HS256";

const TICKET_AUDIENCE = "game-ticket";
const GUEST_AUDIENCE = "game-guest";
const INTERNAL_AUDIENCE = "game-internal";

export const TICKET_TTL_SECONDS = 5 * 60;
export const GUEST_COOKIE_NAME = "guest";
export const GUEST_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

const playerSchema = z.object({
  /** `user:<id>` hoặc `guest:<uuid>`. */
  sub: z.string().min(1),
  name: z.string().min(1).max(PLAYER_NAME_MAX),
  /** Cookie khách phát trước khi có ảnh nhân vật thì không có trường này. */
  avatar: z.string().optional(),
});

export type GamePlayer = {
  playerId: string;
  userId: string | null;
  name: string;
  avatar: AvatarId;
};

async function sign(payload: Record<string, string>, audience: string, ttlSeconds: number) {
  const { sub, ...claims } = payload;
  return new SignJWT({ ...claims, typ: audience })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(sub ?? "")
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secretKey);
}

async function verifyPlayer(token: unknown, audience: string): Promise<GamePlayer | null> {
  if (typeof token !== "string") return null;
  try {
    const { payload } = await jwtVerify(token, secretKey, { algorithms: [ALGORITHM], audience });
    const { sub, name, avatar } = playerSchema.parse(payload);
    return {
      playerId: sub,
      name,
      avatar: avatarOf(avatar, sub),
      userId: sub.startsWith("user:") ? sub.slice(5) : null,
    };
  } catch {
    return null;
  }
}

const claimsOf = ({ playerId, name, avatar }: GamePlayer) => ({ sub: playerId, name, avatar });

export const signTicket = (player: GamePlayer) =>
  sign(claimsOf(player), TICKET_AUDIENCE, TICKET_TTL_SECONDS);
export const verifyTicket = (token: unknown) => verifyPlayer(token, TICKET_AUDIENCE);

export const signGuest = (player: GamePlayer) =>
  sign(claimsOf(player), GUEST_AUDIENCE, GUEST_MAX_AGE_SECONDS);
export const verifyGuest = (token: unknown) => verifyPlayer(token, GUEST_AUDIENCE);

/** Token cho web gọi các route nội bộ của game server. */
export const signInternal = () => sign({ sub: "web" }, INTERNAL_AUDIENCE, 60);
export async function verifyInternal(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    await jwtVerify(token, secretKey, { algorithms: [ALGORITHM], audience: INTERNAL_AUDIENCE });
    return true;
  } catch {
    return false;
  }
}
