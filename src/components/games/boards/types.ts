import type { RoomSnapshot } from "@/games/protocol";

/** Khung hình của game chạy liên tục. Đi thẳng tới bàn chơi, không qua state của React. */
export type LiveFeed = {
  latest: () => unknown;
  push: (view: unknown) => void;
  subscribe: (listener: () => void) => () => void;
};

export type BoardProps<View, Move> = {
  view: View;
  snapshot: RoomSnapshot;
  /** Ghế của người xem, `null` nếu là khán giả. */
  you: number | null;
  /** Đang tới lượt mình và được phép đi. */
  active: boolean;
  onMove: (move: Move) => void;
  live: LiveFeed;
};

/** Tên theo ghế; ván xong thì lấy từ kết quả vì ghế có thể đã đổi người. */
export function seatName(snapshot: RoomSnapshot, seat: number): string {
  return snapshot.result?.names[seat] ?? snapshot.seats[seat]?.name ?? "—";
}

export const seatColor = (seat: number) => `var(--seat-${seat})`;
