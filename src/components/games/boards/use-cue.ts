import { useEffect, useRef } from "react";

/** Gọi `cue` mỗi khi `key` đổi; lúc mới vào phòng thì im. */
export function useCue(key: string | number, cue: () => void): void {
  const latest = useRef(cue);
  const heard = useRef(key);
  useEffect(() => {
    latest.current = cue;
  });
  useEffect(() => {
    if (heard.current === key) return;
    heard.current = key;
    latest.current();
  }, [key]);
}
