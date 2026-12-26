import { Clock, Users } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { FriendsPanel } from "@/components/friends/friends-panel";
import { GameArt, gameStyle } from "@/components/games/game-art";
import { GuestName } from "@/components/games/guest-name";
import { RoomList } from "@/components/games/room-list";
import { WheelArt, wheelStyle } from "@/components/wheel/wheel-art";
import { GAMES } from "@/games/catalog";
import { getCurrentUser } from "@/lib/auth";
import { GUEST_COOKIE_NAME, verifyGuest } from "@/lib/game-ticket";

export default async function HomePage() {
  const [user, t, wheel, store] = await Promise.all([
    getCurrentUser(),
    getTranslations("games"),
    getTranslations("wheel"),
    cookies(),
  ]);
  const guest = user ? null : await verifyGuest(store.get(GUEST_COOKIE_NAME)?.value);

  return (
    <main className="mx-auto grid max-w-6xl gap-x-8 gap-y-6 px-4 pt-6 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:px-8">
      <div>
        <h1 className="text-3xl leading-[1.15] font-extrabold sm:text-4xl">{t("home.title")}</h1>
        {!user && <p className="mt-2 text-muted sm:text-lg">{t("home.subtitle")}</p>}
      </div>

      {/* Người và phòng đứng cạnh kệ game, cuộn theo màn hình: thêm bao nhiêu game cũng không bị đẩy
          xuống dưới. Màn hẹp thì nằm trên kệ game, thành hàng vuốt ngang cho đỡ tốn chỗ. */}
      <aside className="home-side">
        {user ? (
          <section>
            <h2 className="mb-2 text-xl">{t("friends.title")}</h2>
            <FriendsPanel />
          </section>
        ) : (
          <GuestName initialName={guest?.name ?? ""} />
        )}
        <section className="max-lg:has-[[data-empty]]:hidden">
          <h2 className="mb-2 text-xl">{t("home.openRooms")}</h2>
          <RoomList />
        </section>
      </aside>

      <div className="game-shelf">
        {GAMES.map((game) => (
          <Link
            key={game.id}
            href={`/games/${game.id}`}
            className="game-box"
            style={gameStyle(game.id)}
          >
            <GameArt gameId={game.id} className="w-32 flex-none sm:aspect-[4/3] sm:w-full" />
            <div className="flex min-w-0 flex-1 flex-col p-4">
              <h2 className="text-xl font-extrabold">{t(`names.${game.id}`)}</h2>
              <p className="mt-1 mb-3 text-sm text-muted">{t(`taglines.${game.id}`)}</p>
              <p className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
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
        <Link href="/wheel" className="game-box" style={wheelStyle}>
          <WheelArt className="w-32 flex-none sm:aspect-[4/3] sm:w-full" />
          <div className="flex min-w-0 flex-1 flex-col p-4">
            <h2 className="text-xl font-extrabold">{wheel("title")}</h2>
            <p className="mt-1 mb-3 text-sm text-muted">{wheel("tagline")}</p>
            <p className="mt-auto flex items-center gap-1.5 text-sm font-semibold">
              <Users className="size-4" aria-hidden="true" />
              {wheel("anyone")}
            </p>
          </div>
        </Link>
      </div>
    </main>
  );
}
