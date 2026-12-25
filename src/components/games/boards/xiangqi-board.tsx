"use client";

import { useTranslations } from "next-intl";
import type { XiangqiView } from "@/games/xiangqi/game";
import type { XiangqiMove } from "@/games/xiangqi/logic";
import { PieceBoard } from "./piece-board";
import { PlayerBar } from "./player-bar";
import type { BoardProps } from "./types";

type PieceKind = "k" | "a" | "b" | "n" | "r" | "c" | "p";

const GLYPHS: Record<string, string> = {
  K: "帥",
  A: "仕",
  B: "相",
  N: "傌",
  R: "俥",
  C: "炮",
  P: "兵",
  k: "將",
  a: "士",
  b: "象",
  n: "馬",
  r: "車",
  c: "砲",
  p: "卒",
};
/** Chỗ đứng ban đầu của pháo và tốt, đánh dấu bằng bốn góc nhỏ. */
const MARKS = [2, 7]
  .flatMap((row) => [1, 7].map((col) => [row, col]))
  .concat([3, 6].flatMap((row) => [0, 2, 4, 6, 8].map((col) => [row, col])));

function Disc({ letter }: { letter: string }) {
  return (
    <span className="disc" data-side={letter === letter.toUpperCase() ? "red" : "black"}>
      {GLYPHS[letter]}
    </span>
  );
}

/** Đường kẻ: quân đứng ở giao điểm nên lưới lệch nửa ô so với ô bấm. */
function Lines() {
  const corners = MARKS.flatMap(([row, col]) =>
    [-1, 1].flatMap((sx) =>
      col! + sx < 0 || col! + sx > 8
        ? []
        : [-1, 1].map((sy) => {
            const [x, y] = [col! + 0.5 + sx * 0.09, row! + 0.5 + sy * 0.09];
            return `M${x + sx * 0.16} ${y}H${x}V${y + sy * 0.16}`;
          }),
    ),
  );
  return (
    <svg viewBox="0 0 9 10" className="absolute inset-0 size-full" aria-hidden="true">
      <g fill="none" stroke="#6b3d16" strokeWidth="0.03">
        {Array.from({ length: 10 }, (_, row) => (
          <path key={row} d={`M0.5 ${row + 0.5}H8.5`} />
        ))}
        {Array.from({ length: 9 }, (_, col) => (
          <path
            key={col}
            // Hai biên chạy suốt, các cột giữa đứt ở sông.
            d={
              col === 0 || col === 8
                ? `M${col + 0.5} 0.5V9.5`
                : `M${col + 0.5} 0.5V4.5M${col + 0.5} 5.5V9.5`
            }
          />
        ))}
        <path d="M3.5 0.5L5.5 2.5M5.5 0.5L3.5 2.5M3.5 7.5L5.5 9.5M5.5 7.5L3.5 9.5" />
        <path d={corners.join("")} />
        <rect x="0.38" y="0.38" width="8.24" height="9.24" strokeWidth="0.07" />
      </g>
    </svg>
  );
}

export function XiangqiBoard({
  view,
  snapshot,
  you,
  onMove,
}: BoardProps<XiangqiView, XiangqiMove>) {
  const t = useTranslations("games.xiangqi");
  const tChess = useTranslations("games.chess");
  const youAreBlack = you !== null && you < 2 && you !== view.redSeat;

  const bar = (side: "red" | "black") => (
    <PlayerBar
      snapshot={snapshot}
      seat={side === "red" ? view.redSeat : 1 - view.redSeat}
      icon={
        <span className="xiangqi-icon" aria-hidden="true">
          <Disc letter={side === "red" ? "K" : "k"} />
        </span>
      }
    >
      <span>{t(side)}</span>
    </PlayerBar>
  );

  return (
    <div className="board-frame">
      {bar(youAreBlack ? "red" : "black")}
      <PieceBoard
        className="xiangqi-board"
        board={view.board}
        cols={9}
        flipped={youAreBlack}
        targets={view.targets}
        lastMove={view.lastMove}
        check={view.check}
        label={t("board")}
        cellLabel={(cell, letter) =>
          t("cell", {
            row: Math.floor(cell / 9) + 1,
            col: (cell % 9) + 1,
            piece:
              letter === "."
                ? tChess("empty")
                : `${t(`pieces.${letter.toLowerCase() as PieceKind}`)} ${t(letter === letter.toUpperCase() ? "red" : "black")}`,
          })
        }
        renderPiece={(letter) => <Disc letter={letter} />}
        onMove={(from, to) => onMove({ from, to })}
      >
        <Lines />
      </PieceBoard>
      {bar(youAreBlack ? "black" : "red")}
      <p className="min-h-7 text-center font-semibold" aria-live="polite">
        {view.ending ? t(`endings.${view.ending.reason}`) : view.check !== null && tChess("check")}
      </p>
    </div>
  );
}
