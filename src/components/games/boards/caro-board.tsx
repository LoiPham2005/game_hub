"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import type { CaroMove, CaroView } from "@/games/caro/game";
import { CARO_SIZE } from "@/games/caro/logic";
import { playSound } from "../sound";
import { BoardBanner } from "./board-banner";
import { StylePicker, useBoardStyle } from "./board-style";
import "./caro.css";
import { Duel, useReview } from "./duel";
import { PlayerBar } from "./player-bar";
import { seatColor, seatName, type BoardProps } from "./types";
import { useCue } from "./use-cue";

const SKINS = ["paper", "chalk", "wood", "neon"] as const;
const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const rowOf = (cell: number) => Math.floor(cell / CARO_SIZE);
const colOf = (cell: number) => cell % CARO_SIZE;
/** Tên ô trong biên bản: cột chữ, hàng số tính từ dưới lên. */
const cellName = (cell: number) =>
  `${String.fromCharCode(65 + colOf(cell))}${CARO_SIZE - rowOf(cell)}`;

/** X hoặc O; bàn gỗ thì CSS đổi sang quân đá đen, trắng. */
function Mark({
  seat,
  isGhost,
  className,
}: {
  seat: number;
  isGhost?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className ? `caro-mark ${className}` : "caro-mark"}
      data-mark={seat}
      data-ghost={isGhost}
      aria-hidden="true"
    >
      {seat === 0 ? (
        <>
          <path className="stroke" d="M4 4.500Q11 11 20 19.500" />
          <path className="stroke" d="M19.500 4Q12 11.500 4.500 20" />
        </>
      ) : (
        <path className="stroke" d="M13 3C-1 2 0 22 12.500 21 25 20 23 3 11 3.200" />
      )}
      <circle className="stone" cx="12" cy="12" r="11" />
    </svg>
  );
}

export function CaroBoard({ view, snapshot, you, active, onMove }: BoardProps<CaroView, CaroMove>) {
  const t = useTranslations("games.caro");
  const tDuel = useTranslations("games.duel");
  const [skin, setSkin] = useBoardStyle("caro", SKINS);
  const boardRef = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(Math.floor((CARO_SIZE * CARO_SIZE) / 2));
  // Ô trên điện thoại chỉ rộng cỡ 24px: chạm lần đầu để ngắm, lần hai mới đặt.
  const [preview, setPreview] = useState<{ cell: number; moveCount: number } | null>(null);
  const moveCount = view.moves.length;
  const review = useReview(moveCount);
  const canPlace = active && review.isLive;
  const previewCell = canPlace && preview?.moveCount === moveCount ? preview.cell : null;
  const shown = new Set(view.moves.slice(0, review.index));
  const winLine = review.isLive ? view.winLine : [];

  useCue(moveCount, () => {
    if (moveCount === 0) return playSound("shuffle");
    playSound(skin === "wood" ? "wood" : "pencil");
  });

  function choose(event: MouseEvent, cell: number) {
    setFocus(cell);
    if (!canPlace || view.cells[cell] !== -1) return;
    const byTouch = (event.nativeEvent as PointerEvent).pointerType === "touch";
    if (byTouch && previewCell !== cell) {
      setPreview({ cell, moveCount });
      return;
    }
    onMove({ cell });
  }

  function moveFocus(event: KeyboardEvent) {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const row = Math.min(CARO_SIZE - 1, Math.max(0, rowOf(focus) + step[0]));
    const col = Math.min(CARO_SIZE - 1, Math.max(0, colOf(focus) + step[1]));
    const next = row * CARO_SIZE + col;
    setFocus(next);
    (boardRef.current?.children[next] as HTMLElement | undefined)?.focus();
  }

  const bottom = you === 1 ? 1 : 0;
  const bar = (seat: number) => (
    <PlayerBar
      snapshot={snapshot}
      seat={seat}
      icon={<Mark seat={seat} className="size-7 flex-none" />}
    >
      {t("stones", { count: [...shown].filter((cell) => view.cells[cell] === seat).length })}
    </PlayerBar>
  );
  const ends = [winLine[0], winLine.at(-1)];

  return (
    <Duel
      game="caro"
      skin={skin}
      moves={view.moves.map(cellName)}
      review={review}
      status={
        !review.isLive
          ? tDuel("reviewing", { index: review.index, total: moveCount })
          : view.winner !== null
            ? t("won", { name: seatName(snapshot, view.winner), count: winLine.length })
            : previewCell !== null
              ? t("tapAgain")
              : t(`rules.${view.rule}`)
      }
      board={
        <>
          <StoneShades />
          {bar(1 - bottom)}
          <div className="duel-stage" data-reviewing={!review.isLive}>
            <div
              ref={boardRef}
              className="caro-board"
              role="group"
              aria-label={t("board")}
              data-active={canPlace}
              style={{ "--seat": seatColor(you ?? 0) } as CSSProperties}
              onKeyDown={moveFocus}
            >
              {view.cells.map((owner, cell) => {
                const player = shown.has(cell) ? owner : -1;
                const winPlace = winLine.indexOf(cell);
                return (
                  <button
                    key={cell}
                    type="button"
                    tabIndex={cell === focus ? 0 : -1}
                    aria-label={`${t("cell", { row: rowOf(cell) + 1, col: colOf(cell) + 1 })}${player < 0 ? "" : player === 0 ? ", X" : ", O"}`}
                    data-stone={player < 0 ? undefined : player}
                    data-last={cell === view.moves[review.index - 1]}
                    data-win={winPlace >= 0}
                    data-preview={cell === previewCell}
                    style={winPlace >= 0 ? ({ "--place": winPlace } as CSSProperties) : undefined}
                    onClick={(event) => choose(event, cell)}
                  >
                    {player >= 0 ? (
                      <Mark seat={player} />
                    ) : (
                      canPlace && you !== null && <Mark seat={you} isGhost />
                    )}
                  </button>
                );
              })}
            </div>
            {ends[0] !== undefined && ends[1] !== undefined && (
              <>
                <svg
                  viewBox={`0 0 ${CARO_SIZE} ${CARO_SIZE}`}
                  className="caro-line"
                  data-mark={view.winner}
                  aria-hidden="true"
                >
                  <path
                    pathLength={1}
                    d={`M${colOf(ends[0]) + 0.5} ${rowOf(ends[0]) + 0.5}L${colOf(ends[1]) + 0.5} ${rowOf(ends[1]) + 0.5}`}
                  />
                </svg>
                <div className="caro-cheer">
                  <BoardBanner tone="gold">{t("five", { count: winLine.length })}</BoardBanner>
                </div>
              </>
            )}
          </div>
          {bar(bottom)}
        </>
      }
    >
      <StylePicker
        label={tDuel("skin")}
        values={SKINS}
        value={skin}
        nameOf={(value) => t(`skins.${value}`)}
        onChoose={setSkin}
      />
    </Duel>
  );
}

/** Màu chuyển của quân đá trên bàn gỗ. */
function StoneShades() {
  return (
    <svg className="absolute size-0" aria-hidden="true">
      <defs>
        {[
          ["#8b93a3", "#0f1218"],
          ["#ffffff", "#c9c4b6"],
        ].map(([lit, dim], seat) => (
          <radialGradient key={seat} id={`caro-stone-${seat}`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor={lit} />
            <stop offset="0.75" stopColor={dim} />
          </radialGradient>
        ))}
      </defs>
    </svg>
  );
}
