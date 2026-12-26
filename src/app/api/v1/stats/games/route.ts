import { localizeZodError } from "@/i18n/validation";
import { requireApiPermission } from "@/lib/api/auth";
import { apiErrors, apiOk, handleApiError } from "@/lib/api/response";
import { localeFromRequest } from "@/lib/preferences";
import { playStatsSchema } from "@/schemas/game.schema";
import { playStatsService } from "@/services/play-stats.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireApiPermission(request, "stats:read");
    const parsed = playStatsSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success)
      throw apiErrors.validation(localizeZodError(parsed.error, localeFromRequest(request)));
    return apiOk({ items: await playStatsService.byGame(parsed.data.days) });
  } catch (error) {
    return handleApiError(error, { route: "GET /api/v1/stats/games", request });
  }
}
