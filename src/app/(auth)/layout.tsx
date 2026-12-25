import { GameArt } from "@/components/games/game-art";
import { GAMES } from "@/games/catalog";

/** Màn rộng: tranh game bên trái, form bên phải. Màn hẹp: chỉ còn form. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl items-center lg:grid-cols-2 lg:gap-8 lg:px-8">
      <div className="grid grid-cols-2 gap-4 max-lg:hidden" aria-hidden="true">
        {GAMES.slice(0, 3).map((game, index) => (
          <GameArt
            key={game.id}
            gameId={game.id}
            className={`w-full rounded-token-lg ${index === 0 ? "col-span-2 aspect-[2/1]" : "aspect-square"}`}
          />
        ))}
      </div>
      {children}
    </div>
  );
}
