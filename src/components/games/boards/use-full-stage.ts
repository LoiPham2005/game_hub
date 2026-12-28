import { useEffect, useState, useSyncExternalStore } from "react";

const watchPointer = (onChange: () => void) => {
  const query = matchMedia("(pointer: coarse)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const isCoarse = () => matchMedia("(pointer: coarse)").matches;

/** Bàn mở kín màn hình: điện thoại tự mở khi vào ván, máy tính thì chờ bấm nút. */
export function useFullStage(isPlaying: boolean, isPlayer: boolean) {
  const [wantsFull, setWantsFull] = useState<boolean | null>(null);
  const isPhone = useSyncExternalStore(watchPointer, isCoarse, () => false);
  const isFull = isPlaying && (wantsFull ?? (isPhone && isPlayer));

  useEffect(() => {
    if (!isFull) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = overflow);
  }, [isFull]);

  return [isFull, setWantsFull] as const;
}
