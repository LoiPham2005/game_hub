import type { CSSProperties, Ref } from "react";
import { rankOf, suitOf } from "@/games/tienlen/logic";

const RANKS = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"];
/** U+FE0E: buộc hiện dạng chữ, không thành emoji trên iOS/Android. */
const SUITS = ["♠\uFE0E", "♣\uFE0E", "♦\uFE0E", "♥\uFE0E"];
/** Hình chất bài trong khung 24 × 24, theo thứ tự bích, chuồn, rô, cơ. */
const SUIT_PATHS = [
  "M12 2C9 7 3 10 3 14.500c0 4.700 5.500 5.500 7.700 2.300C10.600 19 10 20.800 8.500 22h7c-1.500-1.200-2.100-3-2.200-5.200 2.200 3.200 7.700 2.400 7.700-2.300C21 10 15 7 12 2z",
  "M12 2a4.700 4.700 0 0 0-3.900 7.300A4.700 4.700 0 1 0 10.700 16c-.1 2.500-.7 4.500-2.200 6h7c-1.500-1.500-2.100-3.500-2.200-6a4.700 4.700 0 1 0 2.600-6.700A4.700 4.700 0 0 0 12 2z",
  "M12 1.500 20 12l-8 10.500L4 12z",
  "M12 21.500C5 16 2.500 12.500 2.500 8.500 2.500 3 9.500 1.500 12 6.500c2.500-5 9.500-3.500 9.500 2 0 4-2.500 7.500-9.500 13z",
];

export const cardLabel = (card: number) => `${RANKS[rankOf(card)]}${SUITS[suitOf(card)]}`;

export function CardBack({ style }: { style?: CSSProperties }) {
  return <span className="playing-card back" style={style} aria-hidden="true" />;
}

export function PlayingCard({
  card,
  ref,
  style,
  selected,
  marked,
  onClick,
}: {
  card: number;
  ref?: Ref<HTMLSpanElement>;
  style?: CSSProperties;
  selected?: boolean;
  /** Lá bắt buộc phải đánh. */
  marked?: boolean;
  onClick?: () => void;
}) {
  const rank = RANKS[rankOf(card)]!;
  const suit = (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d={SUIT_PATHS[suitOf(card)]} />
    </svg>
  );
  const face = (
    <>
      <span className="corner" aria-hidden="true">
        <span>{rank}</span>
        {suit}
      </span>
      <span className="pip" aria-hidden="true">
        {"JQK".includes(rank) ? (
          <span className="court">
            <svg viewBox="0 0 24 12" fill="currentColor">
              <path d="M3 11 1.500 2.500 7.500 6 12 .5 16.500 6l6-3.500L21 11z" />
            </svg>
            {rank}
          </span>
        ) : (
          suit
        )}
      </span>
    </>
  );
  const props = {
    className: "playing-card",
    "data-red": suitOf(card) >= 2,
    "data-top": rank === "2",
    "aria-label": cardLabel(card),
    style,
  };
  return onClick ? (
    <button type="button" aria-pressed={selected} data-marked={marked} onClick={onClick} {...props}>
      {face}
    </button>
  ) : (
    <span role="img" ref={ref} {...props}>
      {face}
    </span>
  );
}
