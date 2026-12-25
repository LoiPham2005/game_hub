import { localizeZodError } from "@/i18n/validation";
import { apiErrors, apiOk, handleApiError } from "@/lib/api/response";
import { localeFromRequest } from "@/lib/preferences";
import { leaderboardSchema } from "@/schemas/game.schema";
import { matchService } from "@/services/match.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const parsed = leaderboardSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!parsed.success)
      throw apiErrors.validation(localizeZodError(parsed.error, localeFromRequest(request)));
    return apiOk({ items: await matchService.leaderboard(parsed.data.gameId, parsed.data.limit) });
  } catch (error) {
    return handleApiError(error, { route: "GET /api/v1/games/leaderboard", request });
  }
}
