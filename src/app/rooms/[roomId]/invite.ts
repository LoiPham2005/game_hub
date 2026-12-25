import "server-only";
import { getTranslations } from "next-intl/server";
import { printableName } from "@/components/games/share-image";
import { logger } from "@/lib/logger";
import { gameServerService } from "@/services/game-server.service";

/** Lời mời hiện trong ảnh và tiêu đề của link. `null` khi phòng đã đóng hoặc game server tắt. */
export async function getInvite(roomId: string) {
  const room = await gameServerService.findRoom(roomId).catch((error: unknown) => {
    logger.warn("Không lấy được thông tin phòng cho link mời", { error: String(error) });
    return null;
  });
  if (!room) return null;

  const t = await getTranslations("games");
  const game = t(`names.${room.gameId}`);
  const name = printableName(room.hostName ?? "");
  return {
    gameId: room.gameId,
    game,
    title: name ? t("invite.title", { name, game }) : t("invite.titleNoHost", { game }),
    subtitle: t("invite.subtitle"),
  };
}
