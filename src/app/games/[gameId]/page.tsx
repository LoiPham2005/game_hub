import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GameArt } from "@/components/games/game-art";
import { LeaderboardTable } from "@/components/games/leaderboard-table";
import { RoomList } from "@/components/games/room-list";
import { StartPanel } from "@/components/games/start-panel";
import { isGameId } from "@/games/catalog";
import { getSession } from "@/lib/auth";

type Props = { params: Promise<{ gameId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { gameId } = await params;
  if (!isGameId(gameId)) return {};
  const t = await getTranslations("games");
  return { title: t(`names.${gameId}`), description: t(`taglines.${gameId}`) };
}

export default async function GameLobbyPage({ params }: Props) {
  const { gameId } = await params;
  if (!isGameId(gameId)) notFound();
  const [session, t] = await Promise.all([getSession(), getTranslations("games")]);

  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={`game-field game-${gameId} max-lg:!min-h-48 rounded-token-lg`}>
          <GameArt gameId={gameId} />
          <h1 className="text-3xl font-extrabold lg:text-4xl tracking-tight">
            {t(`names.${gameId}`)}
          </h1>
          <p className="mt-1 font-medium">{t(`taglines.${gameId}`)}</p>
        </div>
        <StartPanel gameId={gameId} />
      </div>

      <section className="mt-12">
        <h2 className="mb-3 text-xl font-bold">{t("home.openRooms")}</h2>
        <RoomList gameId={gameId} />
      </section>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-xl font-bold">{t("lobby.rules")}</h2>
          <ul className="list-disc space-y-2 pl-5">
            {(["1", "2", "3", "4"] as const).map((line) => (
              <li key={line}>{t(`rules.${gameId}.${line}`)}</li>
            ))}
          </ul>
        </section>
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-bold">{t("lobby.top")}</h2>
            <Link
              href={{ pathname: "/leaderboard", query: { game: gameId } }}
              className="font-medium text-brand hover:underline"
            >
              {t("lobby.allRanks")}
            </Link>
          </div>
          <LeaderboardTable gameId={gameId} limit={5} youId={session?.sub ?? null} />
        </section>
      </div>
    </main>
  );
}
