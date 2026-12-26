import type { ReactNode } from "react";

/** Chữ lớn bật lên giữa bàn rồi tự tan. Đổi `key` để diễn lại. */
export function BoardBanner({
  tone,
  children,
}: {
  tone: "danger" | "gold" | "calm";
  children: ReactNode;
}) {
  return (
    <div className="board-banner" data-tone={tone} aria-hidden="true">
      <span>{children}</span>
    </div>
  );
}
