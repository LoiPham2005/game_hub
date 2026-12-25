"use client";

import { ChessKnight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LudoMove, LudoView } from "@/games/ludo/game";
import { STABLE, TRACK_LENGTH } from "@/games/ludo/logic";
import { homePoint, piecePoint, stableCenter, trackPoint, type Point } from "./ludo-geometry";
import { seatColor, seatName, type BoardProps } from "./types";

const STEP_MS = 110;
const AUTO_MOVE_MS = 700;

const PIPS: Record<number, Point[]> = {
  1: [[2, 2]],
  2: [
    [1, 1],
    [3, 3],
  ],
  3: [
    [1, 1],
    [2, 2],
    [3, 3],
  ],
  4: [
    [1, 1],
    [1, 3],
    [3, 1],
    [3, 3],
  ],
  5: [
    [1, 1],
    [1, 3],
    [2, 2],
    [3, 1],
    [3, 3],
  ],
  6: [
    [1, 1],
    [1, 3],
    [2, 1],
    [2, 3],
    [3, 1],
    [3, 3],
  ],
};

export function LudoBoard({ view, snapshot, you, active, onMove }: BoardProps<LudoView, LudoMove>) {
  const t = useTranslations("games.ludo");
  // Xoay bàn để chuồng của mình luôn ở góc dưới bên trái.
  const offset = you === null || view.corners[you] === undefined ? 0 : 2 - view.corners[you];
  const seatAtCorner = (corner: number) =>
    view.corners.findIndex((c) => (c + offset + 4) % 4 === corner);
  const cornerColor = (corner: number) => {
    const seat = seatAtCorner(corner);
    return seat < 0 ? "#d9d4c5" : seatColor(seat);
  };

  const canRoll = active && view.phase === "roll";
  const movable = active ? view.movable : [];
  const onlyPiece = movable.length === 1 ? movable[0]! : null;

  // Chỉ có một ngựa đi được thì đi luôn, đỡ một cú bấm thừa.
  useEffect(() => {
    if (onlyPiece === null) return;
    const timer = setTimeout(() => onMove({ type: "step", piece: onlyPiece }), AUTO_MOVE_MS);
    return () => clearTimeout(timer);
  }, [onlyPiece, onMove]);

  return (
    <div>
      <svg
        viewBox="-0.3 -0.3 15.6 15.6"
        className="ludo-board"
        role="group"
        aria-label={t("board")}
      >
        {[0, 1, 2, 3].map((corner) => {
          const [row, col] = stableCenter(corner);
          const color = cornerColor(corner);
          return (
            <g key={corner}>
              <rect x={col - 2.4} y={row - 2.4} width="5.8" height="5.8" rx="0.6" fill={color} />
              <circle cx={col + 0.5} cy={row + 0.5} r="2.25" fill="#fffdf6" />
              {[1, 2, 3, 4, 5, 6].map((level) => {
                const [r, c] = homePoint(corner, level);
                return (
                  <g key={level}>
                    <rect
                      x={c + 0.06}
                      y={r + 0.06}
                      width="0.88"
                      height="0.88"
                      rx="0.16"
                      fill={color}
                    />
                    <text
                      x={c + 0.5}
                      y={r + 0.69}
                      textAnchor="middle"
                      fontSize="0.55"
                      fontWeight="800"
                      fill="#fff"
                    >
                      {level}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {Array.from({ length: TRACK_LENGTH }, (_, index) => {
          const [row, col] = trackPoint(index);
          const isStart = index % 14 === 0;
          return (
            <circle
              key={index}
              cx={col + 0.5}
              cy={row + 0.5}
              r="0.42"
              fill={isStart ? cornerColor(index / 14) : "#fffdf6"}
              stroke={index % 14 === 13 ? cornerColor(((index + 1) / 14) % 4) : "#8d8672"}
              strokeWidth={index % 14 === 13 ? 0.14 : 0.05}
            />
          );
        })}

        {view.pieces.flatMap((row, seat) =>
          row.map((progress, piece) => (
            <Horse
              key={`${seat}-${piece}`}
              corner={(view.corners[seat]! + offset + 4) % 4}
              seat={seat}
              piece={piece}
              progress={progress}
              movable={seat === you && movable.includes(piece)}
              label={`${seatName(snapshot, seat)}, ${t("piece", { number: piece + 1 })}`}
              onPick={() => onMove({ type: "step", piece })}
            />
          )),
        )}
      </svg>

      <div className="mx-auto mt-4 flex min-h-16 max-w-xl items-center justify-center gap-4">
        {view.roll && (
          <svg
            key={view.roll.count}
            viewBox="0 0 4 4"
            className="die"
            data-rolled="true"
            role="img"
            aria-label={String(view.roll.value)}
          >
            {PIPS[view.roll.value]!.map(([y, x]) => (
              <circle key={`${x}${y}`} cx={x} cy={y} r="0.38" fill={seatColor(view.roll!.seat)} />
            ))}
          </svg>
        )}
        {canRoll ? (
          <Button size="lg" autoFocus onClick={() => onMove({ type: "roll" })}>
            {t("roll")}
          </Button>
        ) : (
          view.roll && (
            <p className="font-medium" aria-live="polite">
              {movable.length > 0
                ? t("choose", { value: view.roll.value })
                : t("rolled", {
                    name: seatName(snapshot, view.roll.seat),
                    value: view.roll.value,
                  })}
            </p>
          )
        )}
      </div>
    </div>
  );
}

/** Quân ngựa tự bước từng ô tới vị trí mới; bị đá thì về thẳng chuồng. */
function Horse({
  corner,
  seat,
  piece,
  progress,
  movable,
  label,
  onPick,
}: {
  corner: number;
  seat: number;
  piece: number;
  progress: number;
  movable: boolean;
  label: string;
  onPick: () => void;
}) {
  const [shown, setShown] = useState(progress);

  useEffect(() => {
    if (shown === progress) return;
    const jump = progress < shown || shown === STABLE;
    const timer = setTimeout(() => setShown(jump ? progress : shown + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [shown, progress]);

  const [row, col] = piecePoint(corner, piece, shown);
  return (
    <g
      className="ludo-piece"
      style={{ transform: `translate(${col + 0.5}px, ${row + 0.5}px)` }}
      data-movable={movable}
      {...(movable
        ? {
            role: "button",
            tabIndex: 0,
            onClick: onPick,
            onKeyDown: (event: React.KeyboardEvent) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onPick();
            },
          }
        : { role: "img" })}
      aria-label={label}
    >
      {movable && (
        <circle className="halo" r="0.5" fill="none" stroke="#221803" strokeWidth="0.1" />
      )}
      <circle cy="0.05" r="0.43" fill="#00000040" />
      <circle r="0.42" fill={seatColor(seat)} stroke="#fff" strokeWidth="0.07" />
      <ChessKnight x={-0.29} y={-0.3} width={0.58} height={0.58} color="#fff" strokeWidth={2.4} />
    </g>
  );
}
