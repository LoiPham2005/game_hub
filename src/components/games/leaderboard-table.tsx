import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/avatar";
import type { GameId } from "@/games/catalog";
import { cn } from "@/lib/cn";
import { matchService } from "@/services/match.service";

/** Huy chương vàng, bạc, đồng cho ba hạng đầu. */
const MEDALS: Record<number, string> = {
  1: "bg-[#ffc42e] text-[#3d2a00]",
  2: "bg-[#c9d1dc] text-[#232b38]",
  3: "bg-[#dd9a62] text-[#3a1c05]",
};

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
            className={cn(
              "border-b border-line last:border-0",
              row.userId === youId && "font-bold text-brand",
            )}
          >
            <td className="py-2.5 pr-3">
              <span
                className={cn(
                  "inline-flex size-7 items-center justify-center rounded-full text-sm font-bold",
                  MEDALS[row.rank],
                )}
              >
                {row.rank}
              </span>
            </td>
            <td className="w-full max-w-0 py-2 pr-3 font-medium">
              <span className="flex items-center gap-2.5">
                <Avatar id={row.avatar} className="size-8" />
                <span className="truncate">{row.name}</span>
              </span>
            </td>
            <td className="py-2.5 pr-3 text-right font-bold">{row.rating}</td>
            <td className="py-2.5 text-right">{Math.round((row.won / row.played) * 100)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
