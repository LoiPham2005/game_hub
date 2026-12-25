import { Clock, Users } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { FriendsPanel } from "@/components/friends/friends-panel";
import { GameArt, gameStyle } from "@/components/games/game-art";
import { GuestName } from "@/components/games/guest-name";
import { RoomList } from "@/components/games/room-list";
import { GAMES } from "@/games/catalog";
import { getCurrentUser } from "@/lib/auth";
import { GUEST_COOKIE_NAME, verifyGuest } from "@/lib/game-ticket";

export default async function HomePage() {
  const [user, t, store] = await Promise.all([
    getCurrentUser(),
    getTranslations("games"),
    cookies(),
  ]);
  const guest = user ? null : await verifyGuest(store.get(GUEST_COOKIE_NAME)?.value);

  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12 lg:px-8">
      <div className="mb-8 grid items-end gap-6 sm:mb-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12">
        <div>
          <h1 className="text-4xl leading-[1.1] font-extrabold sm:text-5xl">{t("home.title")}</h1>
          {!user && <p className="mt-3 text-lg text-muted">{t("home.subtitle")}</p>}
        </div>
        {!user && <GuestName initialName={guest?.name ?? ""} />}
      </div>

      <div className="game-shelf">
        {GAMES.map((game) => (
          <Link
            key={game.id}
            href={`/games/${game.id}`}
            className="game-box"
            style={gameStyle(game.id)}
          >
            <GameArt gameId={game.id} className="w-32 flex-none sm:aspect-[4/3] sm:w-full" />
            <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
              <h2 className="text-xl font-extrabold sm:text-2xl">{t(`names.${game.id}`)}</h2>
              <p className="mt-1 mb-3 text-muted max-sm:text-sm sm:mb-4">
                {t(`taglines.${game.id}`)}
              </p>
              <p className="mt-auto flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold">
                <span className="flex items-center gap-1.5">
                  <Users className="size-4" aria-hidden="true" />
                  {game.minPlayers === game.maxPlayers
                    ? t("home.playersExact", { count: game.minPlayers })
                    : t("home.players", { min: game.minPlayers, max: game.maxPlayers })}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="size-4" aria-hidden="true" />
                  {t("home.minutes", { minutes: game.minutes })}
                </span>
              </p>
            </div>
          </Link>
        ))}
      </div>

      <div
        className={`mt-14 grid items-start gap-10 ${user ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}
      >
        <section className="min-w-0">
          <h2 className="mb-4 text-2xl">{t("home.openRooms")}</h2>
          <RoomList />
        </section>
        {/* Màn hẹp: lời mời kết bạn và ai đang online quan trọng hơn phòng của người lạ. */}
        {user && (
          <section className="min-w-0 max-lg:order-first">
            <h2 className="mb-4 text-2xl">{t("friends.title")}</h2>
            <FriendsPanel />
          </section>
        )}
      </div>
    </main>
  );
}
