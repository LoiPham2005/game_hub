import { rankOf, suitOf } from "@/games/tienlen/logic";

const RANKS = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"];
/** U+FE0E: buộc hiện dạng chữ, không thành emoji trên iOS/Android. */
const SUITS = ["♠\uFE0E", "♣\uFE0E", "♦\uFE0E", "♥\uFE0E"];

export const cardLabel = (card: number) => `${RANKS[rankOf(card)]}${SUITS[suitOf(card)]}`;

export function PlayingCard({
  card,
  small,
  selected,
  onClick,
}: {
  card: number;
  small?: boolean;
  selected?: boolean;
  onClick?: () => void;
}) {
  const face = (
    <>
      <span className="corner" aria-hidden="true">
        <span>{RANKS[rankOf(card)]}</span>
        <span>{SUITS[suitOf(card)]}</span>
      </span>
      <span className="pip" aria-hidden="true">
        {SUITS[suitOf(card)]}
      </span>
    </>
  );
  const props = {
    className: `playing-card${small ? " small" : ""}`,
    "data-red": suitOf(card) >= 2,
    "aria-label": cardLabel(card),
  };
  return onClick ? (
    <button type="button" aria-pressed={selected} onClick={onClick} {...props}>
      {face}
    </button>
  ) : (
    <span role="img" {...props}>
      {face}
    </span>
  );
}
