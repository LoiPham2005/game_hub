"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ChessView } from "@/games/chess/game";
import { CHESS_START, PROMOTIONS, type ChessMove } from "@/games/chess/logic";
import { ChessPiece } from "../chess-pieces";
import { PieceBoard } from "./piece-board";
import { PlayerBar } from "./player-bar";
import type { BoardProps } from "./types";

type PieceKind = "p" | "n" | "b" | "r" | "q" | "k";

const cellName = (cell: number) => `${"abcdefgh"[cell % 8]}${8 - Math.floor(cell / 8)}`;
const count = (board: string, letter: string) => board.split(letter).length - 1;

/** Quân đã mất so với lúc đầu ván, nhỏ trước lớn sau. */
const lostPieces = (board: string, side: "white" | "black") =>
  [..."pnbrq"].flatMap((kind) => {
    const letter = side === "white" ? kind.toUpperCase() : kind;
    const missing = Math.max(0, count(CHESS_START, letter) - count(board, letter));
    return Array.from({ length: missing }, () => letter);
  });

function PieceIcon({ letter, className }: { letter: string; className: string }) {
  return (
    <svg viewBox="4 1 40 42" className={className} aria-hidden="true">
      <ChessPiece letter={letter} />
    </svg>
  );
}

export function ChessBoard({ view, snapshot, you, onMove }: BoardProps<ChessView, ChessMove>) {
  const t = useTranslations("games.chess");
  const [promotion, setPromotion] = useState<{ from: number; to: number; board: string } | null>(
    null,
  );
  const promoting = promotion?.board === view.board ? promotion : null;
  const youAreBlack = you !== null && you < 2 && you !== view.whiteSeat;

  function move(from: number, to: number) {
    const reachesEnd = to < 8 || to >= 56;
    if (reachesEnd && view.board[from]!.toLowerCase() === "p") {
      setPromotion({ from, to, board: view.board });
    } else {
      onMove({ from, to });
    }
  }

  const bar = (side: "white" | "black") => (
    <PlayerBar
      snapshot={snapshot}
      seat={side === "white" ? view.whiteSeat : 1 - view.whiteSeat}
      icon={<PieceIcon letter={side === "white" ? "K" : "k"} className="size-8 flex-none" />}
    >
      <span className="sr-only">{t(side)}</span>
      <span className="flex flex-wrap justify-end" aria-label={t("captured")}>
        {lostPieces(view.board, side === "white" ? "black" : "white").map((letter, index) => (
          <PieceIcon key={index} letter={letter} className="-ml-1.5 size-5.5" />
        ))}
      </span>
    </PlayerBar>
  );

  return (
    <div className="board-frame">
      {bar(youAreBlack ? "white" : "black")}
      <PieceBoard
        className="chess-board"
        board={view.board}
        cols={8}
        flipped={youAreBlack}
        targets={view.targets}
        lastMove={view.lastMove}
        check={view.check}
        label={t("board")}
        cellClass={(cell) => ((Math.floor(cell / 8) + cell) % 2 ? "dark" : "light")}
        cellLabel={(cell, letter) =>
          t("cell", {
            cell: cellName(cell),
            piece:
              letter === "."
                ? t("empty")
                : `${t(`pieces.${letter.toLowerCase() as PieceKind}`)} ${t(letter === letter.toUpperCase() ? "white" : "black")}`,
          })
        }
        renderPiece={(letter) => <PieceIcon letter={letter} className="size-full" />}
        onMove={move}
      />
      {bar(youAreBlack ? "black" : "white")}

      <p className="min-h-7 text-center font-semibold" aria-live="polite">
        {view.ending ? t(`endings.${view.ending.reason}`) : view.check !== null && t("check")}
      </p>
      {promoting && (
        <div className="panel flex flex-wrap items-center justify-center gap-2 !p-3">
          <span className="font-semibold">{t("promote")}</span>
          {PROMOTIONS.map((kind) => (
            <Button
              key={kind}
              variant="outline"
              size="icon"
              className="size-12"
              aria-label={t(`pieces.${kind}`)}
              title={t(`pieces.${kind}`)}
              onClick={() => onMove({ from: promoting.from, to: promoting.to, promotion: kind })}
            >
              <PieceIcon letter={youAreBlack ? kind : kind.toUpperCase()} className="size-9" />
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
