import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GameArt, gameStyle } from "@/components/games/game-art";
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

  // Kiểu của `t.raw` chỉ nhận khoá lá; ở đây cần cả nhóm để số dòng luật mỗi game tuỳ ý.
  const rules = Object.values(
    t.raw(`rules.${gameId}` as "rules.caro.1") as unknown as Record<string, string>,
  );

  return (
    <main className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-8 lg:px-8">
      <div
        className="flex overflow-hidden rounded-token-lg bg-(--game) text-(--game-ink)"
        style={gameStyle(gameId)}
      >
        <div className="flex min-w-0 flex-1 flex-col justify-center p-5 sm:p-10">
          <h1 className="text-3xl font-extrabold sm:text-5xl">{t(`names.${gameId}`)}</h1>
          <p className="mt-1 font-medium sm:text-lg">{t(`taglines.${gameId}`)}</p>
        </div>
        <GameArt gameId={gameId} className="w-2/5 flex-none sm:h-60" />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-8">
          <StartPanel gameId={gameId} />
          <section>
            <h2 className="mb-3 text-2xl">{t("home.openRooms")}</h2>
            <RoomList gameId={gameId} />
          </section>
        </div>
        <div className="grid gap-6">
          <section className="panel">
            <h2 className="mb-3 text-xl">{t("lobby.rules")}</h2>
            <ul className="list-disc space-y-2 pl-5 marker:text-muted">
              {rules.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 className="text-xl">{t("lobby.top")}</h2>
              <Link
                href={{ pathname: "/leaderboard", query: { game: gameId } }}
                className="text-sm font-semibold text-brand hover:underline"
              >
                {t("lobby.allRanks")}
              </Link>
            </div>
            <LeaderboardTable gameId={gameId} limit={5} youId={session?.sub ?? null} />
          </section>
        </div>
      </div>
    </main>
  );
}
