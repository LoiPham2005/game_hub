import { playSound } from "@/components/games/sound";
import { entryAt, glide, landingOf } from "./wheel";

const SPIN_MS = 6_600;
const TICK_GAP_MS = 38;

type Spin = {
  from: number;
  index: number;
  count: number;
  direction: 1 | -1;
  /** `bend` là độ lưỡi kim đang bị gạt lệch. */
  onFrame: (rotation: number, bend: number) => void;
  onStop: () => void;
};

/** Quay tới mục `index` kèm tiếng lách cách; trả hàm dừng giữa chừng. */
export function startSpin({ from, index, count, direction, onFrame, onStop }: Spin): () => void {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const within = 0.1 + Math.random() * 0.8;
  const to = landingOf({ from, index, count, within, turns: calm ? 1 : 7, direction });
  const length = calm ? 1_600 : SPIN_MS + Math.random() * 900;
  const started = performance.now();
  let last = entryAt(from, count);
  let [lastTick, bend, frame] = [0, 0, 0];
  playSound("whoosh", 0.6);

  const step = (now: number) => {
    const share = Math.max(0, (now - started) / length);
    const angle = from + (to - from) * glide(share);
    const current = entryAt(angle, count);
    // Lưỡi kim bật lên mỗi khi gạt qua một vạch rồi nảy về.
    bend *= 0.82;
    if (current !== last) {
      last = current;
      bend = -26 * direction;
      if (now - lastTick > TICK_GAP_MS) {
        lastTick = now;
        playSound("wood", 0.4);
      }
    }
    onFrame(angle, share < 1 ? bend : 0);
    if (share < 1) frame = requestAnimationFrame(step);
    else onStop();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
