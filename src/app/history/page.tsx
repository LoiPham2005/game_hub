import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { GameThumb } from "@/components/games/game-art";
import { Button } from "@/components/ui/button";
import { isGameId } from "@/games/catalog";
import { requireUser } from "@/lib/auth";
import { matchService } from "@/services/match.service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("games.history");
  return { title: t("title") };
}

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const user = await requireUser("/history");
  const page = Math.max(1, Math.trunc(Number((await searchParams).page)) || 1);
  const [{ items, meta }, t, format] = await Promise.all([
    matchService.historyOf(user.id, { page, limit: 20 }),
    getTranslations("games"),
    getFormatter(),
  ]);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <h1 className="mb-6 text-4xl font-extrabold">{t("history.title")}</h1>
      {items.length === 0 && <p className="text-muted">{t("history.empty")}</p>}

      {items.length > 0 && (
        <ul className="panel divide-y divide-line !py-2">
          {items.map((match) => {
            const you = match.players.find((player) => player.isYou);
            const isDraw = !match.isCoop && match.players.every((player) => player.place === 1);
            const outcome = isDraw
              ? t("history.draw")
              : you?.place === 1
                ? t("history.won")
                : match.isCoop
                  ? t("history.lost")
                  : t("history.place", { place: you?.place ?? 0 });
            return (
              <li key={match.id} className="flex items-center gap-4 py-4">
                {isGameId(match.gameId) && <GameThumb gameId={match.gameId} />}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {isGameId(match.gameId) ? t(`names.${match.gameId}`) : match.gameId}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {match.players.map((player) => player.displayName).join(", ")}
                  </p>
                  <p className="text-sm text-muted">
                    {format.dateTime(match.endedAt, { dateStyle: "short", timeStyle: "short" })} ·{" "}
                    {t(match.rated ? "history.rated" : "history.unrated")}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`font-bold ${you?.place === 1 && !isDraw ? "text-success" : ""}`}>
                    {outcome}
                  </p>
                  {you?.ratingDelta != null && (
                    <p className="text-sm tabular-nums">
                      {format.number(you.ratingDelta, { signDisplay: "exceptZero" })}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {meta.totalPages > 1 && (
        <nav className="mt-6 flex justify-between">
          {page > 1 ? (
            <Button asChild variant="outline">
              <Link href={{ pathname: "/history", query: { page: page - 1 } }}>
                {t("history.newer")}
              </Link>
            </Button>
          ) : (
            <span />
          )}
          {meta.hasNext && (
            <Button asChild variant="outline">
              <Link href={{ pathname: "/history", query: { page: page + 1 } }}>
                {t("history.older")}
              </Link>
            </Button>
          )}
        </nav>
      )}
    </main>
  );
}
