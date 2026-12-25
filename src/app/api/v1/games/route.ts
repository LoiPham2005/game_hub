import { GAMES } from "@/games/catalog";
import { apiOk } from "@/lib/api/response";

export function GET() {
  return apiOk({ games: GAMES });
}
