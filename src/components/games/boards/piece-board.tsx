"use client";

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { BoardEntry } from "@/games/board-record";
import { cn } from "@/lib/cn";

const ARROWS: Record<string, [row: number, col: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
/** Kéo quá ngần này pixel mới tính là kéo quân, chưa tới thì vẫn là bấm. */
const DRAG_START = 6;
/** Server không nhận nước thì quân về chỗ cũ sau ngần này. */
const DROP_TIMEOUT_MS = 1_500;

const count = (board: string, letter: string) => board.split(letter).length - 1;

/** Quân một bên đã mất so với đầu ván. `kinds` xếp từ nhỏ tới lớn. */
export function lostPieces(start: string, board: string, kinds: string, isUpper: boolean) {
  return [...kinds].flatMap((kind) => {
    const letter = isUpper ? kind.toUpperCase() : kind;
    const missing = Math.max(0, count(start, letter) - count(board, letter));
    return Array.from({ length: missing }, () => letter);
  });
}

/** Bên chữ hoa hơn bên chữ thường bao nhiêu điểm quân. */
export function materialLead(board: string, values: Record<string, number>): number {
  return [...board].reduce((sum, letter) => {
    const value = values[letter.toLowerCase()] ?? 0;
    return sum + (letter === letter.toUpperCase() ? value : -value);
  }, 0);
}

type Drag = { cell: number; x: number; y: number; piece: HTMLElement; isMoving: boolean };

/**
 * Bàn cờ có quân để đi: bấm quân rồi bấm ô đến, hoặc kéo thả. Cờ vua và cờ tướng dùng chung.
 */
export function PieceBoard({
  entry: { board, slides, captured, check },
  entryKey,
  cols,
  flipped,
  targets,
  mate,
  label,
  cellLabel,
  cellClass,
  renderPiece,
  onMove,
  className,
  children,
}: {
  entry: BoardEntry;
  /** Đổi theo từng thế, để diễn lại nước vừa đi. */
  entryKey: number;
  cols: number;
  /** Xoay bàn để quân của mình ở phía dưới. */
  flipped: boolean;
  /** Ô đến được theo ô đang đứng; trống khi chưa tới lượt mình. */
  targets: Record<number, number[]>;
  /** Ô của vua (tướng) đã thua. */
  mate: number | null;
  label: string;
  cellLabel: (cell: number, letter: string) => string;
  cellClass?: (cell: number) => string;
  renderPiece: (letter: string) => ReactNode;
  onMove: (from: number, to: number) => void;
  className: string;
  children?: ReactNode;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [picked, setPicked] = useState<{ cell: number; board: string } | null>(null);
  /** Nước vừa thả tay: quân đã ở đúng chỗ, không trượt lại từ đầu nữa. */
  const [dropped, setDropped] = useState<{ from: number; to: number } | null>(null);
  const [focus, setFocus] = useState(board.length - Math.ceil(cols / 2));
  // Bàn vừa đổi thì bỏ quân đang chọn.
  const selected = picked?.board === board && targets[picked.cell] ? picked.cell : null;
  const reachable = selected === null ? [] : targets[selected]!;
  const order = Array.from(board, (_, i) => (flipped ? board.length - 1 - i : i));
  const last = slides[0];

  function choose(cell: number) {
    setFocus(cell);
    if (selected !== null && reachable.includes(cell)) {
      setPicked(null);
      setDropped(null);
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

  const buttonOf = (target: Element | null) =>
    target?.closest<HTMLButtonElement>("button[data-cell]") ?? null;

  function grab(event: PointerEvent) {
    const button = buttonOf(event.target as Element);
    const cell = Number(button?.dataset.cell);
    const piece = button?.querySelector<HTMLElement>(".piece");
    if (!piece || !targets[cell] || event.button !== 0) return;
    drag.current = { cell, x: event.clientX, y: event.clientY, piece, isMoving: false };
  }

  function carry(event: PointerEvent) {
    const held = drag.current;
    if (!held) return;
    const [x, y] = [event.clientX - held.x, event.clientY - held.y];
    if (!held.isMoving) {
      if (Math.hypot(x, y) < DRAG_START) return;
      held.isMoving = true;
      gridRef.current!.setPointerCapture(event.pointerId);
      held.piece.dataset.held = "true";
      setPicked({ cell: held.cell, board });
    }
    // Đặt thẳng vào thẻ: vẽ lại cả bàn theo từng nhịp chuột là thừa.
    held.piece.style.transform = `translate(${x}px, ${y}px) scale(1.18)`;
  }

  function release(event: PointerEvent) {
    const held = drag.current;
    drag.current = null;
    if (!held?.isMoving) return;
    const button = buttonOf(document.elementFromPoint(event.clientX, event.clientY));
    const cell = Number(button?.dataset.cell);
    const { piece } = held;
    const putBack = () => {
      piece.style.transform = "";
      delete piece.dataset.held;
    };
    if (!button || !targets[held.cell]?.includes(cell) || event.type === "pointercancel") {
      putBack();
      return;
    }
    const [home, goal] = [piece.parentElement!, button].map((node) => node.getBoundingClientRect());
    piece.style.transform = `translate(${goal!.x - home!.x}px, ${goal!.y - home!.y}px)`;
    setTimeout(putBack, DROP_TIMEOUT_MS);
    setPicked(null);
    setFocus(cell);
    setDropped({ from: held.cell, to: cell });
    onMove(held.cell, cell);
  }

  /** Quân vừa đi trượt từ ô cũ tới ô mới. */
  function slideInto(cell: number): CSSProperties | undefined {
    const slide = slides.find(({ to }) => to === cell);
    if (!slide || (dropped?.from === slide.from && dropped.to === cell)) return undefined;
    const sign = flipped ? -1 : 1;
    const rows = Math.floor(slide.from / cols) - Math.floor(slide.to / cols);
    return {
      "--slide-x": `${((slide.from % cols) - (slide.to % cols)) * sign * 100}%`,
      "--slide-y": `${rows * sign * 100}%`,
    } as CSSProperties;
  }

  return (
    <div className={cn("piece-board", className)}>
      <div className="piece-area">
        {children}
        <div
          ref={gridRef}
          role="group"
          aria-label={label}
          className="piece-grid"
          data-opening={slides.length === 0}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          onKeyDown={moveFocus}
          onPointerDown={grab}
          onPointerMove={carry}
          onPointerUp={release}
          onPointerCancel={release}
        >
          {order.map((cell, place) => {
            const letter = board[cell]!;
            const isArrival = slides.some(({ to }) => to === cell);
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
                data-last={cell === last?.from || cell === last?.to}
                data-check={cell === check}
                data-mate={cell === mate}
                onClick={() => choose(cell)}
              >
                {letter !== "." && (
                  <span
                    key={isArrival ? entryKey : "still"}
                    className="piece"
                    data-arrival={isArrival}
                    style={
                      isArrival ? slideInto(cell) : ({ "--order": place % cols } as CSSProperties)
                    }
                  >
                    {renderPiece(letter)}
                  </span>
                )}
                {captured && cell === last?.to && (
                  <span key={`taken-${entryKey}`} className="taken" aria-hidden="true">
                    <span className="flash" />
                    <span className="body">{renderPiece(captured)}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
