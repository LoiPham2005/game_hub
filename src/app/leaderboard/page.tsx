import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { GameThumb } from "@/components/games/game-art";
import { LeaderboardTable } from "@/components/games/leaderboard-table";
import { GAME_IDS, isGameId } from "@/games/catalog";
import { getSession } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("games.leaderboard");
  return { title: t("title") };
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string }>;
}) {
  const { game } = await searchParams;
  const gameId = isGameId(game) ? game : GAME_IDS[0];
  const [session, t] = await Promise.all([getSession(), getTranslations("games")]);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <h1 className="text-4xl font-extrabold">{t("leaderboard.title")}</h1>
      <p className="mt-2 text-muted">{t("leaderboard.description")}</p>
      <nav className="my-6 flex flex-wrap gap-2">
        {GAME_IDS.map((id) => (
          <Link
            key={id}
            href={{ pathname: "/leaderboard", query: { game: id } }}
            aria-current={id === gameId ? "page" : undefined}
            className="flex items-center gap-2.5 rounded-token-md border-2 border-line bg-surface p-1.5 pr-4 font-semibold hover:border-muted aria-[current]:border-brand aria-[current]:text-brand"
          >
            <GameThumb gameId={id} className="size-9" />
            {t(`names.${id}`)}
          </Link>
        ))}
      </nav>
      <div className="panel">
        <LeaderboardTable gameId={gameId} limit={100} youId={session?.sub ?? null} />
      </div>
    </main>
  );
}
