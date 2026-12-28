"use client";

import {
  ArrowBigDown,
  ArrowBigLeft,
  ArrowBigRight,
  ArrowBigUp,
  Hand,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Avatar } from "@/components/avatar";
import {
  CALL_GAP,
  TICK_MS,
  isGood,
  type CallWord,
  type ClaypotMove,
  type ClaypotView,
} from "@/games/claypot/logic";
import { YARD, type PotKind } from "@/games/claypot/yard";
import { cn } from "@/lib/cn";
import { playSound } from "../../sound";
import { drawFace } from "../avatar-face";
import { seatColor, seatName, type BoardProps } from "../types";
import { useCue } from "../use-cue";
import { useFullStage } from "../use-full-stage";
import { useVoice } from "../voice";
import { ClaypotEngine, type MapParts } from "./engine";
import { WALK_MS, hudOf, type Hud } from "./hud";
import { Steering, listenCalls, type SteerAction } from "./steering";
import "./claypot.css";

/** Cả bàn hô cùng lúc thì giọng đọc chỉ kịp đọc bấy nhiêu. */
const SAY_GAP_MS = 750;
const POT_ICONS: Record<PotKind | "miss", string> = {
  gold: "🪙",
  candy: "🍬",
  flour: "☁️",
  water: "💦",
  miss: "💨",
};
const CALL_ICONS: Record<CallWord, ReactNode> = {
  left: <ArrowBigLeft aria-hidden="true" />,
  forward: <ArrowBigUp aria-hidden="true" />,
  right: <ArrowBigRight aria-hidden="true" />,
  back: <ArrowBigDown aria-hidden="true" />,
  stop: <Hand aria-hidden="true" />,
  hit: <span aria-hidden="true">💥</span>,
};
const PAD_ORDER: CallWord[] = ["left", "forward", "right", "back", "stop", "hit"];

