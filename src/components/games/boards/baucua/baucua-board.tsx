"use client";

import {
  Check,
  Crown,
  Eye,
  Maximize2,
  Megaphone,
  MegaphoneOff,
  Minimize2,
  Star,
  X,
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import type { BauCuaMove, BauCuaView } from "@/games/baucua/game";
import {
  CELLS,
  CHIP,
  OPEN_TIMING,
  SYMBOLS,
  bonusOf,
  hitsOf,
  isLastRound,
  sumOf,
} from "@/games/baucua/logic";
import { cn } from "@/lib/cn";
import { playSound } from "../../sound";
import { BoardBanner } from "../board-banner";
import { Branch } from "../branch";
import { Festive } from "../festive";
import { seatColor, seatName, type BoardProps } from "../types";
import { useCue } from "../use-cue";
import { useFullStage } from "../use-full-stage";
import { useReached } from "../use-reached";
import { useVoice } from "../voice";
import { BowlLid, Die, Plate } from "./bowl";
import { SymbolArt } from "./symbol-art";
import "./baucua.css";

const CHIPS = [10, 20, 50, 100] as const;
const ALL_CELLS = Array.from({ length: CELLS }, (_, cell) => cell);
const NO_BETS: readonly number[] = ALL_CELLS.map(() => 0);

/** Đồng tiền xưa có lỗ vuông. */
function Coin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("bc-coin", className)} aria-hidden="true">
      <circle cx="20" cy="20" r="18.500" fill="#e9a91c" stroke="#8a5208" strokeWidth="2.500" />
      <circle cx="20" cy="20" r="13.500" fill="#ffd257" stroke="#b87a10" strokeWidth="1.500" />
      <path d="M15 15h10v10H15z" fill="#7a3a0a" stroke="#b87a10" strokeWidth="1.500" />
    </svg>
  );
}

