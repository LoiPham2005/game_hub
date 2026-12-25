import { cookies } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { GameArt } from "@/components/games/game-art";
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
    <main>
      <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          {t("home.title")}
        </h1>
        {!user && <p className="mt-2 text-muted">{t("home.subtitle")}</p>}
      </div>

      <div className="grid md:grid-cols-3">
        {GAMES.map((game) => (
          <Link key={game.id} href={`/games/${game.id}`} className={`game-field game-${game.id}`}>
            <GameArt gameId={game.id} />
            <h2 className="text-3xl font-extrabold tracking-tight">{t(`names.${game.id}`)}</h2>
            <p className="mt-1 font-medium">{t(`taglines.${game.id}`)}</p>
            <p className="mt-1 text-sm font-medium">
              {game.minPlayers === game.maxPlayers
                ? t("home.playersExact", { count: game.minPlayers })
                : t("home.players", { min: game.minPlayers, max: game.maxPlayers })}
              , {t("home.minutes", { minutes: game.minutes })}
            </p>
          </Link>
        ))}
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-10 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:px-8">
        <section>
          <h2 className="mb-3 text-xl font-bold">{t("home.openRooms")}</h2>
          <RoomList />
        </section>
        {!user && <GuestName initialName={guest?.name ?? ""} />}
      </div>
    </main>
  );
}
