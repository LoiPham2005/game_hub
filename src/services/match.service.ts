import type { Prisma, PrismaClient } from "@prisma/client";
import { isCoop, isGameId, type GameId } from "@/games/catalog";
import { avatarOf } from "@/lib/avatars";
import { eloDeltas } from "@/lib/elo";
import { prisma } from "@/lib/prisma";
import { buildPaginationMeta, toPrismaPage, type PaginationInput } from "@/schemas/common.schema";

export const DEFAULT_RATING = 1200;

export type FinishedMatch = {
  gameId: GameId;
  options: Prisma.InputJsonObject;
  startedAt: Date;
  /** Theo thứ tự ghế. */
  players: {
    userId: string | null;
    displayName: string;
    isBot: boolean;
    place: number;
    forfeited: boolean;
  }[];
};

const displayNameOf = (user: {
  username: string | null;
  profile: { fullName: string | null } | null;
}) => user.profile?.fullName ?? user.username ?? "—";

export class MatchService {
  constructor(private readonly db: PrismaClient = prisma) {}

  /** Tính điểm khi mọi ghế là tài khoản khác nhau — có máy hoặc khách thì chỉ lưu lịch sử. */
  static isRated({
    gameId,
    options,
    players,
  }: Pick<FinishedMatch, "gameId" | "options" | "players">): boolean {
    // Cả phòng cùng phe thì không ai hơn ai.
    if (isCoop(gameId, options)) return false;
    const ids = players.map((player) => player.userId);
    return players.length > 1 && !ids.includes(null) && new Set(ids).size === ids.length;
  }

  /** Lưu ván và cập nhật Elo trong một transaction. Trả điểm thay đổi theo ghế. */
  async record(match: FinishedMatch): Promise<(number | null)[]> {
    const { gameId, players } = match;
    const rated = MatchService.isRated(match);

    return this.db.$transaction(async (tx) => {
      let deltas: (number | null)[] = players.map(() => null);

      if (rated) {
        const userIds = players.map((player) => player.userId!);
        // Khoá theo thứ tự id cố định để hai ván xong cùng lúc không deadlock, không đè điểm nhau.
        for (const userId of [...userIds].sort()) {
          await tx.playerRating.upsert({
            where: { userId_gameId: { userId, gameId } },
            create: { userId, gameId, rating: DEFAULT_RATING },
            update: { played: { increment: 0 } },
          });
        }
        const rows = await tx.playerRating.findMany({
          where: { gameId, userId: { in: userIds } },
          select: { userId: true, rating: true },
        });
        const ratingOf = new Map(rows.map((row) => [row.userId, row.rating]));
        deltas = eloDeltas(
          userIds.map((id) => ratingOf.get(id) ?? DEFAULT_RATING),
          players.map((player) => player.place),
        );
        for (const [seat, userId] of userIds.entries()) {
          await tx.playerRating.update({
            where: { userId_gameId: { userId, gameId } },
            data: {
              rating: { increment: deltas[seat]! },
              played: { increment: 1 },
              won: { increment: players[seat]!.place === 1 ? 1 : 0 },
            },
          });
        }
      }

      await tx.match.create({
        data: {
          gameId,
          rated,
          options: match.options,
          startedAt: match.startedAt,
          endedAt: new Date(),
          players: {
            create: players.map((player, seat) => ({
              ...player,
              seat,
              ratingDelta: deltas[seat],
            })),
          },
        },
      });
      return deltas;
    });
  }

  async leaderboard(gameId: GameId, limit: number) {
    const rows = await this.db.playerRating.findMany({
      where: { gameId, played: { gt: 0 }, user: { deletedAt: null, status: "ACTIVE" } },
      orderBy: [{ rating: "desc" }, { played: "desc" }, { userId: "asc" }],
      take: limit,
      select: {
        userId: true,
        rating: true,
        played: true,
        won: true,
        user: { select: { username: true, profile: { select: { fullName: true, avatar: true } } } },
      },
    });
    return rows.map(({ user, ...row }, index) => ({
      rank: index + 1,
      ...row,
      name: displayNameOf(user),
      avatar: avatarOf(user.profile?.avatar, row.userId),
    }));
  }

  async historyOf(userId: string, input: PaginationInput & { gameId?: GameId }) {
    const { gameId } = input;
    const where: Prisma.MatchWhereInput = {
      players: { some: { userId } },
      ...(gameId ? { gameId } : {}),
    };
    const [total, matches] = await Promise.all([
      this.db.match.count({ where }),
      this.db.match.findMany({
        where,
        orderBy: [{ endedAt: "desc" }, { id: "desc" }],
        ...toPrismaPage(input),
        select: {
          id: true,
          gameId: true,
          options: true,
          rated: true,
          startedAt: true,
          endedAt: true,
          players: {
            orderBy: { seat: "asc" },
            select: {
              userId: true,
              displayName: true,
              isBot: true,
              place: true,
              forfeited: true,
              ratingDelta: true,
            },
          },
        },
      }),
    ]);

    return {
      items: matches.map(({ players, options, ...match }) => ({
        ...match,
        /** Cả phòng cùng phe: mọi người cùng thắng hoặc cùng thua. */
        isCoop: isGameId(match.gameId) && isCoop(match.gameId, options as Record<string, unknown>),
        // Không lộ id tài khoản của người khác, chỉ đánh dấu đâu là mình.
        players: players.map(({ userId: id, ...player }) => ({ ...player, isYou: id === userId })),
      })),
      meta: buildPaginationMeta(total, input),
    };
  }
}

export const matchService = new MatchService();
