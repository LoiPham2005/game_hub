"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import { AVATARS } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import type { LudoMove, LudoView } from "@/games/ludo/game";
import {
  GATE,
  GOAL,
  STABLE,
  TRACK_LENGTH,
  luckyCell,
  targetOf,
  trackCell,
  type LuckyCell,
} from "@/games/ludo/logic";
import { playSound } from "../../sound";
import { BoardBanner } from "../board-banner";
import { StylePicker, useBoardStyle } from "../board-style";
import { seatColor, seatName, type BoardProps } from "../types";
import { useCue } from "../use-cue";
import { Die } from "./die";
import { HorseFigure } from "./horse";
import "./ludo.css";
import { homePoint, piecePoint, stableCenter, trackPoint } from "./ludo-geometry";

const SKINS = ["meadow", "desert", "snow", "night"] as const;
const STEP_MS = 150;
/** Chờ xúc xắc lăn xong mới đi. */
const AUTO_MOVE_MS = 950;

export function LudoBoard({ view, snapshot, you, active, onMove }: BoardProps<LudoView, LudoMove>) {
  const t = useTranslations("games.ludo");
  const tDuel = useTranslations("games.duel");
  const [skin, setSkin] = useBoardStyle("ludo", SKINS);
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

  const step = view.lastStep;
  const stepKey = `${step ? view.roll?.count : 0}-${view.pieces.join()}`;
  /** Thời gian quân vừa đi chạy tới nơi; quân bị đá đợi chừng ấy rồi mới văng. */
  const travelMs = step && step.from !== STABLE ? (step.to - step.from) * STEP_MS : STEP_MS;
  const stepCell = step ? trackCell(view.corners[step.seat]!, step.to) : null;
  const isLuckyLanding = view.isLucky && stepCell !== null && luckyCell(stepCell) === "star";

  useCue(view.roll?.count ?? 0, () => {
    if (view.roll) playSound("dice");
  });
  useCue(stepKey, () => {
    if (!step) return playSound("shuffle");
    if (step.from === STABLE) playSound("neigh");
    else {
      for (let ms = 0; ms < travelMs; ms += STEP_MS * 2) setTimeout(playSound, ms, "gallop");
    }
    if (step.kicked) {
      setTimeout(playSound, travelMs, "slap");
      setTimeout(playSound, travelMs + 200, "neigh");
    } else if (isLuckyLanding || step.to > GATE) setTimeout(playSound, travelMs, "bell");
  });

  const cheer = !step
    ? null
    : step.kicked
      ? { tone: "danger" as const, text: t("kick", { name: seatName(snapshot, step.kicked.seat) }) }
      : isLuckyLanding
        ? { tone: "calm" as const, text: t("extraRoll") }
        : step.to === GOAL
          ? { tone: "gold" as const, text: t("topStep") }
          : null;

  return (
    <div className="ludo">
      <div className="ludo-stage" data-skin={skin}>
        <svg
          viewBox="-0.6 -0.6 16.2 16.2"
          className="ludo-board"
          role="group"
          aria-label={t("board")}
        >
          <rect x="-0.6" y="-0.6" width="16.2" height="16.2" rx="0.9" className="rim" />
          <rect x="-0.2" y="-0.2" width="15.4" height="15.4" rx="0.6" className="ground" />
          {[0, 1, 2, 3].map((corner) => {
            const seat = seatAtCorner(corner);
            return (
              <Stable
                key={corner}
                corner={corner}
                color={cornerColor(corner)}
                seat={seat}
                name={seat < 0 ? "" : seatName(snapshot, seat)}
                isTurn={snapshot.game?.turnSeat === seat}
                face={seat < 0 ? null : (snapshot.seats[seat]?.avatar ?? "rat")}
              />
            );
          })}

          {Array.from({ length: TRACK_LENGTH }, (_, index) => {
            const [row, col] = trackPoint(index);
            const place = index % 14;
            const color =
              place === 0
                ? cornerColor(index / 14)
                : place === 13
                  ? cornerColor(((index + 1) / 14) % 4)
                  : null;
            const lucky = view.isLucky ? luckyCell(index) : null;
            return (
              <g key={index} transform={`translate(${col + 0.5} ${row + 0.5})`}>
                <circle cy="0.070" r="0.430" fill="#0003" />
                <circle
                  r="0.430"
                  className="cell"
                  data-lucky={lucky ?? undefined}
                  style={
                    color
                      ? place === 0
                        ? { fill: color }
                        : { stroke: color, strokeWidth: 0.14 }
                      : undefined
                  }
                />
                {place === 0 && (
                  <path d="M0-0.220 0.200 0.050H0.080V0.230H-0.080V0.050H-0.200Z" fill="#fff" />
                )}
                {lucky && <LuckyMark kind={lucky} />}
              </g>
            );
          })}
          <Trophy />

          {movable.map((piece) => (
            <Target
              key={piece}
              corner={(view.corners[you!]! + offset + 4) % 4}
              piece={piece}
              from={view.pieces[you!]![piece]!}
              to={targetOf(view, you!, piece, view.roll!.value)!}
              color={seatColor(you!)}
              onPick={() => onMove({ type: "step", piece })}
            />
          ))}

          {view.pieces.flatMap((row, seat) =>
            row.map((progress, piece) => (
              <Horse
                key={`${seat}-${piece}`}
                corner={(view.corners[seat]! + offset + 4) % 4}
                seat={seat}
                piece={piece}
                progress={progress}
                waitMs={
                  step?.kicked?.seat === seat && step.kicked.piece === piece ? travelMs : STEP_MS
                }
                movable={seat === you && movable.includes(piece)}
                label={`${seatName(snapshot, seat)}, ${t("piece", { number: piece + 1 })}`}
                onPick={() => onMove({ type: "step", piece })}
              />
            )),
          )}
        </svg>
        {cheer && (
          <div
            key={stepKey}
            className="ludo-cheer"
            style={{ "--wait": `${travelMs}ms` } as CSSProperties}
          >
            <BoardBanner tone={cheer.tone}>{cheer.text}</BoardBanner>
          </div>
        )}
      </div>

      <div className="ludo-side">
        <div
          className="die-tray"
          style={
            {
              "--seat": seatColor(view.roll?.seat ?? snapshot.game?.turnSeat ?? 0),
            } as CSSProperties
          }
        >
          <Die value={view.roll?.value ?? 6} count={view.roll?.count ?? 0} />
        </div>
        <div className="ludo-say">
          {canRoll ? (
            <Button size="lg" autoFocus onClick={() => onMove({ type: "roll" })}>
              {t("roll")}
            </Button>
          ) : (
            view.roll && (
              <p key={view.roll.count} aria-live="polite">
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
        <StylePicker
          label={tDuel("skin")}
          values={SKINS}
          value={skin}
          nameOf={(value) => t(`skins.${value}`)}
          onChoose={setSkin}
        />
      </div>
    </div>
  );
}

/** Chuồng một góc: sân cỏ có hàng rào, mặt và tên chủ, đường lên sáu nấc đích. */
function Stable({
  corner,
  color,
  seat,
  name,
  isTurn,
  face,
}: {
  corner: number;
  color: string;
  seat: number;
  name: string;
  isTurn: boolean;
  face: keyof typeof AVATARS | null;
}) {
  const [row, col] = stableCenter(corner);
  const [x, y] = [col + 0.5, row + 0.5];
  return (
    <g>
      <rect x={x - 2.8} y={y - 2.7} width="5.6" height="5.6" rx="0.7" fill="#0003" />
      <rect x={x - 2.8} y={y - 2.8} width="5.6" height="5.6" rx="0.7" fill={color} />
      <rect
        x={x - 2.45}
        y={y - 2.45}
        width="4.900"
        height="4.900"
        rx="0.5"
        className="paddock"
        data-turn={isTurn}
      />
      {/* Hàng rào gỗ quanh sân */}
      <rect
        x={x - 2.2}
        y={y - 2.2}
        width="4.400"
        height="4.400"
        rx="0.350"
        fill="none"
        stroke="#fff"
        strokeWidth="0.090"
      />
      <rect
        x={x - 2.2}
        y={y - 2.2}
        width="4.400"
        height="4.400"
        rx="0.350"
        fill="none"
        stroke="#fff"
        strokeWidth="0.340"
        strokeDasharray="0.130 0.420"
      />
      {face && (
        <g data-seat-anchor={seat}>
          <circle cx={x} cy={y} r="0.760" fill="#fff" />
          <svg x={x - 0.68} y={y - 0.68} width="1.360" height="1.360" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="32" fill={AVATARS[face].color} />
            {AVATARS[face].face}
          </svg>
        </g>
      )}
      {name && (
        <text
          x={x}
          y={y + 2.12}
          className="owner"
          textLength={name.length > 12 ? 3.9 : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {name}
        </text>
      )}
      {[1, 2, 3, 4, 5, 6].map((level) => {
        const [r, c] = homePoint(corner, level);
        return (
          <g key={level}>
            <rect x={c + 0.06} y={r + 0.1} width="0.880" height="0.880" rx="0.180" fill="#0003" />
            <rect x={c + 0.06} y={r + 0.04} width="0.880" height="0.880" rx="0.180" fill={color} />
            <text x={c + 0.5} y={r + 0.68} className="level">
              {level}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function LuckyMark({ kind }: { kind: LuckyCell }) {
  return kind === "star" ? (
    <path
      d="M0-0.300 0.090-0.110 0.295-0.090 0.140 0.050 0.185 0.255 0 0.150-0.185 0.255-0.140 0.050-0.295-0.090-0.090-0.110Z"
      fill="#fff6c9"
      stroke="#a86b00"
      strokeWidth="0.040"
    />
  ) : (
    <path
      d="M0-0.290 0.240-0.200V0.030C0.240 0.180 0.100 0.270 0 0.310-0.100 0.270-0.240 0.180-0.240 0.030V-0.200Z"
      fill="#e6f6ff"
      stroke="#12578f"
      strokeWidth="0.050"
    />
  );
}

/** Cúp vàng ở tâm bàn. */
function Trophy() {
  return (
    <g transform="translate(7.500 7.500)">
      <circle r="0.480" fill="#fff" stroke="#d99a00" strokeWidth="0.080" />
      <path
        d="M-0.170-0.280H0.170V-0.230H0.290C0.290-0.080 0.230 0.010 0.130 0.020 0.100 0.070 0.050 0.100 0.040 0.110V0.200H0.150V0.280H-0.150V0.200H-0.040V0.110C-0.050 0.100-0.100 0.070-0.130 0.020-0.230 0.010-0.290-0.080-0.290-0.230H-0.170Z"
        fill="#f2b21a"
      />
    </g>
  );
}

/** Nơi một ngựa sẽ tới, kèm đường chạy. Bấm vào đây cũng là chọn ngựa đó. */
function Target({
  corner,
  piece,
  from,
  to,
  color,
  onPick,
}: {
  corner: number;
  piece: number;
  from: number;
  to: number;
  color: string;
  onPick: () => void;
}) {
  const stops =
    from === STABLE ? [from, to] : Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const path = stops.map((progress) => {
    const [row, col] = piecePoint(corner, piece, progress);
    return `${col + 0.5},${row + 0.5}`;
  });
  const [row, col] = piecePoint(corner, piece, to);
  return (
    <g className="ludo-target" onClick={onPick} style={{ "--seat": color } as CSSProperties}>
      <polyline points={path.join(" ")} />
      <circle cx={col + 0.5} cy={row + 0.5} r="0.500" />
    </g>
  );
}

/** Quân ngựa tự bước từng ô tới vị trí mới; bị đá thì về thẳng chuồng. */
function Horse({
  corner,
  seat,
  piece,
  progress,
  waitMs,
  movable,
  label,
  onPick,
}: {
  corner: number;
  seat: number;
  piece: number;
  progress: number;
  /** Quân bị đá đợi kẻ đá chạy tới nơi. */
  waitMs: number;
  movable: boolean;
  label: string;
  onPick: () => void;
}) {
  const [shown, setShown] = useState(progress);
  const isKicked = progress === STABLE && shown !== STABLE;

  useEffect(() => {
    if (shown === progress) return;
    const jump = progress < shown || shown === STABLE;
    const timer = setTimeout(
      () => setShown(jump ? progress : shown + 1),
      isKicked ? waitMs : STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [shown, progress, isKicked, waitMs]);

  const [row, col] = piecePoint(corner, piece, shown);
  return (
    <g
      className="ludo-piece"
      style={
        {
          transform: `translate(${col + 0.5}px, ${row + 0.5}px)`,
          "--coat": seatColor(seat),
          "--coat-dark": `color-mix(in srgb, ${seatColor(seat)} 62%, #000)`,
        } as CSSProperties
      }
      data-home={shown === STABLE}
      data-movable={movable}
      {...(movable
        ? {
            role: "button",
            tabIndex: 0,
            onClick: onPick,
            onKeyDown: (event: KeyboardEvent) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onPick();
            },
          }
        : { role: "img" })}
      aria-label={label}
    >
      {movable && <circle className="halo" cy="0.150" r="0.520" />}
      <g className="hop" key={shown}>
        <HorseFigure />
      </g>
    </g>
  );
}
