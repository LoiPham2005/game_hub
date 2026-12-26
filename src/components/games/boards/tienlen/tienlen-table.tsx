"use client";

import { Crown, Layers, Lightbulb } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { arrangeHand, playableCombos } from "@/games/tienlen/combos";
import type { TienLenMove, TienLenView } from "@/games/tienlen/game";
import {
  RANK_TWO,
  classify,
  isChop,
  playError,
  rankOf,
  topPlay,
  type TienLenPlay,
} from "@/games/tienlen/logic";
import { TurnClock } from "../../seat-list";
import { playSound } from "../../sound";
import { BoardBanner } from "../board-banner";
import { flyIn } from "../colorcards/flight";
import { seatColor, seatName, type BoardProps } from "../types";
import { useCue } from "../use-cue";
import { useMedia } from "../use-media";
import { CardBack, PlayingCard, cardLabel } from "./playing-card";
import "./tienlen.css";

/** Chỗ ngồi của đối thủ theo chiều kim đồng hồ, bắt đầu từ bên trái mình. */
const PLACES: Record<number, string[]> = {
  1: ["top"],
  2: ["left", "right"],
  3: ["left", "top", "right"],
  4: ["left", "top", "right", "bottom"],
};
const SHOWN_PLAYS = 3;

export function TienLenTable({
  view,
  snapshot,
  you,
  active,
  onMove,
}: BoardProps<TienLenView, TienLenMove>) {
  const t = useTranslations("games");
  const table = useRef<HTMLDivElement>(null);
  const isNarrow = useMedia("(max-width: 639px)");
  const [picked, setPicked] = useState<number[]>([]);
  // `null`: chưa bấm lần nào. Đổi chỗ các lá làm hoạt cảnh chia bài chạy lại, nên bấm rồi thì thôi chia.
  const [grouping, setGrouping] = useState<boolean | null>(null);
  const isGrouped = grouping === true;
  const [hintIndex, setHintIndex] = useState(0);
  // Lá đã đánh hoặc đã sang ván mới thì tự rơi khỏi lựa chọn.
  const selected = picked.filter((card) => view.hand.includes(card));

  const count = view.handCounts.length;
  const me = you !== null && you < count ? you : null;
  const others = Array.from({ length: me === null ? count : count - 1 }, (_, i) =>
    me === null ? i : (me + 1 + i) % count,
  );
  const top = topPlay(view);
  const previous = view.round.at(-2);
  const error = selected.length ? playError(selected, top?.cards ?? null, view.mustInclude) : null;
  const isPlaying = snapshot.status === "playing";
  const plays = active ? playableCombos(view.hand, top?.cards ?? null, view.mustInclude) : [];
  const isStuck = active && top !== null && plays.length === 0;
  const chop = top && previous && isChop(top.cards, previous.cards) ? chopOf(previous) : null;

  const totalLeft = view.handCounts.reduce((sum, left) => sum + left, 0);
  useCue(`${totalLeft}-${view.passed.join()}-${view.finished.length}`, () => {
    if (view.round.length === 0 && totalLeft === count * 13) playSound("shuffle");
    else if (chop) {
      playSound("slap");
      setTimeout(playSound, 120, "explode");
    } else if (view.lastPass === null && top) {
      playSound(top.cards.length > 2 || rankOf(top.cards.at(-1)!) === RANK_TWO ? "slap" : "card");
    } else playSound("step");
    if (active) setTimeout(playSound, 260, "turn");
  });

  function toggle(card: number) {
    playSound("card", 0.4);
    setPicked(
      selected.includes(card) ? selected.filter((other) => other !== card) : [...selected, card],
    );
  }

  function suggest() {
    const current = plays.findIndex((cards) => cards.join() === selected.toSorted(byValue).join());
    const next = current < 0 ? hintIndex % plays.length : (current + 1) % plays.length;
    setHintIndex(next);
    setPicked(plays[next]!);
  }

  const placeText = (seat: number) => {
    const place = view.finished.indexOf(seat) + 1;
    const left = view.handCounts[seat]!;
    return left > 0
      ? t("tienlen.lastPlace", { place, count: left })
      : t("tienlen.finished", { place });
  };

  const selectedCombo = selected.length > 0 && !error ? classify(selected) : null;
  const hint = error
    ? t(`moveErrors.${error}`)
    : selectedCombo
      ? comboName(selected)
      : isStuck
        ? t("tienlen.stuck")
        : active && !top
          ? view.mustInclude === null
            ? t("tienlen.lead")
            : t("tienlen.leadLowest", { card: cardLabel(view.mustInclude) })
          : me !== null && view.finished.includes(me)
            ? placeText(me)
            : null;

  function comboName(cards: number[]) {
    const combo = classify(cards)!;
    return t(`tienlen.combos.${combo.kind}`, { count: combo.length });
  }

  const groups = isGrouped ? arrangeHand(view.hand) : [view.hand];
  const ordered = groups.flat();
  const perRow = isNarrow && ordered.length > 8 ? Math.ceil(ordered.length / 2) : ordered.length;
  const rows = [ordered.slice(0, perRow), ordered.slice(perRow)].filter((row) => row.length > 0);
  const starts = new Set(groups.slice(1).map((group) => group[0]));

  return (
    <div className="tl-table" ref={table}>
      {others.map((seat, index) => (
        <Seat
          key={seat}
          seat={seat}
          place={PLACES[others.length]![index]!}
          view={view}
          snapshot={snapshot}
          status={view.finished.includes(seat) ? placeText(seat) : null}
        />
      ))}

      <div className="pile" role="group" aria-label={t("tienlen.table")} aria-live="polite">
        <Emblem />
        {view.round.slice(-SHOWN_PLAYS).map((play, index, shown) => (
          <Played
            key={play.cards.join()}
            play={play}
            age={shown.length - 1 - index}
            depth={view.round.length - shown.length + index}
            table={table}
          />
        ))}
        {top && (
          <p className="combo" key={`combo-${top.cards.join()}`}>
            <span className="seat-dot" style={{ "--seat": seatColor(top.seat) } as CSSProperties} />
            {comboName(top.cards)}
          </p>
        )}
      </div>

      <div className="tl-me" data-spot={me === null ? undefined : `seat-${me}`}>
        {me !== null && (
          <div
            className="tl-self"
            data-turn={isPlaying && view.turn === me}
            style={{ "--seat": seatColor(me) } as CSSProperties}
          >
            <span data-seat-anchor={me}>
              <Avatar id={snapshot.seats[me]?.avatar ?? "rat"} className="seat-avatar size-10" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="tl-hint" aria-live="polite" data-error={error !== null}>
                {hint}
              </p>
              <TurnClock game={isPlaying && view.turn === me ? snapshot.game : null} />
            </div>
          </div>
        )}
        {rows.map((row, index) => (
          <div
            key={index}
            className="card-row hand"
            role="group"
            aria-label={t("tienlen.hand")}
            data-dealing={grouping === null && view.hand.length === 13 && view.round.length === 0}
            style={
              {
                "--n": row.length,
                "--gaps": row.filter((card, place) => place > 0 && starts.has(card)).length,
              } as CSSProperties
            }
          >
            {row.map((card, place) => (
              <PlayingCard
                key={card}
                card={card}
                selected={selected.includes(card)}
                marked={active && card === view.mustInclude}
                onClick={() => toggle(card)}
                style={
                  {
                    "--order": index * perRow + place,
                    ...(starts.has(card) && place > 0 && { "--gap": "0.5rem" }),
                  } as CSSProperties
                }
              />
            ))}
          </div>
        ))}
        {me !== null && isPlaying && view.hand.length > 0 && (
          <div className="tl-actions">
            <Button
              size="lg"
              variant="secondary"
              aria-pressed={isGrouped}
              aria-label={t("tienlen.arrange")}
              title={t("tienlen.arrange")}
              onClick={() => setGrouping(!isGrouped)}
            >
              <Layers className="size-5" aria-hidden="true" />
            </Button>
            <Button
              size="lg"
              variant="secondary"
              data-urgent={isStuck}
              disabled={!active || !top}
              onClick={() => {
                setPicked([]);
                onMove({ type: "pass" });
              }}
            >
              {t("tienlen.pass")}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled={plays.length === 0}
              onClick={suggest}
              aria-label={t("tienlen.suggest")}
            >
              <Lightbulb className="size-5 sm:mr-1.5" aria-hidden="true" />
              <span className="max-sm:hidden">{t("tienlen.suggest")}</span>
            </Button>
            <Button
              size="lg"
              className="play"
              disabled={!active || selected.length === 0 || error !== null}
              onClick={() => onMove({ type: "play", cards: selected })}
            >
              {t("tienlen.play")}
            </Button>
          </div>
        )}
      </div>

      {chop && (
        <div key={top!.cards.join()} className="chop">
          <BoardBanner tone="danger">{t(`tienlen.chops.${chop}`)}</BoardBanner>
        </div>
      )}
      {view.finished.length > 0 && isPlaying && (
        <BoardBanner key={`finish-${view.finished.length}`} tone="gold">
          {t("tienlen.finishes", {
            name: seatName(snapshot, view.finished.at(-1)!),
            place: view.finished.length,
          })}
        </BoardBanner>
      )}
    </div>
  );
}

