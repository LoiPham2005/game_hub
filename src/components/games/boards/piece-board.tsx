"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const ARROWS: Record<string, [row: number, col: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Bàn cờ có quân để đi: bấm quân, hiện ô đến được, bấm ô đó. Cờ vua và cờ tướng dùng chung. */
export function PieceBoard({
  board,
  cols,
  flipped,
  targets,
  lastMove,
  check,
  label,
  cellLabel,
  cellClass,
  renderPiece,
  onMove,
  className,
  children,
}: {
  /** Mỗi ký tự một ô, "." là trống. */
  board: string;
  cols: number;
  /** Xoay bàn để quân của mình ở phía dưới. */
  flipped: boolean;
  /** Ô đến được theo ô đang đứng; trống khi chưa tới lượt mình. */
  targets: Record<number, number[]>;
  lastMove: { from: number; to: number } | null;
  check: number | null;
  label: string;
  cellLabel: (cell: number, letter: string) => string;
  cellClass?: (cell: number) => string;
  renderPiece: (letter: string) => ReactNode;
  onMove: (from: number, to: number) => void;
  className: string;
  children?: ReactNode;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<{ cell: number; board: string } | null>(null);
  const [focus, setFocus] = useState(board.length - Math.ceil(cols / 2));
  // Bàn vừa đổi thì bỏ quân đang chọn.
  const selected = picked?.board === board && targets[picked.cell] ? picked.cell : null;
  const reachable = selected === null ? [] : targets[selected]!;
  const order = Array.from(board, (_, i) => (flipped ? board.length - 1 - i : i));

  function choose(cell: number) {
    setFocus(cell);
    if (selected !== null && reachable.includes(cell)) {
      setPicked(null);
      onMove(selected, cell);
    } else {
      setPicked(targets[cell] && cell !== selected ? { cell, board } : null);
    }
  }

  function moveFocus(event: KeyboardEvent) {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const place = order.indexOf(focus);
    const row = Math.floor(place / cols) + step[0];
    const col = (place % cols) + step[1];
    if (row < 0 || col < 0 || col >= cols || row * cols >= board.length) return;
    const next = row * cols + col;
    setFocus(order[next]!);
    gridRef.current?.querySelectorAll("button")[next]?.focus();
  }

  /** Quân vừa đi trượt từ ô cũ tới ô mới. */
  function slideFrom(cell: number): CSSProperties | undefined {
    if (cell !== lastMove?.to) return undefined;
    const sign = flipped ? -1 : 1;
    const { from, to } = lastMove;
    const rows = Math.floor(from / cols) - Math.floor(to / cols);
    return {
      "--slide-x": `${((from % cols) - (to % cols)) * sign * 100}%`,
      "--slide-y": `${rows * sign * 100}%`,
    } as CSSProperties;
  }

  return (
    <div className={cn("piece-board", className)}>
      {children}
      <div
        ref={gridRef}
        role="group"
        aria-label={label}
        className="piece-grid"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        onKeyDown={moveFocus}
      >
        {order.map((cell) => {
          const letter = board[cell]!;
          return (
            <button
              key={cell}
              type="button"
              tabIndex={cell === focus ? 0 : -1}
              aria-label={cellLabel(cell, letter)}
              aria-pressed={cell === selected}
              className={cellClass?.(cell)}
              data-cell={cell}
              data-piece={letter === "." ? undefined : letter}
              data-movable={Boolean(targets[cell])}
              data-target={reachable.includes(cell)}
              data-last={cell === lastMove?.from || cell === lastMove?.to}
              data-check={cell === check}
              onClick={() => choose(cell)}
            >
              {letter !== "." && (
                <span
                  key={cell === lastMove?.to ? board : "still"}
                  className="piece"
                  style={slideFrom(cell)}
                >
                  {renderPiece(letter)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
