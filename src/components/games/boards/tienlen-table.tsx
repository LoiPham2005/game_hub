"use client";

import { useTranslations } from "next-intl";
import { useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import type { TienLenMove, TienLenView } from "@/games/tienlen/game";
import { playError, topPlay } from "@/games/tienlen/logic";
import { PlayingCard, cardLabel } from "./playing-card";
import { seatColor, seatName, type BoardProps } from "./types";

export function TienLenTable({
  view,
  snapshot,
  you,
  active,
  onMove,
}: BoardProps<TienLenView, TienLenMove>) {
  const t = useTranslations("games");
  const [picked, setPicked] = useState<number[]>([]);
  // Lá đã đánh hoặc đã sang ván mới thì tự rơi khỏi lựa chọn.
  const selected = picked.filter((card) => view.hand.includes(card));

  const count = view.handCounts.length;
  const seated = you !== null && you < count;
  const others = Array.from({ length: seated ? count - 1 : count }, (_, i) =>
    seated ? (you + 1 + i) % count : i,
  );
  const top = topPlay(view);
  const error = selected.length ? playError(selected, top?.cards ?? null, view.mustInclude) : null;

  function toggle(card: number) {
    setPicked(
      selected.includes(card) ? selected.filter((other) => other !== card) : [...selected, card],
    );
  }

  const seatStatus = (seat: number) => {
    const place = view.finished.indexOf(seat);
    const left = view.handCounts[seat]!;
    if (place >= 0) {
      return left > 0
        ? t("tienlen.lastPlace", { place: place + 1, count: left })
        : t("tienlen.finished", { place: place + 1 });
    }
    if (view.passed[seat]) return t("tienlen.passed");
    return t("tienlen.cards", { count: left });
  };

  const hint = error
    ? t(`moveErrors.${error}`)
    : active && !top
      ? view.mustInclude === null
        ? t("tienlen.lead")
        : t("tienlen.leadLowest", { card: cardLabel(view.mustInclude) })
      : null;

  return (
    <div className="mat">
      <div className="flex items-start justify-evenly gap-3">
        {others.map((seat) => (
          <div key={seat} className="min-w-0 flex-1 text-center">
            <p
              className={`flex items-center justify-center gap-1.5 text-sm font-bold ${view.turn === seat && snapshot.status === "playing" ? "underline decoration-2 underline-offset-4" : ""}`}
            >
              <span
                className="seat-dot"
                style={{ "--seat": seatColor(seat) } as CSSProperties}
                aria-hidden="true"
              />
              <span className="truncate">{seatName(snapshot, seat)}</span>
            </p>
            <p className="mt-0.5 text-sm font-medium tabular-nums">{seatStatus(seat)}</p>
            {view.revealed && view.revealed[seat]!.length > 0 && (
              <div
                className="card-row small mt-2"
                style={{ "--n": view.revealed[seat]!.length } as CSSProperties}
              >
                {view.revealed[seat]!.map((card) => (
                  <PlayingCard key={card} card={card} small />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="pile" role="group" aria-label={t("tienlen.table")} aria-live="polite">
        {view.round.slice(-2).map((played, i, shown) => (
          <div
            key={played.cards.join()}
            className="card-row"
            data-age={shown.length - 1 - i}
            style={{ "--n": played.cards.length } as CSSProperties}
          >
            {played.cards.map((card) => (
              <PlayingCard key={card} card={card} />
            ))}
          </div>
        ))}
      </div>

      <div>
        <p className="mb-5 min-h-6 text-center text-sm font-semibold" aria-live="polite">
          {hint ?? (seated && view.finished.includes(you) ? seatStatus(you) : null)}
        </p>
        {view.hand.length > 0 && (
          <div
            className="card-row hand"
            role="group"
            aria-label={t("tienlen.hand")}
            style={{ "--n": view.hand.length } as CSSProperties}
          >
            {view.hand.map((card) => (
              <PlayingCard
                key={card}
                card={card}
                selected={selected.includes(card)}
                onClick={() => toggle(card)}
              />
            ))}
          </div>
        )}
        {seated && snapshot.status === "playing" && view.hand.length > 0 && (
          <div className="mt-4 flex justify-center gap-2">
            <Button
              size="lg"
              variant="secondary"
              className="px-3.5 sm:px-5"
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
              className="px-3.5 sm:px-5"
              disabled={selected.length === 0}
              onClick={() => setPicked([])}
            >
              {t("tienlen.clear")}
            </Button>
            <Button
              size="lg"
              className="px-6 sm:px-7"
              disabled={!active || selected.length === 0 || error !== null}
              onClick={() => onMove({ type: "play", cards: selected })}
            >
              {t("tienlen.play")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
