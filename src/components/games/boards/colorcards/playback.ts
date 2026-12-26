"use client";

import { useEffect, useRef, useState } from "react";
import type { ColorView } from "@/games/colorcards/game";
import type { ColorEvent } from "@/games/colorcards/logic";
import { eventMs, replay, sceneOf, type Scene } from "@/games/colorcards/timeline";

export type Playback = {
  scene: Scene;
  /** Việc đang chiếu, `null` là đã chiếu hết. */
  event: ColorEvent | null;
  /** Đổi mỗi lần sang việc khác, để hoạt cảnh chạy lại từ đầu. */
  key: number;
  settled: boolean;
};

const still = (view: ColorView, key: number): Playback => ({
  scene: sceneOf(view),
  event: null,
  key,
  settled: true,
});

/** Trước khi chia: tay ai cũng trống. */
const emptyScene = (view: ColorView): Scene => ({
  ...sceneOf(view),
  hand: [],
  handCounts: view.handCounts.map(() => 0),
  recent: [],
});

const opening = (view: ColorView): Playback =>
  view.seq === 0
    ? { scene: emptyScene(view), event: null, key: 0, settled: false }
    : still(view, 0);

/**
 * Server gửi thẳng kết quả của cả nước đi; ở đây chiếu lại từng việc rồi mới dừng ở kết quả đó.
 * Vào giữa ván hoặc lỡ mất nước nào thì nhảy luôn tới hiện tại.
 */
export function usePlayback(view: ColorView, you: number | null): Playback {
  const [shown, setShown] = useState<Playback>(() => opening(view));
  const latest = useRef<ColorView | null>(null);
  const keyRef = useRef(0);

  useEffect(() => {
    const previous = latest.current;
    latest.current = view;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, next: () => Playback) =>
      timers.push(setTimeout(() => setShown(next()), ms));

    const after = sceneOf(view);
    const isDeal = view.seq === 0;
    let clock = 0;
    if ((isDeal || view.seq === (previous?.seq ?? NaN) + 1) && !document.hidden) {
      // Người vừa đi vẫn được tô sáng cho tới khi chiếu xong.
      let scene = isDeal ? emptyScene(view) : sceneOf(previous!);
      if (isDeal) {
        const table = scene;
        at(0, () => ({ scene: table, event: null, key: ++keyRef.current, settled: false }));
      }
      for (const event of view.events) {
        scene = replay(scene, event, you, after);
        const frame = scene;
        at(clock + (isDeal ? 60 : 0), () => ({
          scene: frame,
          event,
          key: ++keyRef.current,
          settled: false,
        }));
        clock += eventMs(event);
      }
    }
    at(clock, () => still(view, ++keyRef.current));
    return () => timers.forEach(clearTimeout);
    // Chỉ chạy khi có nước mới; đổi tên, vào ra phòng cũng gửi lại `view` nhưng không có gì để chiếu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.seq, you]);

  return shown;
}
