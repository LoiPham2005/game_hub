import type { CSSProperties } from "react";
import { COLUMNS, ROWS, type Sheet } from "@/games/loto/sheet";
import { cn } from "@/lib/cn";
import { seatColor } from "../types";

const TONES = [
  "#d8433a",
  "#2b9a58",
  "#2c74c4",
  "#8a4fc0",
  "#e27d1f",
  "#dd5288",
  "#158f92",
  "#b98a12",
];
export const toneOf = (index: number) => TONES[index % TONES.length]!;
const BLOCKS = [0, 1, 2];

/** Tờ dò thu nhỏ trên chiếu, để chọn. */
export function MiniSheet({ sheet, tone }: { sheet: Sheet; tone: string }) {
  return (
    <span className="lt-mini" style={{ "--tone": tone } as CSSProperties} aria-hidden="true">
      {sheet.map((number, cell) => (
        <i key={cell} data-blank={number === 0 || undefined}>
          {number || ""}
        </i>
      ))}
    </span>
  );
}

export function SheetCard({
  sheet,
  title,
  tone,
  seat,
  marked,
  glowing,
  waiting,
  checking,
  wrong,
  onTap,
  labelOf,
}: {
  sheet: Sheet;
  title: string;
  tone: string;
  seat: number;
  marked: readonly number[];
  /** Đã hô mà chưa đặt hạt. */
  glowing: readonly number[];
  /** Ra số này là kinh. */
  waiting: readonly number[];
  /** Hàng trúng đang được dò lại; mỗi số sáng lên một nhịp. */
  checking: { rows: number[]; leadMs: number; stepMs: number } | null;
  wrong: { number: number; times: number };
  /** Không có thì tờ này chỉ để xem. */
  onTap?: ((number: number) => void) | undefined;
  labelOf: (number: number, isMarked: boolean) => string;
}) {
  const checkOrder = checking
    ? sheet.filter((number, cell) => number && checking.rows.includes(Math.floor(cell / COLUMNS)))
    : [];
  return (
    <div className="lt-sheet-box">
      <div
        className="lt-sheet"
        style={{ "--tone": tone, "--chip": seatColor(seat) } as CSSProperties}
        data-locked={!onTap || undefined}
      >
        <p className="lt-sheet-title">
          <span>{title}</span>
        </p>
        {BLOCKS.map((block) => (
          <div className="lt-block" key={block}>
            {Array.from({ length: ROWS / 3 }, (_, index) => block * 3 + index).map((row) => (
              <div
                className="lt-row"
                key={row}
                data-full={
                  sheet
                    .slice(row * COLUMNS, (row + 1) * COLUMNS)
                    .every((number) => !number || marked.includes(number)) || undefined
                }
                data-winner={checking?.rows.includes(row) || undefined}
              >
                {sheet.slice(row * COLUMNS, (row + 1) * COLUMNS).map((number, column) => {
                  if (!number) return <span className="lt-blank" key={column} />;
                  const isMarked = marked.includes(number);
                  const order = checkOrder.indexOf(number);
                  const Cell = onTap ? "button" : "span";
                  return (
                    <Cell
                      key={`${column}-${wrong.number === number ? wrong.times : 0}`}
                      className={cn("lt-cell", wrong.number === number && "lt-wrong")}
                      data-number={number}
                      data-marked={isMarked || undefined}
                      data-glow={(!isMarked && glowing.includes(number)) || undefined}
                      data-waiting={waiting.includes(number) || undefined}
                      data-check={order >= 0 || undefined}
                      style={
                        order >= 0 && checking
                          ? ({
                              "--delay": `${checking.leadMs + order * checking.stepMs}ms`,
                            } as CSSProperties)
                          : undefined
                      }
                      {...(onTap && {
                        type: "button" as const,
                        "aria-label": labelOf(number, isMarked),
                        "aria-pressed": isMarked,
                        onClick: () => onTap(number),
                      })}
                    >
                      {number}
                      {isMarked && <b className="lt-chip">{number}</b>}
                    </Cell>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
