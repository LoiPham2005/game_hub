import { getTranslations } from "next-intl/server";
import type { GameId } from "@/games/catalog";
import { matchService } from "@/services/match.service";

export async function LeaderboardTable({
  gameId,
  limit,
  youId,
}: {
  gameId: GameId;
  limit: number;
  youId: string | null;
}) {
  const [rows, t] = await Promise.all([
    matchService.leaderboard(gameId, limit),
    getTranslations("games"),
  ]);
  if (rows.length === 0) return <p className="text-muted">{t("lobby.topEmpty")}</p>;

  return (
    <table className="w-full tabular-nums">
      <thead className="text-left text-sm text-muted">
        <tr className="border-b border-line">
          <th className="py-2 pr-3 font-medium">{t("leaderboard.rank")}</th>
          <th className="py-2 pr-3 font-medium">{t("leaderboard.player")}</th>
          <th className="py-2 pr-3 text-right font-medium">{t("leaderboard.rating")}</th>
          <th className="py-2 text-right font-medium">{t("leaderboard.winRate")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.userId}
            className={`border-b border-line ${row.userId === youId ? "font-bold text-brand" : ""}`}
          >
            <td className="py-2.5 pr-3">{row.rank}</td>
            <td className="max-w-40 truncate py-2.5 pr-3">{row.name}</td>
            <td className="py-2.5 pr-3 text-right">{row.rating}</td>
            <td className="py-2.5 text-right">{Math.round((row.won / row.played) * 100)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