const byValue = (a: number, b: number) => a - b;

function chopOf({ cards }: TienLenPlay): "two" | "pairTwo" | "bomb" {
  if (rankOf(cards[0]!) !== RANK_TWO) return "bomb";
  return cards.length === 1 ? "two" : "pairTwo";
}

/** Một đối thủ: mặt, tên, xấp bài úp hoặc bài còn lại lúc lật. */
function Seat({
  seat,
  place,
  view,
  snapshot,
  status,
}: {
  seat: number;
  place: string;
  view: TienLenView;
  snapshot: BoardProps<TienLenView, TienLenMove>["snapshot"];
  status: string | null;
}) {
  const t = useTranslations("games.tienlen");
  const left = view.handCounts[seat]!;
  const isTurn = view.turn === seat && snapshot.status === "playing";
  const revealed = view.revealed?.[seat] ?? [];
  return (
    <div
      className="tl-seat"
      data-place={place}
      data-spot={`seat-${seat}`}
      data-turn={isTurn}
      data-passed={view.passed[seat]}
      style={{ "--seat": seatColor(seat) } as CSSProperties}
    >
      <span className="face" data-seat-anchor={seat}>
        {view.finished[0] === seat && <Crown className="crown" aria-hidden="true" />}
        <Avatar id={snapshot.seats[seat]?.avatar ?? "rat"} className="seat-avatar size-12" />
        {left > 0 && (
          <b className="count" data-low={left <= 2} title={t("cards", { count: left })}>
            {left}
          </b>
        )}
        {view.passed[seat] && <span className="bubble">{t("passed")}</span>}
      </span>
      <p className="name">{seatName(snapshot, seat)}</p>
      {isTurn && <TurnClock game={snapshot.game} />}
      {status && <p className="place">{status}</p>}
      {revealed.length > 0 ? (
        <div className="card-row small" style={{ "--n": revealed.length } as CSSProperties}>
          {revealed.map((card) => (
            <PlayingCard key={card} card={card} />
          ))}
        </div>
      ) : (
        left > 0 && (
          <div className="backs" aria-hidden="true">
            {Array.from({ length: left }, (_, index) => (
              <CardBack
                key={index}
                style={{ "--turn": `${(index - (left - 1) / 2) * 5}deg` } as CSSProperties}
              />
            ))}
          </div>
        )
      )}
    </div>
  );
}

