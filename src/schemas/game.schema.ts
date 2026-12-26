import { z } from "zod";
import { GAME_CATALOG, GAME_IDS } from "@/games/catalog";
import { BOT_LEVELS } from "@/games/types";
import { paginationSchema } from "@/schemas/common.schema";

export const gameIdSchema = z.enum(GAME_IDS);

/** Tạo phòng. `quick` = vào phòng đang chờ hoặc mở phòng mới; `solo` = chơi với máy. */
export const createRoomSchema = z
  .object({
    gameId: gameIdSchema,
    mode: z.enum(["quick", "custom", "solo"]),
    capacity: z.number().int().min(2).max(12).optional(),
    visibility: z.enum(["public", "private"]).default("public"),
    botLevel: z.enum(BOT_LEVELS).default("medium"),
    /** Tuỳ chọn riêng của từng game, xem `GET /games`. */
    options: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  })
  .refine(
    ({ gameId, capacity }) => {
      const { minPlayers, maxPlayers } = GAME_CATALOG[gameId];
      return capacity === undefined || (capacity >= minPlayers && capacity <= maxPlayers);
    },
    { path: ["capacity"] },
  );
export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const listRoomsSchema = z.object({ gameId: gameIdSchema.optional() });
export const leaderboardSchema = z.object({
  gameId: gameIdSchema,
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
/** Khoảng thời gian xem số liệu, tính bằng ngày. */
export const STATS_PERIODS = [7, 30, 90] as const;
export const playStatsSchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});
export const listMatchesSchema = paginationSchema.extend({ gameId: gameIdSchema.optional() });
export const ticketSchema = z.object({
  /** Chỉ áp dụng cho khách; tài khoản dùng tên trong hồ sơ. */
  guestName: z.string().trim().min(2).max(24).optional(),
});
