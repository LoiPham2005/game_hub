"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import type { CaroMove, CaroView } from "@/games/caro/game";
import { CARO_SIZE } from "@/games/caro/logic";
import { seatColor, type BoardProps } from "./types";

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export function CaroBoard({ view, you, active, onMove }: BoardProps<CaroView, CaroMove>) {
  const t = useTranslations("games.caro");
  const boardRef = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(Math.floor((CARO_SIZE * CARO_SIZE) / 2));
  // Ô trên điện thoại chỉ rộng cỡ 24px: chạm lần đầu để ngắm, lần hai mới đặt.
  const [preview, setPreview] = useState<{ cell: number; moveCount: number } | null>(null);
  const previewCell = active && preview?.moveCount === view.moveCount ? preview.cell : null;

  function choose(event: MouseEvent, cell: number) {
    setFocus(cell);
    if (!active || view.cells[cell] !== -1) return;
    const byTouch = (event.nativeEvent as PointerEvent).pointerType === "touch";
    if (byTouch && previewCell !== cell) {
      setPreview({ cell, moveCount: view.moveCount });
      return;
    }
    onMove({ cell });
  }

  function moveFocus(event: KeyboardEvent) {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const row = Math.min(CARO_SIZE - 1, Math.max(0, Math.floor(focus / CARO_SIZE) + step[0]));
    const col = Math.min(CARO_SIZE - 1, Math.max(0, (focus % CARO_SIZE) + step[1]));
    const next = row * CARO_SIZE + col;
    setFocus(next);
    (boardRef.current?.children[next] as HTMLElement | undefined)?.focus();
  }

  return (
    <div>
      <div
        ref={boardRef}
        className="caro-board"
        role="group"
        aria-label={t("board")}
        data-active={active}
        style={{ "--seat": seatColor(you ?? 0) } as CSSProperties}
        onKeyDown={moveFocus}
      >
        {view.cells.map((player, cell) => (
          <button
            key={cell}
            type="button"
            tabIndex={cell === focus ? 0 : -1}
            aria-label={`${t("cell", { row: Math.floor(cell / CARO_SIZE) + 1, col: (cell % CARO_SIZE) + 1 })}${player < 0 ? "" : player === 0 ? ", X" : ", O"}`}
            data-stone={player < 0 ? undefined : player}
            data-last={cell === view.lastMove}
            data-win={view.winLine.includes(cell)}
            data-preview={cell === previewCell}
            onClick={(event) => choose(event, cell)}
          >
            {player >= 0 && (
              <svg viewBox="0 0 24 24" aria-hidden="true" stroke={seatColor(player)}>
                {player === 0 ? (
                  <path d="M4 4L20 20M20 4L4 20" />
                ) : (
                  <circle cx="12" cy="12" r="9" />
                )}
              </svg>
            )}
          </button>
        ))}
      </div>
      {previewCell !== null && (
        <p className="mt-2 text-center text-sm font-medium">{t("tapAgain")}</p>
      )}
    </div>
  );
}
