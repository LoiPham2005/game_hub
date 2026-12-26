import type { PrismaClient } from "@prisma/client";
import { GAME_IDS, type GameId } from "@/games/catalog";
import { prisma } from "@/lib/prisma";

export type FinishedPlay = {
  gameId: GameId;
  startedAt: Date;
  /** Số người thật trong ván, không tính máy. */
  humans: number;
  abandoned: boolean;
};

export type GamePlayStats = {
  gameId: GameId;
  plays: number;
  soloPlays: number;
  abandoned: number;
  humans: number;
  /** Thời lượng trung bình một ván; `null` khi chưa có ván nào. */
  averageSeconds: number | null;
  /** Số ván của khoảng liền trước, dài bằng khoảng đang xem. */
  previousPlays: number;
};

const DAY_MS = 86_400_000;
const VIETNAM_OFFSET_MS = 7 * 3_600_000;

/** Ngày theo giờ Việt Nam, ở dạng nửa đêm UTC mà cột `DATE` của Prisma cần. */
export function vietnamDay(time: Date): Date {
  return new Date(Math.floor((time.getTime() + VIETNAM_OFFSET_MS) / DAY_MS) * DAY_MS);
}

/** Đếm xem game nào được chơi nhiều. */
export class PlayStatsService {
  constructor(private readonly db: PrismaClient = prisma) {}

  async record(play: FinishedPlay, endedAt = new Date()): Promise<void> {
    const { gameId, startedAt, humans, abandoned } = play;
    const day = vietnamDay(endedAt);
    const added = {
      plays: 1,
      soloPlays: humans === 1 ? 1 : 0,
      abandoned: abandoned ? 1 : 0,
      humans,
      seconds: Math.max(0, Math.round((endedAt.getTime() - startedAt.getTime()) / 1000)),
    };
    await this.db.gameDailyStat.upsert({
      where: { day_gameId: { day, gameId } },
      create: { day, gameId, ...added },
      // Cộng ngay trong database để hai ván xong cùng lúc không đè số của nhau.
      update: {
        plays: { increment: added.plays },
        soloPlays: { increment: added.soloPlays },
        abandoned: { increment: added.abandoned },
        humans: { increment: added.humans },
        seconds: { increment: added.seconds },
      },
    });
  }

  /** `days` ngày gần nhất tính cả hôm nay, game nhiều ván nhất đứng đầu. */
  async byGame(days: number, now = new Date()): Promise<GamePlayStats[]> {
    const today = vietnamDay(now).getTime();
    const from = new Date(today - (days - 1) * DAY_MS);
    const previousFrom = new Date(from.getTime() - days * DAY_MS);
    const [current, previous] = await Promise.all([
      this.db.gameDailyStat.groupBy({
        by: ["gameId"],
        where: { day: { gte: from } },
        _sum: { plays: true, soloPlays: true, abandoned: true, humans: true, seconds: true },
      }),
      this.db.gameDailyStat.groupBy({
        by: ["gameId"],
        where: { day: { gte: previousFrom, lt: from } },
        _sum: { plays: true },
      }),
    ]);
    const sums = new Map(current.map((row) => [row.gameId, row._sum]));
    const before = new Map(previous.map((row) => [row.gameId, row._sum.plays ?? 0]));

    // Game không ai chơi vẫn phải hiện: đó cũng là điều cần biết.
    return GAME_IDS.map((gameId) => {
      const sum = sums.get(gameId);
      const plays = sum?.plays ?? 0;
      return {
        gameId,
        plays,
        soloPlays: sum?.soloPlays ?? 0,
        abandoned: sum?.abandoned ?? 0,
        humans: sum?.humans ?? 0,
        averageSeconds: plays > 0 ? Math.round((sum?.seconds ?? 0) / plays) : null,
        previousPlays: before.get(gameId) ?? 0,
      };
    }).sort((a, b) => b.plays - a.plays);
  }
}

export const playStatsService = new PlayStatsService();
