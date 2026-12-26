"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ChessView } from "@/games/chess/game";
import { CHESS_START, PROMOTIONS, type ChessMove } from "@/games/chess/logic";
import { cellName, chessRecord, type ChessKind } from "@/games/chess/record";
import { ChessPiece } from "../chess-pieces";
import { playSound } from "../sound";
import { BoardBanner } from "./board-banner";
import { StylePicker, useBoardStyle } from "./board-style";
import { Duel, useReview } from "./duel";
import { PieceBoard, lostPieces, materialLead } from "./piece-board";
import { PlayerBar } from "./player-bar";
import type { BoardProps } from "./types";
import { useCue } from "./use-cue";

const SKINS = ["wood", "violet", "jade", "ocean", "night"] as const;
const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };

function PieceIcon({ letter, className }: { letter: string; className: string }) {
  return (
    <svg viewBox="4 1 40 42" className={className} aria-hidden="true">
      <ChessPiece letter={letter} />
    </svg>
  );
}

export function ChessBoard({ view, snapshot, you, onMove }: BoardProps<ChessView, ChessMove>) {
  const t = useTranslations("games.chess");
  const tDuel = useTranslations("games.duel");
  const [skin, setSkin] = useBoardStyle("chess", SKINS);
  const entries = useMemo(
    () =>
      chessRecord(view.moves, {
        p: "",
        n: t("letters.n"),
        b: t("letters.b"),
        r: t("letters.r"),
        q: t("letters.q"),
        k: t("letters.k"),
      }),
    [view.moves, t],
  );
  const review = useReview(entries.length - 1);
  const entry = entries[review.index]!;
  const isMate = view.ending?.reason === "checkmate" && review.isLive;
  const lead = materialLead(entry.board, VALUES);

  useCue(entries.length, () => {
    const { captured, check, slides } = entries.at(-1)!;
    if (slides.length === 0) return playSound("shuffle");
    playSound(captured ? "capture" : "wood");
    if (slides.length > 1) setTimeout(playSound, 160, "wood");
    if (check !== null) setTimeout(playSound, 140, "clank");
  });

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
        {lostPieces(CHESS_START, entry.board, "pnbrq", side === "black").map((letter, index) => (
          <PieceIcon key={index} letter={letter} className="-ml-1.5 size-5.5" />
        ))}
      </span>
      {(side === "white" ? lead : -lead) > 0 && (
        <span className="lead" title={tDuel("lead", { points: Math.abs(lead) })}>
          +{Math.abs(lead)}
        </span>
      )}
    </PlayerBar>
  );

  return (
    <Duel
      game="chess"
      skin={skin}
      moves={entries.slice(1).map(({ text }) => text)}
      review={review}
      status={
        !review.isLive
          ? tDuel("reviewing", { index: review.index, total: entries.length - 1 })
          : view.ending
            ? t(`endings.${view.ending.reason}`)
            : entry.check !== null
              ? t("check")
              : entries.length < 3 && tDuel("drag")
      }
      board={
        <>
          <Shading />
          {bar(youAreBlack ? "white" : "black")}
          <div className="duel-stage" data-reviewing={!review.isLive}>
            <PieceBoard
              className="chess-board"
              entry={entry}
              entryKey={review.index}
              cols={8}
              flipped={youAreBlack}
              targets={review.isLive ? view.targets : {}}
              mate={isMate ? entry.check : null}
              label={t("board")}
              cellClass={(cell) => ((Math.floor(cell / 8) + cell) % 2 ? "dark" : "light")}
              cellLabel={(cell, letter) =>
                t("cell", {
                  cell: cellName(cell),
                  piece:
                    letter === "."
                      ? t("empty")
                      : `${t(`pieces.${letter.toLowerCase() as ChessKind}`)} ${t(letter === letter.toUpperCase() ? "white" : "black")}`,
                })
              }
              renderPiece={(letter) => <PieceIcon letter={letter} className="size-full" />}
              onMove={move}
            >
              <Coordinates flipped={youAreBlack} />
            </PieceBoard>
            {review.isLive && entry.check !== null && (
              <BoardBanner key={entries.length} tone="danger">
                {t(isMate ? "mate" : "check")}
              </BoardBanner>
            )}
            {promoting && (
              <div className="promotion">
                <div className="panel flex flex-wrap items-center justify-center gap-2 !p-3">
                  <span className="w-full text-center font-semibold">{t("promote")}</span>
                  {PROMOTIONS.map((kind) => (
                    <Button
                      key={kind}
                      variant="outline"
                      size="icon"
                      className="size-14"
                      aria-label={t(`pieces.${kind}`)}
                      title={t(`pieces.${kind}`)}
                      onClick={() =>
                        onMove({ from: promoting.from, to: promoting.to, promotion: kind })
                      }
                    >
                      <PieceIcon
                        letter={youAreBlack ? kind : kind.toUpperCase()}
                        className="size-11"
                      />
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
          {bar(youAreBlack ? "black" : "white")}
        </>
      }
    >
      <StylePicker
        label={tDuel("skin")}
        values={SKINS}
        value={skin}
        nameOf={(value) => tDuel(`skins.${value}`)}
        onChoose={setSkin}
      />
    </Duel>
  );
}

/** Tên cột và hàng, in chìm ở mép ô như bàn cờ thật. */
function Coordinates({ flipped }: { flipped: boolean }) {
  const places = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <div className="coordinates" aria-hidden="true">
      {places.map((place) => (
        <span key={`file-${place}`} style={{ left: `${place * 12.5}%`, bottom: 0 }}>
          {"abcdefgh"[flipped ? 7 - place : place]}
        </span>
      ))}
      {places.map((place) => (
        <span key={`rank-${place}`} className="rank" style={{ top: `${place * 12.5}%`, right: 0 }}>
          {flipped ? place + 1 : 8 - place}
        </span>
      ))}
    </div>
  );
}

/** Màu chuyển cho quân, dùng chung mọi quân trên bàn (xem `.chess-board` trong games.css). */
function Shading() {
  return (
    <svg className="absolute size-0" aria-hidden="true">
      <defs>
        {(["white", "black"] as const).map((side) => (
          <linearGradient key={side} id={`chess-${side}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0.15" className={`${side}-lit`} />
            <stop offset="0.9" className={`${side}-dim`} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}
