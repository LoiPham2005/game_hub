import { localizeZodError } from "@/i18n/validation";
import { requireApiUser } from "@/lib/api/auth";
import { apiErrors, apiOk, handleApiError } from "@/lib/api/response";
import { localeFromRequest } from "@/lib/preferences";
import { listMatchesSchema } from "@/schemas/game.schema";
import { matchService } from "@/services/match.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await requireApiUser(request);
    const parsed = listMatchesSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!parsed.success)
      throw apiErrors.validation(localizeZodError(parsed.error, localeFromRequest(request)));
    return apiOk(await matchService.historyOf(session.sub, parsed.data));
  } catch (error) {
    return handleApiError(error, { route: "GET /api/v1/games/matches", request });
  }
}
