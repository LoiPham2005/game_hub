"use client";

import { useTranslations } from "next-intl";
import { useMemo, type ReactNode } from "react";
import type { XiangqiView } from "@/games/xiangqi/game";
import { XIANGQI_START, type XiangqiMove } from "@/games/xiangqi/logic";
import { xiangqiRecord, type XiangqiKind } from "@/games/xiangqi/record";
import { playSound } from "../sound";
import { BoardBanner } from "./board-banner";
import { StylePicker, useBoardStyle } from "./board-style";
import { Duel, useReview } from "./duel";
import { PieceBoard, lostPieces, materialLead } from "./piece-board";
import { PlayerBar } from "./player-bar";
import type { BoardProps } from "./types";
import { useCue } from "./use-cue";

const SKINS = ["wood", "jade", "night"] as const;
const PIECE_STYLES = ["han", "picture"] as const;
const VALUES = { p: 1, a: 2, b: 2, n: 4, c: 4.5, r: 9 };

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

/** Hình vẽ cho người chưa quen chữ Hán, khung 24 × 24. */
const PICTURES: Record<string, ReactNode> = {
  k: <path d="M3 18.500h18v3H3zM3.500 16.500 2 6.500l5.500 4L12 3l4.500 7.500 5.500-4-1.500 10z" />,
  a: (
    <path d="M7 14.500C7 8.500 8 4.500 12 4.500s5 4 5 10zM.800 10.500c2-1.500 4-1.500 5.500-.500V13c-2 .800-4 .600-5.500-.500zM23.200 10.500c-2-1.500-4-1.500-5.500-.500V13c2 .800 4 .600 5.500-.500zM5 16.500h14v3H5z" />
  ),
  b: (
    <path
      fillRule="evenodd"
      d="M9 5h6.500c4 0 6.500 2.700 6.500 6.700V20h-4v-4.500h-4.500V20h-4v-5.700C7.800 14 7 13.500 6.300 12.700V17c0 1.200.200 1.700 1.200 1.700v2.200c-3 .300-4.700-1-4.700-3.700v-7C2.800 7 5.300 5 9 5zM7.300 8.200a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"
    />
  ),
  n: (
    <path
      fillRule="evenodd"
      d="M7 19.500c.300-3.500 4.300-4.800 4.600-8.300L8.300 14c-1 .900-2.600.600-3.100-.700-.400-1-.200-1.700.300-2.500L8.400 5.700V2.300l2.700 1.900c4.700.300 7.500 3.800 7.500 8.800 0 2.500-.400 4.500-1 6.500zM5.500 20.500h14V23h-14zM10.300 7.200a.900.900 0 1 0 0 1.800.900.900 0 0 0 0-1.800z"
    />
  ),
  r: (
    <>
      <path d="M3 2.500h18l-2 3.500H5zM11 6h2v4h7v5.500h-2.200a6 6 0 0 0-11.600 0H4V10h7z" />
      <circle cx="12" cy="17" r="4.300" fill="none" stroke="currentColor" strokeWidth="1.800" />
      <path d="M12 13v8M8 17h8" stroke="currentColor" strokeWidth="1.200" />
    </>
  ),
  c: (
    <>
      <path d="M2.200 9.800 17.500 3l2.300 5.200L4.500 15zM18.700 1.800l1.800-.800 3 6.800-1.800.800z" />
      <circle cx="10" cy="17" r="4.300" fill="none" stroke="currentColor" strokeWidth="1.800" />
      <circle cx="10" cy="17" r="1.300" />
    </>
  ),
  p: (
    <path
      fillRule="evenodd"
      d="M2.500 7.500 9.500 5l7 2.500V13c0 4.500-3 7.300-7 9-4-1.700-7-4.500-7-9zM9.500 9l-1 2.200-2.400.300 1.800 1.600-.500 2.400 2.100-1.200 2.100 1.200-.500-2.400 1.800-1.600-2.400-.300zM20 1.500l2 4-1.200 1.200V22h-1.600V6.700L18 5.500z"
    />
  ),
};

