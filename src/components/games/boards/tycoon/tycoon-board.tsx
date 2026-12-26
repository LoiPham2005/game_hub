"use client";

import "./tycoon.css";
import { Crown, KeyRound } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import { lotTile } from "@/games/tycoon/board";
import {
  FEVER_ROUNDS,
  HOTEL,
  buildableLots,
  isFever,
  lotValue,
  lotsOf,
  type Party,
  type TycoonEvent,
  type TycoonMove,
  type TycoonView,
} from "@/games/tycoon/logic";
import { TurnClock } from "../../seat-list";
import { playSound } from "../../sound";
import { seatColor, seatName, type BoardProps } from "../types";
import { BoardScene } from "./board-scene";
import { BuyCard, DebtCard, InfoCard, JailCard, LuckyCard, TakeoverCard } from "./cards";
import { Dice } from "./dice";
import { usePlayback, type Playback } from "./playback";

/** Bấm mà server không nhận thì sau quãng này mở khoá nút lại. */
const RESEND_MS = 1_500;

export function TycoonBoard({
  view,
  snapshot,
  you,
  active,
  onMove,
}: BoardProps<TycoonView, TycoonMove>) {
  const t = useTranslations("games.tycoon");
  const format = useFormatter();
  const money = useCallback((amount: number) => format.number(amount), [format]);
  const playback = usePlayback(view);
  const { event, key, settledSeq } = playback;
  const settled = settledSeq === view.seq;
  const [picked, setPicked] = useState<number | null>(null);
  const [sentSeq, setSentSeq] = useState<number | null>(null);

  const yourMove = active && settled && !view.finished && sentSeq !== view.seq;
  const act = useCallback(
    (move: TycoonMove) => {
      setSentSeq(view.seq);
      setPicked(null);
      setTimeout(() => setSentSeq(null), RESEND_MS);
      onMove(move);
    },
    [view.seq, onMove],
  );

  useEffect(() => {
    if (event) playEventSound(event, you);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const lastTurn = useRef(view.turn);
  useEffect(() => {
    if (!settled) return;
    if (active && lastTurn.current !== view.turn) playSound("turn");
    lastTurn.current = view.turn;
  }, [settled, active, view.turn]);

  const buildable = yourMove ? buildableLots(view) : [];
  const player = view.players[view.turn]!;
  const nameOf = (seat: number) => seatName(snapshot, seat);
  const fever = isFever(view);
  const canRoll = yourMove && view.phase === "roll" && player.jail === 0;

  let card = null;
  if (event?.type === "card") {
    card = <LuckyCard key={key} card={event.card} name={nameOf(event.seat)} />;
  } else if (yourMove && view.phase === "buy") {
    card = <BuyCard view={view} money={money} act={act} />;
  } else if (yourMove && view.phase === "takeover") {
    const owner = view.lots[player.position]!.owner!;
    card = <TakeoverCard view={view} money={money} owner={nameOf(owner)} act={act} />;
  } else if (yourMove && view.phase === "debt") {
    card = <DebtCard key={view.seq} view={view} money={money} act={act} />;
  } else if (picked !== null && !event) {
    const { owner } = view.lots[picked]!;
    card = (
      <InfoCard
        view={view}
        tile={picked}
        money={money}
        owner={owner === null ? null : nameOf(owner)}
        you={you}
        canBuild={buildable.includes(picked)}
        yourMove={yourMove && view.phase === "roll"}
        act={act}
        onClose={() => setPicked(null)}
      />
    );
  } else if (yourMove && player.jail > 0) {
    card = <JailCard view={view} money={money} act={act} />;
  }

  const caption = event ? eventText(event) : null;

  return (
    <div className="tc-game">
      <Hud view={view} snapshot={snapshot} you={you} playback={playback} settled={settled} />
      <div className="tc-stage" data-fever={fever}>
        <BoardScene
          view={view}
          snapshot={snapshot}
          playback={playback}
          money={money}
          focus={picked ?? (yourMove && view.phase !== "roll" ? player.position : null)}
          buildable={buildable}
          onPick={(tile) => setPicked((current) => (current === tile ? null : tile))}
        />
        <div className="tc-center">
          <p className="tc-round">
            <span>{t("round", { round: view.round, total: view.maxRounds })}</span>
            {fever && <b>{t("feverTag")}</b>}
          </p>
          <button
            type="button"
            className="tc-roll"
            disabled={!canRoll}
            data-ready={canRoll}
            aria-label={t("roll")}
            onClick={() => act({ type: "roll" })}
          >
            <Dice dice={view.dice ?? [6, 6]} rolls={view.rolls} />
            {canRoll && <span className="tc-roll-label">{t("roll")}</span>}
          </button>
          <p className="tc-caption" aria-live="polite" data-shown={caption !== null || canRoll}>
            {caption ?? (canRoll && t(buildable.length > 0 ? "yourTurnBuild" : "yourTurn"))}
          </p>
          {event?.type === "set" || event?.type === "fever" || event?.type === "bankrupt" ? (
            <p key={key} className="tc-banner" data-tone={event.type}>
              {event.type === "set"
                ? t("setBanner", { group: t(`groups.${event.group}`) })
                : event.type === "fever"
                  ? t("feverBanner", { count: FEVER_ROUNDS })
                  : t("log.bankrupt", { name: nameOf(event.seat) })}
            </p>
          ) : null}
          {card && <div className="tc-card-slot">{card}</div>}
        </div>
      </div>
    </div>
  );

  function partyName(party: Party): string {
    return typeof party === "number" ? nameOf(party) : t(party);
  }

  function eventText(item: TycoonEvent): string | null {
    const tileName = (tile: number) => t(`tiles.${lotTile(tile)!.id}`);
    switch (item.type) {
      case "roll": {
        const [a, b] = item.dice;
        return t(a === b ? "log.double" : "log.roll", { name: nameOf(item.seat), sum: a + b });
      }
      case "move":
        return null;
      case "pay":
        return t(`log.pay.${item.reason}`, {
          from: partyName(item.from),
          to: partyName(item.to),
          amount: money(item.amount),
        });
      case "buy":
        return t("log.buy", { name: nameOf(item.seat), tile: tileName(item.tile) });
      case "takeover":
        return t("log.takeover", {
          name: nameOf(item.seat),
          tile: tileName(item.tile),
          from: nameOf(item.from),
        });
      case "build":
        return t(item.level === HOTEL ? "log.hotel" : "log.build", {
          name: nameOf(item.seat),
          tile: tileName(item.tile),
        });
      case "damage":
        return t("log.damage", { name: nameOf(item.seat), tile: tileName(item.tile) });
      case "set":
        return t("log.set", { name: nameOf(item.seat) });
      case "card":
      case "jail":
      case "stay":
      case "bankrupt":
        return t(`log.${item.type}`, { name: nameOf(item.seat) });
      case "freed":
        return t(`log.freed.${item.how}`, { name: nameOf(item.seat) });
      case "sell":
        return t("log.sell", {
          name: nameOf(item.seat),
          count: item.tiles.length,
          amount: money(item.amount),
        });
      case "fever":
        return t("fever");
    }
  }
}

function Hud({
  view,
  snapshot,
  you,
  playback,
  settled,
}: Pick<BoardProps<TycoonView, TycoonMove>, "view" | "snapshot" | "you"> & {
  playback: Playback;
  settled: boolean;
}) {
  const t = useTranslations("games.tycoon");
  const format = useFormatter();
  const { scene, deltas, key, turn } = playback;
  const live: TycoonView = { ...view, lots: scene.lots };
  const { game } = snapshot;
  const clock =
    settled && game && game.turnMsLeft !== null
      ? { ...game, turnMsLeft: Math.min(game.turnMsLeft, game.turnMsTotal) }
      : null;

  return (
    <ul className="tc-hud" data-count={view.players.length}>
      {view.players.map((player, seat) => {
        const land = lotsOf(live, seat).reduce((sum, tile) => sum + lotValue(live, tile), 0);
        const delta = deltas[seat]!;
        const place = snapshot.status === "finished" ? snapshot.result?.places[seat] : null;
        const seated = snapshot.seats[seat];
        return (
          <li
            key={seat}
            style={{ "--seat": seatColor(seat) } as CSSProperties}
            data-turn={!view.finished && turn === seat}
            data-out={scene.out[seat]}
          >
            {seated && (
              <span data-seat-anchor={seat}>
                <Avatar id={seated.avatar} className="tc-face-pic" />
              </span>
            )}
            <div>
              <p className="tc-who">
                <span>{seat === you ? t("you") : seatName(snapshot, seat)}</span>
                {place === 1 && <Crown aria-hidden="true" />}
                {player.passes > 0 && <KeyRound role="img" aria-label={t("hasPass")} />}
              </p>
              <p className="tc-cash">
                <CountUp value={scene.money[seat]!} />
              </p>
              <p className="tc-worth">
                {scene.out[seat]
                  ? t("out")
                  : t("worth", { amount: format.number(scene.money[seat]! + land) })}
              </p>
            </div>
            {delta !== 0 && (
              <b key={key} className="tc-delta" data-up={delta > 0} aria-hidden="true">
                {format.number(delta, { signDisplay: "always" })}
              </b>
            )}
            <TurnClock game={view.turn === seat ? clock : null} />
          </li>
        );
      })}
    </ul>
  );
}

/** Số tiền chạy dần tới giá trị mới, để mắt kịp thấy tăng hay giảm. */
function CountUp({ value }: { value: number }) {
  const format = useFormatter();
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, (now - started) / 550);
      current.current = Math.round(from + (value - from) * (1 - (1 - progress) ** 3));
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return format.number(shown);
}

function playEventSound(event: TycoonEvent, you: number | null): void {
  switch (event.type) {
    case "roll":
      return playSound("roll");
    case "pay":
      if (event.reason === "festival") return playSound("win");
      // Tiền của mình thì nghe rõ, của người khác chỉ thoảng qua.
      return playSound("coin", event.from === you || event.to === you ? 1 : 0.4);
    case "buy":
      return playSound("cash");
    case "takeover":
      playSound("cash");
      return playSound("crash", 0.5);
    case "build":
      return playSound("hammer", 0.8);
    case "damage":
      return playSound("crash");
    case "set":
      return playSound("pickup");
    case "card":
      return playSound("whoosh");
    case "jail":
      return playSound("clank");
    case "freed":
      return playSound("pop");
    case "sell":
      return playSound("cash", 0.6);
    case "bankrupt":
      return playSound("lose");
    case "fever":
      return playSound("bell");
    default:
  }
}