export function BauCuaBoard({ view, snapshot, you, onMove }: BoardProps<BauCuaView, BauCuaMove>) {
  const t = useTranslations("games.baucua");
  const voice = useVoice(useLocale());
  const game = snapshot.game!;
  const { stage, phaseId, dice } = view;
  const count = view.coins.length;
  const me = you !== null && you < count ? you : null;
  const isPlaying = snapshot.status === "playing";
  const isLast = isLastRound(view);

  const stageBox = useRef<HTMLDivElement>(null);
  const festiveCanvas = useRef<HTMLCanvasElement>(null);
  const festive = useRef<Festive | null>(null);
  const [chip, setChip] = useState<number | "all">(20);
  /** Tiền vừa đặt, hiện ngay chứ không chờ server. */
  const [draft, setDraft] = useState({ phaseId: -1, bets: NO_BETS, done: false });
  const [isFull, setIsFull] = useFullStage(isPlaying, me !== null);

  const isOpening = stage === "open";
  const { dieMs, dieGapMs, payMs } = OPEN_TIMING;
  const isLifted = useReached(phaseId, isOpening ? OPEN_TIMING.liftMs : 0, game) || !isOpening;
  const first = useReached(phaseId, dieMs, game);
  const second = useReached(phaseId, dieMs + dieGapMs, game);
  const third = useReached(phaseId, dieMs + dieGapMs * 2, game);
  const isPaidOut = useReached(phaseId, payMs, game);
  /** Số viên đã đọc tên; cả ba chỉ khi chiếu xong hoặc vào sau. */
  const read = stage === "over" ? 3 : !isOpening ? 0 : third ? 3 : second ? 2 : first ? 1 : 0;
  const isPaid = stage === "over" || (isOpening && isPaidOut);
  const shownDice = dice?.slice(0, read) ?? [];

  const isBetting = stage === "bet" && isPlaying;
  const hasDraft = isBetting && draft.phaseId === phaseId;
  const myBets = me === null ? NO_BETS : hasDraft ? draft.bets : view.bets[me]!;
  const isDone = me !== null && (hasDraft ? draft.done : view.done[me]!);
  const betsOf = (seat: number) => (seat === me ? myBets : view.bets[seat]!);
  const purseOf = (seat: number) => {
    const coins = view.coins[seat]!;
    if (stage === "over" || isPaid) return coins;
    const before = coins - view.gains[seat]! - view.gifts[seat]!;
    return before - sumOf(betsOf(seat));
  };
  const free = me === null ? 0 : purseOf(me);
  const canBet = isBetting && me !== null;
  const nameOf = (seat: number) => (seat === me ? t("you") : seatName(snapshot, seat));
  const symbol = (cell: number) => t(`symbols.${SYMBOLS[cell]!}`);
  const richest = Math.max(...view.coins);
  const hasLeader = view.round > 1 || stage === "over";
  const storm = dice && dice.every((die) => die === dice[0]) ? dice[0]! : null;

  useEffect(() => {
    const petals = new Festive(festiveCanvas.current!);
    festive.current = petals;
    return () => petals.stop();
  }, []);

  function burst(cell: number, amount: number) {
    const box = stageBox.current?.getBoundingClientRect();
    const rect = stageBox.current?.querySelector(`[data-cell="${cell}"]`)?.getBoundingClientRect();
    if (!box || !rect) return;
    festive.current?.crack(
      (rect.left + rect.width / 2 - box.left) / box.width,
      (rect.top + rect.height / 2 - box.top) / box.height,
      amount,
    );
  }

  // --- Tiếng và lời hô -----------------------------------------------------------------

  useCue(`${stage}-${phaseId}`, () => {
    if (stage === "shake") {
      playSound("shaking");
      if (isLast) voice.say(t("lastRound"));
    }
    if (stage === "bet") {
      playSound("thud", 0.5);
      if (!isLast) voice.say(t("placeBets"));
    }
    if (stage === "open") playSound("drum", 0.7);
  });
  useCue(isOpening && isLifted ? phaseId : "", () => {
    if (isOpening) playSound("clank", 0.7);
  });
  useCue(`${phaseId}-${read}`, () => {
    if (!isOpening || read === 0) return;
    const die = dice![read - 1]!;
    playSound("bell", 0.7);
    burst(die, 14);
    voice.say(symbol(die), { rate: 1.15, isNext: read > 1 });
  });
  useCue(isOpening && isPaid ? phaseId : "", () => {
    if (!isOpening) return;
    if (storm !== null) {
      playSound("firecracker");
      burst(storm, 70);
    }
    if (isLast) {
      playSound("gong");
      festive.current?.confetti();
    }
    if (me === null) return;
    playSound(view.gains[me]! > 0 ? "cash" : "pocket");
  });
  const peekCount = view.peeked.filter((die) => die !== null).length;
  useCue(peekCount, () => {
    if (peekCount > 0) playSound("clank", 0.35);
  });
  const starCount = view.starred.filter(Boolean).length;
  useCue(starCount, () => {
    if (starCount > 0) playSound("pickup");
  });

  // --- Thao tác -------------------------------------------------------------------------

  function send(bets: number[], done: boolean) {
    setDraft({ phaseId, bets, done });
    onMove({ type: "bet", bets, done });
  }
  function putOn(cell: number) {
    if (!canBet || free < CHIP) return;
    const amount = chip === "all" ? free : Math.min(chip, free);
    playSound("coin");
    send(myBets.with(cell, myBets[cell]! + amount), false);
  }

  const waiting = view.done.filter((done) => !done).length;
  const secret = me !== null && view.secret !== null && stage === "bet" ? view.secret : null;
  const bonus = me === null ? 1 : bonusOf(view, me);

  return (
    <div className={cn("bc-game", isFull && "bc-full")}>
      <div className="bc-stage" data-stage={stage} data-last={isLast || undefined} ref={stageBox}>
        <section className="bc-scene" aria-label={t("bowl")}>
          <Branch kind="peach" className="bc-branch" />
          <p className="bc-round">
            {t(isLast ? "lastRoundShort" : "round", { round: view.round, rounds: view.rounds })}
          </p>
          <div className="bc-dish" data-shaking={(stage === "shake" && isPlaying) || undefined}>
            <Plate />
            {dice?.map((die, index) => (
              <Die key={index} value={die} index={index} isLit={read > index} />
            ))}
            <div
              className="bc-lid"
              key={peekCount}
              data-open={(dice && isLifted) || undefined}
              data-peek={(stage === "bet" && peekCount > 0) || undefined}
            >
              <BowlLid />
            </div>
            {secret !== null && (
              <p className="bc-secret">
                <SymbolArt cell={secret} />
                <span>{t("secret", { symbol: symbol(secret) })}</span>
              </p>
            )}
          </div>
          <p className="bc-call" aria-live="polite" key={`${phaseId}-${read}-${isPaid}`}>
            {stage === "shake" && t("shaking")}
            {stage === "bet" &&
              t(me === null ? "waiting" : isDone ? "waiting" : "placeBets", { count: waiting })}
            {isOpening &&
              !isPaid &&
              (shownDice.length ? shownDice.map(symbol).join(", ") : t("opening"))}
            {isOpening &&
              isPaid &&
              (me === null
                ? shownDice.map(symbol).join(", ")
                : t(view.gains[me]! > 0 ? "won" : view.gains[me]! < 0 ? "lost" : "even", {
                    count: Math.abs(view.gains[me]!),
                  }))}
            {stage === "over" &&
              t("champion", {
                name: view.coins
                  .flatMap((coins, seat) => (coins === richest ? [nameOf(seat)] : []))
                  .join(", "),
                count: richest,
              })}
          </p>
          <span
            className="bc-timer"
            key={`timer-${phaseId}`}
            data-on={isBetting || undefined}
            style={{
              animationDuration: `${game.turnMsTotal}ms`,
              animationDelay: `-${game.turnMsTotal - (game.turnMsLeft ?? 0)}ms`,
            }}
          />
        </section>

        <ul className="bc-players" data-many={count > 4 || undefined}>
          {view.coins.map((coins, seat) => {
            const gain = view.gains[seat]!;
            return (
              <li
                key={seat}
                className="bc-player"
                data-seat-anchor={seat}
                data-me={seat === me || undefined}
                data-done={
                  (stage === "bet" && (seat === me ? isDone : view.done[seat])) || undefined
                }
                data-away={snapshot.seats[seat]?.connected === false || undefined}
                style={{ "--seat": seatColor(seat) } as CSSProperties}
              >
                <span className="bc-face">
                  <Avatar id={snapshot.seats[seat]?.avatar ?? "rat"} />
                  {hasLeader && coins === richest && (isPaid || !isOpening) && (
                    <Crown className="bc-crown" aria-label={t("leader")} />
                  )}
                </span>
                <span className="bc-name">{nameOf(seat)}</span>
                <span className="bc-purse">
                  <Coin />
                  {purseOf(seat)}
                </span>
                <span className="bc-signs">
                  {view.peeked[seat] !== null && <Eye aria-label={t("hasPeeked")} />}
                  {view.starred[seat] && <Star aria-label={t("hasStar")} />}
                  {stage === "bet" && (seat === me ? isDone : view.done[seat]) && (
                    <Check aria-label={t("isDone")} />
                  )}
                </span>
                {isOpening && isPaid && (
                  <b className="bc-gain" data-good={gain > 0 || undefined}>
                    {gain > 0 ? `+${gain}` : gain}
                    {view.gifts[seat]! > 0 && <i>{t("gift", { count: view.gifts[seat]! })}</i>}
                  </b>
                )}
              </li>
            );
          })}
        </ul>

        <section className="bc-table" aria-label={t("table")}>
          {ALL_CELLS.map((cell) => {
            const hits = hitsOf(shownDice, cell);
            const isLoser = read === 3 && hits === 0;
            return (
              <div
                key={cell}
                className="bc-cell"
                data-cell={cell}
                data-hits={hits || undefined}
                data-lost={isLoser || undefined}
                data-hint={secret === cell || undefined}
              >
                <button
                  type="button"
                  onClick={() => putOn(cell)}
                  disabled={!canBet || free < CHIP}
                  aria-label={t("cell", { symbol: symbol(cell), count: myBets[cell]! })}
                >
                  <SymbolArt cell={cell} />
                  <span className="bc-label">{symbol(cell)}</span>
                </button>
                {hits > 0 && (
                  <strong className="bc-times" key={hits}>
                    ×{hits}
                  </strong>
                )}
                <div className="bc-bets">
                  {view.bets.map((_, seat) => {
                    const amount = betsOf(seat)[cell]!;
                    if (amount === 0 || seat === me) return null;
                    return (
                      <span
                        key={`${seat}-${amount}`}
                        className="bc-chip"
                        style={{ "--seat": seatColor(seat) } as CSSProperties}
                        title={nameOf(seat)}
                      >
                        {amount}
                      </span>
                    );
                  })}
                </div>
                {me !== null && myBets[cell]! > 0 && (
                  <button
                    type="button"
                    className="bc-mine"
                    key={`mine-${myBets[cell]}`}
                    style={{ "--seat": seatColor(me) } as CSSProperties}
                    disabled={!canBet}
                    onClick={() => {
                      playSound("place");
                      send(myBets.with(cell, 0), false);
                    }}
                    aria-label={t("takeBack", { symbol: symbol(cell), count: myBets[cell]! })}
                  >
                    <Coin />
                    {myBets[cell]}
                    {canBet && <X aria-hidden="true" />}
                  </button>
                )}
              </div>
            );
          })}
        </section>

        <section className="bc-controls" data-idle={me === null || !isPlaying || undefined}>
          {me === null || !isPlaying ? (
            <History view={view} label={t("history")} />
          ) : (
            <>
              <div className="bc-powers">
                <button
                  type="button"
                  disabled={!canBet || view.peeks[me] === 0 || view.peeked[me] !== null}
                  data-used={(isBetting && view.peeked[me] !== null) || undefined}
                  onClick={() => onMove({ type: "peek" })}
                >
                  <Eye aria-hidden="true" />
                  <span>{t("peek")}</span>
                  <b>{view.peeks[me]}</b>
                </button>
                <button
                  type="button"
                  disabled={!canBet || view.stars[me] === 0 || view.starred[me]}
                  data-used={view.starred[me] || undefined}
                  onClick={() => onMove({ type: "star" })}
                >
                  <Star aria-hidden="true" />
                  <span>{t("star")}</span>
                  <b>{view.stars[me]}</b>
                </button>
                <History view={view} label={t("history")} />
              </div>
              <div className="bc-chips" role="radiogroup" aria-label={t("chips")}>
                {[...CHIPS, "all" as const].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={chip === value}
                    aria-label={value === "all" ? t("allIn") : t("chip", { count: value })}
                    data-value={value}
                    disabled={!canBet}
                    onClick={() => {
                      playSound("place");
                      setChip(value);
                    }}
                  >
                    <span>{value === "all" ? t("allInShort") : value}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="bc-done"
                  data-done={isDone || undefined}
                  disabled={!canBet || isDone || sumOf(myBets) === 0}
                  onClick={() => {
                    playSound("wood");
                    send([...myBets], true);
                  }}
                >
                  {t(isDone ? "ready" : "done")}
                  {bonus > 1 && <small>{t("bonus", { count: bonus })}</small>}
                </button>
              </div>
            </>
          )}
        </section>

        <canvas ref={festiveCanvas} className="bc-festive" aria-hidden="true" />
        {stage === "shake" && isLast && isPlaying && (
          <BoardBanner key="last" tone="danger">
            {t("lastRound")}
          </BoardBanner>
        )}
        {isOpening && isPaid && storm !== null && (
          <BoardBanner key="storm" tone="gold">
            {t("storm", { symbol: symbol(storm) })}
          </BoardBanner>
        )}
        <div className="bc-tools">
          {voice.hasVoice && (
            <button
              type="button"
              onClick={voice.toggle}
              aria-pressed={voice.isOn}
              aria-label={t(voice.isOn ? "voiceOff" : "voiceOn")}
              title={t(voice.isOn ? "voiceOff" : "voiceOn")}
            >
              {voice.isOn ? <Megaphone aria-hidden="true" /> : <MegaphoneOff aria-hidden="true" />}
            </button>
          )}
          {isPlaying && (
            <button
              type="button"
              onClick={() => setIsFull(!isFull)}
              aria-label={t(isFull ? "shrink" : "expand")}
              title={t(isFull ? "shrink" : "expand")}
            >
              {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Kết quả các lượt trước; lượt đang mở chưa đọc xong thì chưa ghi vào. */
function History({ view, label }: { view: BauCuaView; label: string }) {
  const past = view.stage === "open" ? view.history.slice(0, -1) : view.history;
  if (past.length === 0) return null;
  return (
    <ol className="bc-history" aria-label={label}>
      {past
        .slice(-4)
        .toReversed()
        .map((dice, index) => (
          <li key={past.length - index}>
            {dice.map((die, spot) => (
              <SymbolArt key={spot} cell={die} />
            ))}
          </li>
        ))}
    </ol>
  );
}
