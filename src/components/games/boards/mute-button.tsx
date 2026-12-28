import { Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { setMuted, useMuted } from "../sound";

/** Tắt mở âm thanh ngay trên bàn, vì mở kín màn hình thì không thấy nút của phòng. */
export function MuteButton() {
  const t = useTranslations("games.room");
  const isMuted = useMuted();
  const label = t(isMuted ? "unmute" : "mute");
  return (
    <button type="button" aria-label={label} title={label} onClick={() => setMuted(!isMuted)}>
      {isMuted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
    </button>
  );
}
