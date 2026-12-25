import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { renderShareImage, SHARE_IMAGE_SIZE } from "@/components/games/share-image";
import { isGameId } from "@/games/catalog";

export const size = SHARE_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  if (!isGameId(gameId)) notFound();
  const [t, tCommon] = await Promise.all([
    getTranslations("games"),
    getTranslations("common.metadata"),
  ]);
  return renderShareImage({
    gameId,
    brand: tCommon("title"),
    title: t(`names.${gameId}`),
    subtitle: t(`taglines.${gameId}`),
  });
}
