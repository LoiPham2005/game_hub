import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { GAME_IDS } from "@/games/catalog";
import { PlayStatsService, vietnamDay } from "./play-stats.service";

describe("play stats", () => {
  it("splits days at midnight in Vietnam, not in UTC", () => {
    expect(vietnamDay(new Date("2026-12-26T16:59:59Z")).toISOString()).toMatch(/^2026-12-26T00/);
    expect(vietnamDay(new Date("2026-12-26T17:00:00Z")).toISOString()).toMatch(/^2026-12-27T00/);
  });

  it("adds one finished game to that day", async () => {
    const upsert = vi.fn();
    const service = new PlayStatsService({ gameDailyStat: { upsert } } as unknown as PrismaClient);
    await service.record(
      { gameId: "snake", startedAt: new Date("2026-12-26T03:00:00Z"), humans: 1, abandoned: true },
      new Date("2026-12-26T03:01:30Z"),
    );
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: {
          day: new Date("2026-12-26T00:00:00Z"),
          gameId: "snake",
          plays: 1,
          soloPlays: 1,
          abandoned: 1,
          humans: 1,
          seconds: 90,
        },
      }),
    );
  });

  it("ranks every game, including the ones nobody played", async () => {
    const groupBy = vi
      .fn()
      .mockResolvedValueOnce([
        { gameId: "caro", _sum: { plays: 2, soloPlays: 1, abandoned: 0, humans: 3, seconds: 100 } },
        { gameId: "snake", _sum: { plays: 9, soloPlays: 9, abandoned: 1, humans: 9, seconds: 90 } },
      ])
      .mockResolvedValueOnce([{ gameId: "caro", _sum: { plays: 4 } }]);
    const service = new PlayStatsService({ gameDailyStat: { groupBy } } as unknown as PrismaClient);
    const rows = await service.byGame(7, new Date("2026-12-26T03:00:00Z"));

    expect(rows).toHaveLength(GAME_IDS.length);
    expect(rows[0]).toMatchObject({ gameId: "snake", plays: 9, averageSeconds: 10 });
    expect(rows[1]).toMatchObject({ gameId: "caro", averageSeconds: 50, previousPlays: 4 });
    expect(rows[2]).toMatchObject({ plays: 0, averageSeconds: null });
    expect(groupBy.mock.calls.map(([query]) => (query as { where: unknown }).where)).toEqual([
      { day: { gte: new Date("2026-12-20") } },
      { day: { gte: new Date("2026-12-13"), lt: new Date("2026-12-20") } },
    ]);
  });
});
