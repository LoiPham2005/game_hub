import { getTranslations } from "next-intl/server";
import { renderShareImage, SHARE_IMAGE_SIZE } from "@/components/games/share-image";
import { getInvite } from "./invite";

export const size = SHARE_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  const [invite, t, tCommon] = await Promise.all([
    getInvite(roomId),
    getTranslations("games.home"),
    getTranslations("common.metadata"),
  ]);
  const brand = tCommon("title");
  // Phòng đã đóng: vẫn trả ảnh chung của trang, đừng để link cũ hiện khung ảnh vỡ.
  return renderShareImage(
    invite ? { brand, ...invite } : { brand, title: t("title"), subtitle: t("shareSubtitle") },
  );
}
