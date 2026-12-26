import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { GameThumb } from "@/components/games/game-art";
import { requirePermission } from "@/lib/auth";
import { playStatsSchema, STATS_PERIODS } from "@/schemas/game.schema";
import { gameServerService } from "@/services/game-server.service";
import { playStatsService, type GamePlayStats } from "@/services/play-stats.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.stats");
  return { title: t("title") };
}

export const dynamic = "force-dynamic";

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  await requirePermission("stats:read", "/stats");
  const { days } = playStatsSchema.catch({ days: 30 }).parse(await searchParams);
  const [t, tNames, format, rows, live] = await Promise.all([
    getTranslations("admin.stats"),
    getTranslations("games.names"),
    getFormatter(),
    playStatsService.byGame(days),
    gameServerService.livePlay(),
  ]);
  const total = rows.reduce((sum, row) => sum + row.plays, 0);
  const most = rows[0]?.plays ?? 0;

  const share = (part: number, row: GamePlayStats) =>
    row.plays > 0 ? format.number(part / row.plays, { style: "percent" }) : "–";
  const trend = ({ plays, previousPlays }: GamePlayStats) => {
    if (previousPlays === 0) return plays > 0 ? t("new") : "–";
    const change = (plays - previousPlays) / previousPlays;
    return format.number(change, { style: "percent", signDisplay: "exceptZero" });
  };
  const duration = (seconds: number | null) => {
    if (seconds === null) return "–";
    return seconds < 60
      ? t("seconds", { seconds })
      : t("minutes", {
          minutes: format.number(seconds / 60, { maximumFractionDigits: 1 }),
        });
  };

  return (
    <>
      <h1 className="page-title">{t("title")}</h1>
      <p className="page-subtitle">{t("subtitle")}</p>
      <p className="panel mt-5 text-lg font-bold tabular-nums">
        {live ? t("live", live) : t("liveUnknown")}
      </p>
      <nav className="my-5 flex flex-wrap gap-2">
        {STATS_PERIODS.map((period) => (
          <Link
            key={period}
            href={{ pathname: "/stats", query: { days: period } }}
            aria-current={period === days ? "page" : undefined}
            className="rounded-token-md border-2 border-line bg-surface px-4 py-2 font-semibold hover:border-muted aria-[current]:border-brand aria-[current]:text-brand"
          >
            {t("days", { days: period })}
          </Link>
        ))}
      </nav>
      <section className="panel">
        <h2 className="mb-3 text-lg font-bold">
          {total > 0 ? t("total", { plays: total, days }) : t("empty")}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[42rem] tabular-nums">
            <thead className="text-right text-sm text-muted">
              <tr className="border-b border-line">
                <th className="py-2 pr-3 text-left font-medium">{t("game")}</th>
                <th className="py-2 pr-3 text-left font-medium">{t("plays")}</th>
                <th className="py-2 pr-3 font-medium">{t("trend")}</th>
                <th className="py-2 pr-3 font-medium">{t("humans")}</th>
                <th className="py-2 pr-3 font-medium">{t("solo")}</th>
                <th className="py-2 pr-3 font-medium">{t("abandoned")}</th>
                <th className="py-2 font-medium">{t("average")}</th>
              </tr>
            </thead>
            <tbody className="text-right">
              {rows.map((row) => (
                <tr key={row.gameId} className="border-b border-line last:border-0">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                      <GameThumb gameId={row.gameId} className="size-9" />
                      {tNames(row.gameId)}
                    </span>
                  </th>
                  <td className="w-2/5 py-2 pr-3 text-left">
                    <span className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-right font-bold">
                        {format.number(row.plays)}
                      </span>
                      <span className="h-2.5 flex-1">
                        <span
                          className="block h-full rounded-full bg-brand"
                          style={{ width: `${most > 0 ? (row.plays / most) * 100 : 0}%` }}
                        />
                      </span>
                    </span>
                  </td>
                  <td className="py-2 pr-3">{trend(row)}</td>
                  <td className="py-2 pr-3">{format.number(row.humans)}</td>
                  <td className="py-2 pr-3">{share(row.soloPlays, row)}</td>
                  <td className="py-2 pr-3">{share(row.abandoned, row)}</td>
                  <td className="py-2 whitespace-nowrap">{duration(row.averageSeconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
