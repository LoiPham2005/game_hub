import { localizeZodError } from "@/i18n/validation";
import { requireApiPermission } from "@/lib/api/auth";
import { apiErrors, apiOk, handleApiError } from "@/lib/api/response";
import { localeFromRequest } from "@/lib/preferences";
import { playStatsSchema } from "@/schemas/game.schema";
import { gameServerService } from "@/services/game-server.service";
import { playStatsService } from "@/services/play-stats.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireApiPermission(request, "stats:read");
    const parsed = playStatsSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success)
      throw apiErrors.validation(localizeZodError(parsed.error, localeFromRequest(request)));
    const [items, live] = await Promise.all([
      playStatsService.byGame(parsed.data.days),
      gameServerService.livePlay(),
    ]);
    return apiOk({ items, live });
  } catch (error) {
    return handleApiError(error, { route: "GET /api/v1/stats/games", request });
  }
}
