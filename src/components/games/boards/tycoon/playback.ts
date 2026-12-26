"use client";

import { useEffect, useRef, useState } from "react";
import { JAIL } from "@/games/tycoon/board";
import type { TycoonEvent, TycoonView } from "@/games/tycoon/logic";
import { eventMs, replay, sceneOf, type Scene } from "@/games/tycoon/timeline";

export type Playback = {
  scene: Scene;
  /** Việc đang chiếu, `null` là đã chiếu hết. */
  event: TycoonEvent | null;
  /** Đổi mỗi lần sang việc khác, để hoạt cảnh chạy lại từ đầu. */
  key: number;
  /** Tiền của từng ghế vừa thêm bớt bao nhiêu vì việc này. */
  deltas: number[];
  /** Người đang đi trong cảnh đang chiếu. */
  turn: number;
  /** Nước mới nhất đã chiếu xong; đang chiếu dở thì `null`. */
  settledSeq: number | null;
};

/**
 * Server gửi thẳng kết quả của cả nước đi; ở đây chiếu lại từng việc theo thứ tự rồi mới dừng ở kết
 * quả đó. Vào giữa ván hoặc lỡ mất nước nào thì nhảy luôn tới hiện tại.
 */
export function usePlayback(view: TycoonView): Playback {
  const [shown, setShown] = useState<Playback>(() => still(view, 0));
  const latest = useRef(view);
  const keyRef = useRef(0);

  useEffect(() => {
    const previous = latest.current;
    latest.current = view;
    if (view.seq === previous.seq) return;

    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, next: () => Playback) =>
      timers.push(setTimeout(() => setShown(next()), ms));
    let clock = 0;
    if (view.seq === previous.seq + 1 && !document.hidden) {
      let scene = sceneOf(previous);
      for (const event of view.events) {
        const before = scene;
        scene = replay(scene, event, JAIL);
        const after = scene;
        at(clock, () => ({
          scene: after,
          event,
          key: ++keyRef.current,
          deltas: after.money.map((money, seat) => money - before.money[seat]!),
          turn: previous.turn,
          settledSeq: null,
        }));
        clock += eventMs(event);
      }
    }
    at(clock, () => still(view, ++keyRef.current));
    return () => timers.forEach(clearTimeout);
    // Chỉ chạy khi có nước mới: đổi tên, vào ra phòng cũng gửi lại `view` nhưng không có gì để chiếu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.seq]);

  return shown;
}

function still(view: TycoonView, key: number): Playback {
  return {
    scene: sceneOf(view),
    event: null,
    key,
    deltas: view.players.map(() => 0),
    turn: view.turn,
    settledSeq: view.seq,
  };
}
