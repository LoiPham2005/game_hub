"use client";

import { Crown, Maximize2, Megaphone, Minimize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { Avatar } from "@/components/avatar";
import { SKIP, colorOf, faceOf, handPoints, isWild } from "@/games/colorcards/cards";
import type { ColorMove, ColorView } from "@/games/colorcards/game";
import {
  canPlay,
  needsShout,
  seatAfter,
  swapsHand,
  type ColorEvent,
} from "@/games/colorcards/logic";
import { cn } from "@/lib/cn";
import { TurnClock } from "../../seat-list";
import { playSound } from "../../sound";
import { seatColor, seatName, type BoardProps } from "../types";
import { CardBack, CardFace, SUITS, SuitIcon } from "./card-face";
import { FlyingBack, flyIn, spotRect, type Flight } from "./flight";
import { HandCard, layoutHand } from "./hand";
import { usePlayback } from "./playback";
import { Sparks } from "./sparks";
import "./colorcards.css";

type Choice = { seq: number; card: number; kind: "color" | "target" };

/** Chỗ ngồi của đối thủ, theo chiều kim đồng hồ từ bên trái mình: [x, y] màn ngang, [x, y] màn dọc. */
const PLACES: Record<number, [number, number, number, number][]> = {
  1: [[50, 21, 50, 14]],
  2: [
    [20, 27, 22, 17],
    [80, 27, 78, 17],
  ],
  3: [
    [9, 50, 17, 30],
    [50, 21, 50, 11],
    [91, 50, 83, 30],
  ],
  4: [
    [8, 62, 16, 37],
    [25, 23, 27, 13],
    [75, 23, 73, 13],
    [92, 62, 84, 37],
  ],
  5: [
    [8, 66, 16, 40],
    [16, 24, 16, 20],
    [50, 21, 50, 10],
    [84, 24, 84, 20],
    [92, 66, 84, 40],
  ],
};

const SOUNDS: Partial<Record<ColorEvent["type"], Parameters<typeof playSound>>> = {
  color: ["whoosh"],
  shout: ["shout"],
  caught: ["raspberry"],
  skip: ["whistle"],
  reverse: ["boing"],
  swap: ["whoosh"],
  rotate: ["whoosh"],
  reshuffle: ["shuffle"],
  win: ["bell"],
};

const watchPointer = (onChange: () => void) => {
  const query = matchMedia("(pointer: coarse)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const isCoarse = () => matchMedia("(pointer: coarse)").matches;

export function ColorCardsBoard({
  view,
  snapshot,
  you,
  active,
  onMove,
}: BoardProps<ColorView, ColorMove>) {
  const t = useTranslations("games.colorcards");
  const count = view.handCounts.length;
  const me = you !== null && you < count ? you : null;
  const { scene, event, key, settled } = usePlayback(view, me);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sparks = useRef<Sparks | null>(null);
  /** Chỗ lá bài vừa bấm, để nó bay đúng từ đó ra bàn. */
  const playedFrom = useRef<DOMRect | null>(null);
  /** Thứ tự bay của các lá mới vào tay trong việc đang chiếu. */
  const order = useRef({ key: -1, cards: [] as number[] });
  const [size, setSize] = useState({ width: 800, height: 500 });
  const [choice, setChoice] = useState<Choice | null>(null);
  const [shoutedAt, setShoutedAt] = useState(-1);
  const [refused, setRefused] = useState({ card: -1, times: 0 });
  /** `null`: chưa chọn, điện thoại tự mở to khi vào ván. */
  const [wantsFull, setWantsFull] = useState<boolean | null>(null);
  const isPhone = useSyncExternalStore(watchPointer, isCoarse, () => false);

  const isPlaying = snapshot.status === "playing";
  const isFull = isPlaying && (wantsFull ?? (isPhone && me !== null));
  const canAct = active && settled && !view.finished;
  const { hand } = scene;
  const table = {
    color: scene.color,
    pending: scene.pending,
    drawn: view.drawn,
    mode: view.mode,
    top: view.recent.at(-1)!,
  };
  const playable = canAct ? hand.filter((card) => canPlay(table, card)) : [];
  const picking = canAct && choice?.seq === view.seq ? choice : null;
  const hasShouted = shoutedAt === view.seq;
  const mustShout = canAct && playable.some((card) => needsShout(view.mode, hand.length, card));

  const bottomSeat = me ?? 0;
  const others = Array.from({ length: count - 1 }, (_, index) => (bottomSeat + 1 + index) % count);
  const nameOf = (seat: number) => (seat === me ? t("you") : seatName(snapshot, seat));
  const avatarOf = (seat: number) => snapshot.seats[seat]?.avatar ?? "rat";

  const isPortrait = size.height > size.width;
  const cardWidth = isPortrait
    ? Math.min(82, Math.max(54, size.width * 0.17))
    : Math.min(96, Math.max(46, size.height * 0.15));
  const layout = layoutHand(
    hand.length,
    Math.min(size.width - 24, isPortrait ? 620 : size.width * 0.8),
    cardWidth,
  );

  useEffect(() => {
    const element = stage.current!;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    sparks.current = new Sparks(canvas.current!);
    return () => {
      observer.disconnect();
      sparks.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!isFull) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = overflow);
  }, [isFull]);

  const burst = useCallback((spot: string, suit: number, amount: number) => {
    const box = stage.current?.getBoundingClientRect();
    const rect = spotRect(stage.current, spot);
    if (!box || !rect) return;
    sparks.current?.burst(
      (rect.left + rect.width / 2 - box.left) / box.width,
      (rect.top + rect.height / 2 - box.top) / box.height,
      suit,
      amount,
    );
  }, []);

  // Tiếng và hạt bay của từng việc.
  useEffect(() => {
    if (!event) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const sound = SOUNDS[event.type];
    if (sound) playSound(...sound);
    switch (event.type) {
      case "play": {
        const suit = colorOf(event.card);
        const isPower = faceOf(event.card) >= SKIP;
        timers.push(
          setTimeout(() => {
            playSound("card");
            if (suit !== null) burst("pile", suit, isPower ? 34 : 14);
          }, 300),
        );
        break;
      }
      case "color":
        burst("pile", event.color, 60);
        break;
      case "stack":
        playSound(event.total >= 4 ? "explode" : "thud", 0.8);
        burst("pile", 0, Math.min(90, event.total * 12));
        break;
      case "deal":
      case "draw": {
        const amount = event.type === "deal" ? 10 : Math.min(event.count, 10);
        for (let i = 0; i < amount; i++) {
          timers.push(setTimeout(() => playSound("card", 0.6), i * 130));
        }
        break;
      }
      case "win":
        sparks.current?.confetti();
        break;
    }
    return () => timers.forEach(clearTimeout);
    // `key` đổi là sang việc mới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const wasActing = useRef(false);
  useEffect(() => {
    if (canAct && !wasActing.current) playSound("turn");
    wasActing.current = canAct;
  }, [canAct]);

  function send(card: number, extra: { color?: number; target?: number } = {}) {
    setChoice(null);
    onMove({ type: "play", card, ...extra, shout: hasShouted });
  }

  function pick(card: number, rect: DOMRect) {
    if (!canAct) return;
    if (!playable.includes(card)) {
      setRefused(({ times }) => ({ card, times: times + 1 }));
      playSound("rail");
      return;
    }
    playedFrom.current = rect;
    const isLast = hand.length === 1;
    if (isWild(card) && !isLast) return setChoice({ seq: view.seq, card, kind: "color" });
    if (swapsHand(view.mode, card) && !isLast) {
      if (others.length === 1) return send(card, { target: others[0]! });
      return setChoice({ seq: view.seq, card, kind: "target" });
    }
    send(card);
  }

  const cardLabel = (card: number) => {
    const face = faceOf(card);
    const name = face < SKIP ? String(face) : t(`faces.${FACE_KEYS[face - SKIP]!}`);
    const color = colorOf(card);
    return color === null ? name : `${name} ${t(`suits.${SUITS[color]!.id}`)}`;
  };

  // Lá mới vào tay bay từ chồng bài, hoặc từ người vừa đổi bài cho mình.
  const originSpot =
    event?.type === "deal" || event?.type === "draw" || event?.type === "caught"
      ? "deck"
      : event?.type === "swap"
        ? `seat-${event.seat === me ? event.target : event.seat}`
        : event?.type === "rotate" && me !== null
          ? `seat-${seatAfter(scene, count, me, -1)}`
          : null;
  const origin = () => (originSpot ? spotRect(stage.current, originSpot) : null);
  const orderOf = (card: number) => {
    if (order.current.key !== key) order.current = { key, cards: [] };
    const { cards } = order.current;
    if (!cards.includes(card)) cards.push(card);
    return cards.indexOf(card);
  };

  const flights = event ? flightsOf(event, scene.direction, me) : [];
  const bubbles = event ? bubbleOf(event) : null;
  const winner = view.finished && settled ? view.handCounts.indexOf(0) : -1;
  const suit = SUITS[scene.color]!;

  function bubbleOf(item: ColorEvent): { seat: number; text: string; kind: string } | null {
    switch (item.type) {
      case "shout":
        return { seat: item.seat, text: t("oneCard"), kind: "shout" };
      case "caught":
        return { seat: item.seat, text: `+${item.count}`, kind: "bad" };
      case "draw":
        return { seat: item.seat, text: `+${item.count}`, kind: item.forced ? "bad" : "plain" };
      case "skip":
        return { seat: item.seat, text: t("skipped"), kind: "bad" };
      default:
        return null;
    }
  }

  function headlineOf(item: ColorEvent): { text: string; kind: string } | null {
    switch (item.type) {
      case "deal":
        return { text: t("deal"), kind: "deal" };
      case "color":
        return { text: t(`suits.${SUITS[item.color]!.id}`), kind: "color" };
      case "stack":
        return { text: `+${item.total}`, kind: "stack" };
      case "caught":
        return {
          text: t(item.seat === me ? "caughtYou" : "caught", {
            name: nameOf(item.seat),
            by: nameOf(item.by),
          }),
          kind: "caught",
        };
      case "skip":
        return {
          text: t(item.seat === me ? "skipYou" : "skip", { name: nameOf(item.seat) }),
          kind: "skip",
        };
      case "reverse":
        return { text: t("reverse"), kind: "reverse" };
      case "swap":
        return {
          text: t(item.target === me ? "swapYou" : "swap", {
            name: nameOf(item.seat),
            other: nameOf(item.target),
          }),
          kind: "swap",
        };
      case "rotate":
        return { text: t("rotate"), kind: "swap" };
      case "reshuffle":
        return { text: t("reshuffle"), kind: "small" };
      case "win":
        return {
          text: item.seat === me ? t("youWin") : t("wins", { name: nameOf(item.seat) }),
          kind: "win",
        };
      case "exhausted":
        return { text: t("exhausted"), kind: "caught" };
      default:
        return null;
    }
  }
  const headline = event && headlineOf(event);

  function promptText(): string {
    if (view.finished) return settled ? t("over") : "";
    if (!canAct) {
      return scene.turn === me ? "" : t("turnOf", { name: nameOf(scene.turn) });
    }
    if (picking) return t(picking.kind === "color" ? "pickColor" : "pickTarget");
    if (view.drawn !== null) return t("playDrawn");
    if (scene.pending > 0) {
      return t(playable.length > 0 ? "pendingCounter" : "pendingTake", { count: scene.pending });
    }
    return t(playable.length > 0 ? "yourTurn" : "mustDraw");
  }

  const seatPanel = (seat: number, place?: [number, number, number, number]) => {
    const isTurn = scene.turn === seat && !view.finished;
    const left = scene.handCounts[seat]!;
    const shown = view.revealed && settled ? view.revealed[seat]! : null;
    const canTarget = picking?.kind === "target" && seat !== me;
    const bubble = bubbles?.seat === seat ? bubbles : null;
    const body = (
      <>
        <span className="cc-avatar" data-spot={`seat-${seat}`} data-seat-anchor={seat}>
          <Avatar id={avatarOf(seat)} className="size-full" />
          {winner === seat && <Crown className="cc-crown" aria-hidden="true" />}
          {left === 1 && !view.finished && <b className="cc-alarm">{t("oneLeft")}</b>}
        </span>
        <span className="cc-name">{nameOf(seat)}</span>
        {seat !== me && !shown && (
          <span className="cc-fan" aria-hidden="true">
            {Array.from({ length: Math.min(left, 7) }, (_, index) => (
              <i
                key={index}
                style={{ "--i": index - (Math.min(left, 7) - 1) / 2 } as CSSProperties}
              />
            ))}
          </span>
        )}
        {(seat !== me || !shown) && (
          <span className="cc-count" title={t("cards", { count: left })}>
            <span className="sr-only">{t("cards", { count: left })}</span>
            <span aria-hidden="true">{left}</span>
          </span>
        )}
        {shown && shown.length > 0 && (
          <span className="cc-points">{t("points", { count: handPoints(shown) })}</span>
        )}
        {shown && seat !== me && shown.length > 0 && (
          <span className="cc-shown">
            {shown.slice(0, 10).map((card) => (
              <span key={card} className="cc-card" title={cardLabel(card)}>
                <CardFace card={card} />
              </span>
            ))}
          </span>
        )}
        {isTurn && settled && (
          <span className="cc-clock">
            <TurnClock game={snapshot.game} />
          </span>
        )}
        {bubble && (
          <span key={key} className="cc-bubble" data-kind={bubble.kind}>
            {bubble.text}
          </span>
        )}
      </>
    );
    const props = {
      className: cn("cc-seat", seat === bottomSeat && "cc-me"),
      "data-turn": isTurn,
      "data-danger": left === 1 && !view.finished,
      style: {
        "--seat": seatColor(seat),
        ...(place && {
          "--x": `${place[0]}%`,
          "--y": `${place[1]}%`,
          "--px": `${place[2]}%`,
          "--py": `${place[3]}%`,
        }),
      } as CSSProperties,
    };
    return canTarget ? (
      <button
        key={seat}
        type="button"
        data-target="true"
        aria-label={t("swapWith", { name: nameOf(seat) })}
        onClick={() => send(picking.card, { target: seat })}
        {...props}
      >
        {body}
      </button>
    ) : (
      <div key={seat} {...props}>
        {body}
      </div>
    );
  };

  return (
    <section className={cn("cc-game", isFull && "cc-full")}>
      <div
        ref={stage}
        className="cc-stage"
        data-suit={suit.id}
        data-shake={event?.type === "stack" && event.total >= 4}
        role="group"
        aria-label={t("board")}
        style={
          {
            "--suit": suit.main,
            "--suit-deep": suit.deep,
            "--suit-light": suit.light,
            "--suit-glow": suit.glow,
            "--hand-card": `${cardWidth}px`,
          } as CSSProperties
        }
      >
        <Lanterns />
        <div className="cc-area">
          <div className="cc-table" aria-hidden="true">
            <span key={scene.color} className="cc-wave" />
            <SuitIcon suit={scene.color} className="cc-emblem" />
          </div>
          <Direction direction={scene.direction} />

          {others.map((seat, index) => seatPanel(seat, PLACES[others.length]![index]))}

          <div className="cc-center">
            <button
              type="button"
              className="cc-deck"
              data-spot="deck"
              data-call={canAct && view.drawn === null && playable.length === 0}
              data-thick={Math.ceil(scene.pileCount / 25)}
              disabled={!canAct || view.drawn !== null || picking !== null}
              aria-label={scene.pending > 0 ? t("take", { count: scene.pending }) : t("draw")}
              onClick={() => onMove({ type: "draw" })}
            >
              <span className="cc-card">
                <CardBack />
              </span>
              <span className="cc-deck-label">
                {canAct && view.drawn === null
                  ? scene.pending > 0
                    ? t("take", { count: scene.pending })
                    : t("draw")
                  : scene.pileCount}
              </span>
            </button>
            <div className="cc-pile" data-spot="pile" role="img" aria-label={cardLabel(table.top)}>
              {scene.recent.map((card, index) => (
                <PileCard
                  key={card}
                  card={card}
                  isTop={index === scene.recent.length - 1}
                  isMine={event?.type === "play" && event.seat === me}
                  from={() => {
                    if (event?.type !== "play" || event.card !== card) return null;
                    if (event.seat !== me) return spotRect(stage.current, `seat-${event.seat}`);
                    return playedFrom.current ?? spotRect(stage.current, "hand");
                  }}
                />
              ))}
            </div>
            <p className="cc-suit">
              <SuitIcon suit={scene.color} />
              {t(`suits.${suit.id}`)}
            </p>
            {scene.pending > 0 && (
              <b key={scene.pending} className="cc-pending">
                +{scene.pending}
              </b>
            )}
          </div>

          {picking?.kind === "color" && (
            <div className="cc-picker" role="dialog" aria-label={t("pickColor")}>
              <button
                type="button"
                className="cc-cancel"
                aria-label={t("cancel")}
                onClick={() => setChoice(null)}
              />
              <div className="cc-sails">
                {SUITS.map(({ id, main, light, deep }, color) => (
                  <button
                    key={id}
                    type="button"
                    style={{ "--main": main, "--light": light, "--deep": deep } as CSSProperties}
                    onClick={() => send(picking.card, { color })}
                  >
                    <SuitIcon suit={color} />
                    {t(`suits.${id}`)}
                    <small>
                      {t("have", { count: hand.filter((card) => colorOf(card) === color).length })}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          )}

          {headline && (
            <p key={key} className="cc-headline" data-kind={headline.kind} aria-live="polite">
              {event?.type === "color" && <SuitIcon suit={event.color} />}
              {headline.text}
            </p>
          )}
        </div>

        <div className="cc-bottom">
          <div className="cc-bar">
            {seatPanel(bottomSeat)}
            <p className="cc-prompt" data-active={canAct} aria-live="polite">
              {promptText()}
            </p>
            <div className="cc-actions">
              {canAct && view.drawn !== null && (
                <button type="button" className="cc-keep" onClick={() => onMove({ type: "keep" })}>
                  {t("keep")}
                </button>
              )}
              {picking && (
                <button type="button" className="cc-keep" onClick={() => setChoice(null)}>
                  {t("cancel")}
                </button>
              )}
              {mustShout && (
                <button
                  type="button"
                  className="cc-shout"
                  aria-pressed={hasShouted}
                  onClick={() => {
                    setShoutedAt(view.seq);
                    playSound("shout");
                  }}
                >
                  <Megaphone aria-hidden="true" />
                  {t("oneCard")}
                </button>
              )}
            </div>
          </div>
          {me !== null && (
            <div
              className="cc-hand"
              data-spot="hand"
              role="group"
              aria-label={t("hand")}
              style={{ width: layout.width, height: layout.height }}
            >
              {hand.map((card, index) => (
                <HandCard
                  key={card}
                  card={card}
                  label={cardLabel(card)}
                  spot={layout.spots[index]!}
                  isPlayable={playable.includes(card)}
                  isDimmed={canAct && !playable.includes(card)}
                  isFresh={canAct && view.drawn === card}
                  shake={refused.card === card ? refused.times : 0}
                  origin={origin}
                  orderOf={orderOf}
                  onPick={pick}
                />
              ))}
            </div>
          )}
        </div>

        {flights.map((flight, index) => (
          <FlyingBack key={`${key}-${index}`} stage={stage} {...flight} />
        ))}
        <canvas ref={canvas} className="cc-sparks" aria-hidden="true" />
        {view.mode === "chaos" && <p className="cc-mode">{t("chaos")}</p>}
        <button
          type="button"
          className="cc-size"
          hidden={!isPlaying}
          aria-label={t(isFull ? "shrink" : "expand")}
          title={t(isFull ? "shrink" : "expand")}
          onClick={() => setWantsFull(!isFull)}
        >
          {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
        </button>
      </div>
    </section>
  );
}

/** Theo thứ tự mã lá phép trong `cards.ts`, bắt đầu từ `SKIP`. */
const FACE_KEYS = ["skip", "reverse", "drawTwo", "wild", "wildFour"] as const;

/** Lá úp bay của những việc không dính tới tay mình. */
function flightsOf(event: ColorEvent, direction: 1 | -1, me: number | null): Flight[] {
  const count = event.counts.length;
  const seats = event.counts.map((_, seat) => seat);
  const several = (from: string, to: string, amount: number, gap = 130, start = 0): Flight[] =>
    Array.from({ length: Math.min(amount, 10) }, (_, index) => ({
      from,
      to,
      delay: start + index * gap,
    }));
  switch (event.type) {
    case "deal":
      return seats
        .filter((seat) => seat !== me)
        .flatMap((seat) => several("deck", `seat-${seat}`, 5, 260, seat * 45));
    case "draw":
    case "caught":
      return event.seat === me ? [] : several("deck", `seat-${event.seat}`, event.count);
    case "swap":
      return [
        ...several(`seat-${event.seat}`, `seat-${event.target}`, 4, 90),
        ...several(`seat-${event.target}`, `seat-${event.seat}`, 4, 90),
      ];
    case "rotate":
      return seats.flatMap((seat) =>
        several(`seat-${seat}`, `seat-${seatAfter({ direction }, count, seat)}`, 3, 110),
      );
    default:
      return [];
  }
}

function PileCard({
  card,
  isTop,
  isMine,
  from,
}: {
  card: number;
  isTop: boolean;
  isMine: boolean;
  from: () => DOMRect | null;
}) {
  const body = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const rect = from();
    if (rect)
      flyIn(body.current!, rect, { turn: isMine ? -10 : 160, flip: !isMine, duration: 420 });
    // Chỉ bay một lần lúc lá bài vừa được đánh ra.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Mỗi lá nằm lệch một kiểu cố định, nhìn như ném tay.
  const style = {
    "--turn": `${((card * 47) % 33) - 16}deg`,
    "--dx": `${((card * 29) % 13) - 6}%`,
    "--dy": `${((card * 17) % 11) - 5}%`,
  } as CSSProperties;
  return (
    <span className="cc-pile-card" data-top={isTop} style={style}>
      <span ref={body} className="cc-card cc-flip">
        <CardFace card={card} />
        <span className="cc-flip-back">
          <CardBack />
        </span>
      </span>
    </span>
  );
}

/** Hai mũi tên chạy vòng quanh bàn theo chiều đang đi. */
function Direction({ direction }: { direction: 1 | -1 }) {
  return (
    <div className="cc-direction" data-reversed={direction === -1} aria-hidden="true">
      <div>
        <svg viewBox="-100 -100 200 200">
          {[0, 120, 240].map((turn) => (
            <g key={turn} transform={`rotate(${turn})`}>
              <path
                d="M-86 -8A86 86 0 0 1 22 -83"
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <path
                d="M17-99L42-76 12-66z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinejoin="round"
              />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

const LANTERNS = [6, 19, 33, 47, 61, 74, 87, 97];

/** Dây đèn lồng của phiên chợ đêm. */
function Lanterns() {
  return (
    <div className="cc-lanterns" aria-hidden="true">
      <svg viewBox="0 0 100 10" preserveAspectRatio="none">
        <path
          d="M-2 1Q12 7 26 2.5T54 2.5T80 2.5T103 1"
          fill="none"
          stroke="#0d0a24"
          strokeWidth=".35"
        />
      </svg>
      {LANTERNS.map((x, index) => (
        <i
          key={x}
          style={
            {
              left: `${x}%`,
              "--lamp": SUITS[index % 4]!.light,
              "--drop": `${(index * 37) % 50}%`,
              animationDelay: `${index * -0.7}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
