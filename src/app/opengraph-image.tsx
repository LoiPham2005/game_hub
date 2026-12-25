import { getTranslations } from "next-intl/server";
import { renderShareImage, SHARE_IMAGE_SIZE } from "@/components/games/share-image";

export const size = SHARE_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image() {
  const [t, tCommon] = await Promise.all([
    getTranslations("games.home"),
    getTranslations("common.metadata"),
  ]);
  return renderShareImage({
    brand: tCommon("title"),
    title: t("title"),
    subtitle: t("shareSubtitle"),
  });
}
