import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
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
  const gameId = isGameId(game) ? game : "caro";
  const [session, t] = await Promise.all([getSession(), getTranslations("games")]);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight">{t("leaderboard.title")}</h1>
      <p className="mt-2 text-muted">{t("leaderboard.description")}</p>
      <nav className="my-6 flex flex-wrap gap-2">
        {GAME_IDS.map((id) => (
          <Link
            key={id}
            href={{ pathname: "/leaderboard", query: { game: id } }}
            aria-current={id === gameId ? "page" : undefined}
            className="flex min-h-11 items-center rounded-token-md border border-line px-4 font-medium aria-[current]:border-brand aria-[current]:bg-brand aria-[current]:text-on-brand"
          >
            {t(`names.${id}`)}
          </Link>
        ))}
      </nav>
      <LeaderboardTable gameId={gameId} limit={100} youId={session?.sub ?? null} />
    </main>
  );
}