export function ClaypotBoard({
  view,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<ClaypotView, ClaypotMove>) {
  const t = useTranslations("games.claypot");
  const locale = useLocale();
  const stageRef = useRef<HTMLDivElement>(null);
  const faces = useRef<HTMLDivElement>(null);
  const anchors = useRef<(HTMLElement | null)[]>([]);
  const map = useRef<MapParts>({ yard: null, striker: null, pots: [] });
  const send = useRef(onMove);
  const [hud, setHud] = useState<Hud>(() => hudOf(view));
  const [isBroken, setIsBroken] = useState(false);
  const { hasVoice, isOn, toggle, say } = useVoice(locale);

  const isPlaying = snapshot.status === "playing";
  const [wantsFull, setWantsFull] = useFullStage(isPlaying, you !== null);
  const isFull = wantsFull && !isBroken;
  const seats = view.scores.map((_, seat) => seat);
  const nameOf = (seat: number) => (seat === you ? t("you") : seatName(snapshot, seat));
  const avatarOf = (seat: number) => snapshot.seats[seat]?.avatar ?? "rat";
  const avatars = seats.map(avatarOf).join(" ");
  const seatCount = seats.length;

  useEffect(() => {
    send.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    let shown = "";
    let engine: ClaypotEngine;
    try {
      engine = new ClaypotEngine({
        stage: stageRef.current!,
        live,
        colors: Array.from({ length: seatCount }, (_, seat) =>
          root.getPropertyValue(`--seat-${seat}`).trim(),
        ),
        anchors: anchors.current,
        map: map.current,
        // Khung hình tới 20 lần mỗi giây; chỉ vẽ lại phần chữ khi có gì đổi.
        onFrame: (frame) => {
          const next = hudOf(frame);
          const key = JSON.stringify(next);
          if (key === shown) return;
          shown = key;
          setHud(next);
        },
      });
    } catch (error) {
      // Trình duyệt tắt WebGL hoặc máy quá cũ.
      console.error("Claypot scene failed to start", error);
      const timer = setTimeout(() => setIsBroken(true));
      return () => clearTimeout(timer);
    }
    faces.current!.querySelectorAll("svg").forEach((svg, seat) => {
      void drawFace(svg).then((face) => engine.setFace(seat, face));
    });
    return () => engine.stop();
  }, [live, avatars, seatCount]);

  const { stage, striker, isBlind } = hud;
  const isStriker = you === striker;
  const canSteer = isPlaying && isStriker && stage === "walk";
  const canCall = isPlaying && you !== null && !isStriker && stage === "walk";
  const myRole = you === null ? null : hud.roles[you]!;
  const latest = hud.shouts.reduce(
    (last, call) => (call && call.id > (last?.id ?? 0) ? call : last),
    null,
  );
  const saidAt = useRef(0);
  useCue(latest?.id ?? 0, () => {
    if (!latest) return;
    playSound("hey", isBlind || latest.seat === you ? 0.8 : 0.35);
    if (!isBlind || performance.now() - saidAt.current < SAY_GAP_MS) return;
    saidAt.current = performance.now();
    say(t(`calls.${latest.word}`), { rate: 1.25 });
  });
  useCue(`${hud.turn}-${stage}`, () => {
    if (stage === "ready") playSound("gong", 0.5);
    if (stage === "over") playSound("firecracker");
  });

  const call = useCallback((word: CallWord) => send.current({ type: "call", word }), []);

  return (
    <section className={cn("cp-game", isFull && "cp-full")}>
      <div ref={faces} hidden>
        {seats.map((seat) => (
          <Avatar key={seat} id={avatarOf(seat)} />
        ))}
      </div>
      <div
        ref={stageRef}
        className="cp-stage"
        role="group"
        aria-label={t("board")}
        data-blind={isBlind}
        data-stage={stage}
      >
        {/* Khung 3D do ClaypotEngine tự đặt vào đây. */}
        <div className="cp-cloth" aria-hidden="true" />
        {seats.map((seat) => {
          const shout = hud.shouts[seat];
          return (
            <span
              key={seat}
              ref={(element) => {
                anchors.current[seat] = element;
              }}
              className="cp-anchor"
              data-seat-anchor={seat}
              data-self={isBlind && seat === striker}
              style={{ "--seat": seatColor(seat) } as CSSProperties}
            >
              {shout && stage === "walk" && (
                <span key={shout.id} className="cp-shout" data-word={shout.word}>
                  {!isBlind && <Avatar id={avatarOf(seat)} className="size-6" />}
                  {CALL_ICONS[shout.word]}
                  {t(`calls.${shout.word}`)}
                </span>
              )}
              <span className="cp-tag">
                {isBlind && <Avatar id={avatarOf(seat)} className="size-6" />}
                <span className="truncate">{nameOf(seat)}</span>
              </span>
            </span>
          );
        })}
        {isBroken && <p className="cp-broken">{t("noWebgl")}</p>}

        <div className="cp-top">
          <p className="cp-turn">{t("turn", { turn: hud.turn + 1, total: hud.total })}</p>
          {hud.seconds !== null && (
            <div className="cp-timer" data-low={hud.seconds <= 6}>
              <span style={{ width: `${(hud.seconds * 100_000) / WALK_MS}%` }} />
              <b role="timer">{hud.seconds}</b>
            </div>
          )}
        </div>

        <ol className="cp-scores" aria-label={t("scores")}>
          {hud.ranking.map((seat, index) => (
            <li
              key={seat}
              data-you={seat === you}
              data-striker={seat === striker && stage !== "over"}
              style={{ "--seat": seatColor(seat), "--row": index } as CSSProperties}
            >
              <Avatar id={avatarOf(seat)} className="size-6" />
              <span className="truncate">{nameOf(seat)}</span>
              <b>{hud.scores[seat]}</b>
              {stage === "result" && hud.gains[seat]! > 0 && <i>+{hud.gains[seat]}</i>}
            </li>
          ))}
        </ol>

        <div className="cp-tools">
          {hasVoice && you !== null && (
            <button
              type="button"
              aria-pressed={isOn}
              aria-label={t("voice")}
              title={t("voice")}
              onClick={toggle}
            >
              {isOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
            </button>
          )}
          <button
            type="button"
            hidden={!isPlaying || isBroken}
            aria-label={t(isFull ? "shrink" : "expand")}
            title={t(isFull ? "shrink" : "expand")}
            onClick={() => setWantsFull(!isFull)}
          >
            {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          </button>
        </div>

        {/* Người đứng hô nhìn bản đồ là biết niêu nằm bên nào của người bịt mắt. */}
        {(stage === "walk" || stage === "swing") && !isBlind && (
          <svg className="cp-map" viewBox="-8 -8 16 16" aria-hidden="true">
            <g
              ref={(element) => {
                map.current.yard = element;
              }}
            >
              <rect
                className="cp-map-yard"
                x={-YARD.x}
                y={YARD.far}
                width={YARD.x * 2}
                height={YARD.near - YARD.far}
                rx="0.4"
              />
              <path className="cp-map-rope" d={`M${-YARD.x} 0H${YARD.x}`} />
              {hud.pots.map((kind, index) => (
                <g
                  key={index}
                  ref={(element) => {
                    map.current.pots[index] = element;
                  }}
                  className="cp-map-pot"
                  data-good={isGood(kind)}
                  data-kind={kind}
                >
                  <circle r="0.86" />
                  <text textAnchor="middle" y="0.38">
                    {kind && POT_ICONS[kind]}
                  </text>
                </g>
              ))}
              <g
                ref={(element) => {
                  map.current.striker = element;
                }}
              >
                <path className="cp-map-me" d="M0 -1.5L1.1 1.1L0 0.5L-1.1 1.1Z" />
              </g>
            </g>
          </svg>
        )}

        {stage === "ready" && (
          <Briefing
            key={hud.turn}
            role={isStriker ? "striker" : myRole}
            name={nameOf(striker)}
            avatar={avatarOf(striker)}
          />
        )}
        {(stage === "result" || (stage === "over" && isPlaying)) && (
          <Outcome key={stage} hud={hud} nameOf={nameOf} avatarOf={avatarOf} />
        )}

        <div className="cp-bottom">
          {stage === "spin" && (
            <p className="cp-note">
              {isBlind ? t("dizzy") : t("spinning", { name: nameOf(striker) })}
            </p>
          )}
          {(canSteer || (canCall && myRole !== null)) && (
            <p className="cp-note" data-role={isStriker ? "striker" : myRole}>
              {isStriker
                ? hud.foeCount === null
                  ? t("doubtMaybe")
                  : t("doubt", { count: hud.foeCount })
                : t(`role.${myRole!}Short`, { name: nameOf(striker) })}
            </p>
          )}
          {canSteer && <StrikerPad send={send} />}
          {canCall && <CallPad onCall={call} />}
        </div>
        <p className="sr-only" aria-live="assertive">
          {isBlind && latest && `${nameOf(latest.seat)}: ${t(`calls.${latest.word}`)}`}
        </p>
      </div>
      {isPlaying && you !== null && (
        <p className="cp-keys">{t(isStriker ? "keysStriker" : "keysCaller")}</p>
      )}
    </section>
  );
}

type SeatAvatar = Parameters<typeof Avatar>[0]["id"];

/** Đầu lượt: ai bịt mắt, mình thuộc phe nào. */
function Briefing({
  role,
  name,
  avatar,
}: {
  role: "striker" | "friend" | "foe" | null;
  name: string;
  avatar: SeatAvatar;
}) {
  const t = useTranslations("games.claypot");
  return (
    <div className="cp-brief" data-role={role ?? "none"} role="status">
      <Avatar id={avatar} className="cp-brief-face" />
      <div>
        <p className="cp-brief-title">
          {role === null ? t("role.watch", { name }) : t(`role.${role}`)}
        </p>
        {role !== null && <p>{t(`role.${role}Goal`, { name })}</p>}
      </div>
    </div>
  );
}

function Outcome({
  hud,
  nameOf,
  avatarOf,
}: {
  hud: Hud;
  nameOf: (seat: number) => string;
  avatarOf: (seat: number) => SeatAvatar;
}) {
  const t = useTranslations("games.claypot");
  if (hud.stage === "over") {
    const top = hud.ranking.filter((seat) => hud.scores[seat] === hud.scores[hud.ranking[0]!]);
    return (
      <div className="cp-outcome" data-good="true" role="status">
        <p className="cp-outcome-title">
          {top.length === hud.scores.length
            ? `🎊 ${t("draw")}`
            : `🏆 ${t("win", { name: top.map(nameOf).join(", ") })}`}
        </p>
      </div>
    );
  }
  const kind = hud.hit?.kind ?? "miss";
  const foes = hud.roles.flatMap((role, seat) => (role === "foe" ? [seat] : []));
  return (
    <div className="cp-outcome" data-good={isGood(hud.hit?.kind ?? null)} role="status">
      <p className="cp-outcome-title">
        <span aria-hidden="true">{POT_ICONS[kind]}</span>
        {t(`outcome.${kind}`, { name: nameOf(hud.striker) })}
      </p>
      <p className="cp-foes">
        {foes.length === 0 ? (
          t("noFoes")
        ) : (
          <>
            {t("foesWere")}
            {foes.map((seat) => (
              <span key={seat}>
                <Avatar id={avatarOf(seat)} className="size-6" />
                {nameOf(seat)}
              </span>
            ))}
          </>
        )}
      </p>
    </div>
  );
}

function CallPad({ onCall }: { onCall: (word: CallWord) => void }) {
  const t = useTranslations("games.claypot");
  const [called, setCalled] = useState<{ word: CallWord; at: number } | null>(null);
  const calledAt = useRef(0);

  const shout = useCallback(
    (word: CallWord) => {
      const now = performance.now();
      if (now - calledAt.current < CALL_GAP * TICK_MS) return;
      calledAt.current = now;
      setCalled({ word, at: now });
      navigator.vibrate?.(12);
      onCall(word);
    },
    [onCall],
  );
  useEffect(() => listenCalls(shout), [shout]);

  return (
    <div className="cp-calls" role="group" aria-label={t("callPad")}>
      {PAD_ORDER.map((word) => (
        <button
          key={word}
          type="button"
          data-word={word}
          onPointerDown={() => shout(word)}
          onClick={(event) => {
            // Bấm bằng bàn phím hoặc trình đọc màn hình thì không có pointerdown.
            if (event.detail === 0) shout(word);
          }}
        >
          {CALL_ICONS[word]}
          <span>{t(`calls.${word}`)}</span>
          {called?.word === word && <i key={called.at} className="cp-cool" />}
        </button>
      ))}
    </div>
  );
}

function StrikerPad({ send }: { send: { current: (move: ClaypotMove) => void } }) {
  const t = useTranslations("games.claypot");
  const [steering] = useState(
    () =>
      new Steering(
        (steer) => send.current({ type: "steer", ...steer }),
        () => send.current({ type: "swing" }),
      ),
  );
  useEffect(() => steering.listen(), [steering]);

  const hold = (action: SteerAction, icon: ReactNode) => (
    <button
      type="button"
      data-action={action}
      aria-label={t(`steer.${action}`)}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        navigator.vibrate?.(8);
        steering.hold(action, true);
      }}
      onPointerUp={() => steering.hold(action, false)}
      onPointerCancel={() => steering.hold(action, false)}
      onLostPointerCapture={() => steering.hold(action, false)}
    >
      {icon}
    </button>
  );
  return (
    <div className="cp-steer" role="group" aria-label={t("steerPad")}>
      <div className="cp-turns">
        {hold("left", <RotateCcw aria-hidden="true" />)}
        {hold("right", <RotateCw aria-hidden="true" />)}
      </div>
      <button
        type="button"
        className="cp-swing"
        onPointerDown={() => {
          navigator.vibrate?.([20, 40, 60]);
          steering.swing();
        }}
        onClick={(event) => {
          if (event.detail === 0) steering.swing();
        }}
      >
        {t("swing")}
      </button>
      <div className="cp-walks">
        {hold("forward", <ArrowBigUp aria-hidden="true" />)}
        {hold("back", <ArrowBigDown aria-hidden="true" />)}
      </div>
    </div>
  );
}