/** Bộ bài vừa đánh bay từ chỗ người đánh ra giữa chiếu. */
function Played({
  play,
  age,
  depth,
  table,
}: {
  play: TienLenPlay;
  age: number;
  depth: number;
  table: RefObject<HTMLDivElement | null>;
}) {
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const from = table.current?.querySelector(`[data-spot="seat-${play.seat}"]`);
    if (!from) return;
    const { left, top, width, height } = from.getBoundingClientRect();
    const start = new DOMRect(left + width / 2 - 30, top + height / 2 - 40, 60, 80);
    row.current!.querySelectorAll<HTMLElement>(".playing-card").forEach((card, index) => {
      flyIn(card, start, { delay: index * 45, duration: 340, turn: 30 - index * 9 });
    });
    // Chỉ bay một lần lúc bộ bài vừa ra.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      ref={row}
      className="card-row"
      data-age={age}
      style={
        {
          "--n": play.cards.length,
          // Mỗi bộ nằm lệch một kiểu như ném tay, nhưng vẽ lại thì không nhảy chỗ.
          "--tilt": `${((depth * 37) % 13) - 6}deg`,
          "--shift": `${((depth * 53) % 9) - 4}`,
        } as CSSProperties
      }
    >
      {play.cards.map((card) => (
        <PlayingCard key={card} card={card} />
      ))}
    </div>
  );
}

/** Hoa văn in chìm giữa chiếu cói. */
function Emblem() {
  return (
    <svg viewBox="-50 -50 100 100" className="emblem" aria-hidden="true">
      <circle r="46" />
      <circle r="41" />
      {Array.from({ length: 12 }, (_, index) => (
        <path
          key={index}
          transform={`rotate(${index * 30})`}
          d="M0-40C7-31 7-23 0-16-7-23-7-31 0-40ZM0-14C4-10 4-6 0-2-4-6-4-10 0-14Z"
        />
      ))}
    </svg>
  );
}
