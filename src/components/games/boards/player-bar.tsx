import type { ReactNode } from "react";
import type { RoomSnapshot } from "@/games/protocol";
import { cn } from "@/lib/cn";
import { seatName } from "./types";

/** Dải tên cạnh bàn: ai cầm quân nào, đang tới lượt ai. */
export function PlayerBar({
  snapshot,
  seat,
  icon,
  children,
}: {
  snapshot: RoomSnapshot;
  seat: number;
  icon: ReactNode;
  children?: ReactNode;
}) {
  const onTurn = snapshot.game?.turnSeat === seat;
  return (
    <div
      className={cn(
        "flex min-h-11 items-center gap-2.5 rounded-token-md border-2 border-transparent px-2.5 py-1",
        onTurn && "border-brand bg-surface",
      )}
    >
      <span data-seat-anchor={seat} className="flex-none">
        {icon}
      </span>
      <span className="max-w-[45%] truncate font-semibold">{seatName(snapshot, seat)}</span>
      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-2 text-sm text-muted">
        {children}
      </div>
    </div>
  );
}