function Disc({ letter }: { letter: string }) {
  return (
    <span className="disc" data-side={letter === letter.toUpperCase() ? "red" : "black"}>
      <span className="han">{GLYPHS[letter]}</span>
      <svg viewBox="0 0 24 24" className="picture" fill="currentColor" aria-hidden="true">
        {PICTURES[letter.toLowerCase()]}
      </svg>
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
      <g fill="none" stroke="currentColor" strokeWidth="0.03">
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
      <g className="river" fill="currentColor" fontSize="0.62" textAnchor="middle">
        <text x="2.500" y="5.220">
          楚 河
        </text>
        <text x="6.500" y="5.220">
          漢 界
        </text>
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
  const tDuel = useTranslations("games.duel");
  const [skin, setSkin] = useBoardStyle("xiangqi", SKINS);
  const [pieceStyle, setPieceStyle] = useBoardStyle("xiangqi_pieces", PIECE_STYLES);
  const entries = useMemo(
    () =>
      xiangqiRecord(view.moves, {
        k: t("letters.k"),
        a: t("letters.a"),
        b: t("letters.b"),
        n: t("letters.n"),
        r: t("letters.r"),
        c: t("letters.c"),
        p: t("letters.p"),
        forward: t("letters.forward"),
        back: t("letters.back"),
        level: t("letters.level"),
        front: t("letters.front"),
        rear: t("letters.rear"),
      }),
    [view.moves, t],
  );
  const review = useReview(entries.length - 1);
  const entry = entries[review.index]!;
  const isMate = view.ending?.reason === "checkmate" && review.isLive;
  const lead = materialLead(entry.board, VALUES);
  const youAreBlack = you !== null && you < 2 && you !== view.redSeat;

  useCue(entries.length, () => {
    const { captured, check, slides } = entries.at(-1)!;
    if (slides.length === 0) return playSound("shuffle");
    playSound(captured ? "capture" : "wood");
    if (check !== null) setTimeout(playSound, 140, "clank");
  });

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
      <span className="sr-only">{t(side)}</span>
      <span className="flex flex-wrap justify-end" aria-label={t("captured")}>
        {lostPieces(XIANGQI_START, entry.board, "pabncr", side === "black").map((letter, index) => (
          <span key={index} className="xiangqi-icon taken-icon">
            <Disc letter={letter} />
          </span>
        ))}
      </span>
      {(side === "red" ? lead : -lead) > 0 && (
        <span className="lead" title={tDuel("lead", { points: Math.abs(lead) })}>
          +{Math.abs(lead)}
        </span>
      )}
    </PlayerBar>
  );

  return (
    <Duel
      game="xiangqi"
      skin={skin}
      moves={entries.slice(1).map(({ text }) => text)}
      review={review}
      status={
        !review.isLive
          ? tDuel("reviewing", { index: review.index, total: entries.length - 1 })
          : view.ending
            ? t(`endings.${view.ending.reason}`)
            : entry.check !== null
              ? tChess("check")
              : entries.length < 3 && tDuel("drag")
      }
      board={
        <div className="contents" data-pieces={pieceStyle}>
          {bar(youAreBlack ? "red" : "black")}
          <div className="duel-stage" data-reviewing={!review.isLive}>
            <PieceBoard
              className="xiangqi-board"
              entry={entry}
              entryKey={review.index}
              cols={9}
              flipped={youAreBlack}
              targets={review.isLive ? view.targets : {}}
              mate={isMate ? entry.check : null}
              label={t("board")}
              cellLabel={(cell, letter) =>
                t("cell", {
                  row: Math.floor(cell / 9) + 1,
                  col: (cell % 9) + 1,
                  piece:
                    letter === "."
                      ? tChess("empty")
                      : `${t(`pieces.${letter.toLowerCase() as XiangqiKind}`)} ${t(letter === letter.toUpperCase() ? "red" : "black")}`,
                })
              }
              renderPiece={(letter) => <Disc letter={letter} />}
              onMove={(from, to) => onMove({ from, to })}
            >
              <Lines />
            </PieceBoard>
            {review.isLive && entry.check !== null && (
              <BoardBanner key={entries.length} tone="danger">
                {isMate ? t("mate") : tChess("check")}
              </BoardBanner>
            )}
          </div>
          {bar(youAreBlack ? "black" : "red")}
        </div>
      }
    >
      <StylePicker
        label={tDuel("skin")}
        values={SKINS}
        value={skin}
        nameOf={(value) => tDuel(`skins.${value}`)}
        onChoose={setSkin}
      />
      <div role="group" aria-label={t("pieceStyle")} className="toggle">
        {PIECE_STYLES.map((style) => (
          <button
            key={style}
            type="button"
            aria-pressed={style === pieceStyle}
            onClick={() => setPieceStyle(style)}
          >
            {t(`styles.${style}`)}
          </button>
        ))}
      </div>
    </Duel>
  );
}
