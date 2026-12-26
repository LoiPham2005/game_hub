"use client";

import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import "./duel.css";

/** Xem lại ván: chỉ số nước đang xem (0 là bàn lúc chưa đi); có nước mới thì tự về bàn thật. */
export function useReview(last: number) {
  const [review, setReview] = useState<{ index: number; last: number } | null>(null);
  const index = review?.last === last ? review.index : last;
  return {
    index,
    isLive: index === last,
    show: (next: number) => setReview(next >= last ? null : { index: Math.max(0, next), last }),
  };
}

/** Khung ván cờ hai người: bàn ở giữa, biên bản và kiểu bàn ở bên cạnh hoặc bên dưới. */
export function Duel({
  game,
  skin,
  board,
  moves,
  review,
  status,
  children,
}: {
  game: "chess" | "xiangqi" | "caro";
  skin: string;
  board: ReactNode;
  /** Tên từng nước đã đi, theo thứ tự. */
  moves: string[];
  review: ReturnType<typeof useReview>;
  /** Kết cục của ván, còn hiện sau khi chữ giữa bàn tan. */
  status: ReactNode;
  /** Chỗ đổi kiểu bàn. */
  children: ReactNode;
}) {
  return (
    <div className="duel" data-game={game} data-skin={skin}>
      <div className="duel-grid">
        <div className="board-frame">{board}</div>
        <aside className="duel-side">
          <p className="duel-status" aria-live="polite">
            {status}
          </p>
          <MoveList moves={moves} review={review} />
          <div className="duel-styles">{children}</div>
        </aside>
      </div>
    </div>
  );
}

function MoveList({
  moves,
  review: { index, isLive, show },
}: {
  /** Tên từng nước đã đi, theo thứ tự. */
  moves: string[];
  review: ReturnType<typeof useReview>;
}) {
  const t = useTranslations("games.duel");
  const listRef = useRef<HTMLOListElement>(null);

  // Cuộn riêng danh sách, không kéo cả trang theo.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !item) return;
    list.scrollTo({
      left: item.offsetLeft - list.clientWidth / 2,
      top: item.offsetTop - list.clientHeight / 2,
    });
  }, [index, moves.length]);

  const steps = [
    { label: t("first"), Icon: ChevronFirst, to: 0, off: index === 0 },
    { label: t("previous"), Icon: ChevronLeft, to: index - 1, off: index === 0 },
    { label: t("next"), Icon: ChevronRight, to: index + 1, off: isLive },
    { label: t("latest"), Icon: ChevronLast, to: moves.length, off: isLive },
  ];
  return (
    <div className="moves" role="group" aria-label={t("moves")}>
      <ol ref={listRef}>
        {moves.length === 0 && <li className="empty">{t("noMoves")}</li>}
        {moves.map((text, place) => (
          <li key={place}>
            {place % 2 === 0 && <span className="number">{place / 2 + 1}.</span>}
            <button
              type="button"
              aria-current={place + 1 === index ? "step" : undefined}
              onClick={() => show(place + 1)}
            >
              {text}
            </button>
          </li>
        ))}
      </ol>
      <div className="steps">
        {steps.map(({ label, Icon, to, off }) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            title={label}
            disabled={off}
            onClick={() => show(to)}
          >
            <Icon className="size-5" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
