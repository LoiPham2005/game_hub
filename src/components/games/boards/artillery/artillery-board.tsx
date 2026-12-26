"use client";

import { ChevronLeft, ChevronRight, Footprints, Maximize2, Minimize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { Avatar } from "@/components/avatar";
import {
  CALM_ROUNDS,
  canUse,
  type ArtilleryMove,
  type ArtilleryView,
} from "@/games/artillery/logic";
import type { Layer } from "@/games/artillery/maps";
import { FULL_RAGE, WEAPON_IDS, type WeaponId } from "@/games/artillery/weapons";
import { cn } from "@/lib/cn";
import { TurnClock } from "../../seat-list";
import { playSound } from "../../sound";
import { drawFace } from "../avatar-face";
import { seatColor, seatName, type BoardProps } from "../types";
import { listenControls } from "./controls";
import { ArtilleryEngine, type Dials, type Headline, type Hud } from "./engine";
import { WeaponIcon } from "./weapon-icons";
import "./artillery.css";

const isCoarse = () => matchMedia("(pointer: coarse)").matches;
function watchPointer(onChange: () => void): () => void {
  const query = matchMedia("(pointer: coarse)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function ArtilleryBoard({
  view,
  snapshot,
  you,
  active,
  onMove,
}: BoardProps<ArtilleryView, ArtilleryMove>) {
  const t = useTranslations("games.artillery");
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const faces = useRef<HTMLDivElement>(null);
  const engine = useRef<ArtilleryEngine | null>(null);
  const dials = useRef<Dials>({
    angle: null,
    power: null,
    powerBar: null,
    steps: null,
    anchors: [],
  });
  const send = useRef(onMove);
  const [hud, setHud] = useState<Hud | null>(null);
  const [picked, setPicked] = useState<WeaponId>("shell");
  const [hasShot, setHasShot] = useState(false);
  /** `null`: chưa chọn, điện thoại tự mở to khi vào trận. */
  const [wantsFull, setWantsFull] = useState<boolean | null>(null);
  const isPhone = useSyncExternalStore(watchPointer, isCoarse, () => false);

  const isPlaying = snapshot.status === "playing";
  const isFull = isPlaying && (wantsFull ?? (isPhone && you !== null));
  const seats = view.players.map((_, seat) => seat);
  const nameOf = (seat: number) => (seat === you ? t("you") : seatName(snapshot, seat));
  const avatarOf = (seat: number) => snapshot.seats[seat]?.avatar ?? "rat";
  const names = seats.map(nameOf).join("\n");
  const avatars = seats.map(avatarOf).join(" ");
  const { map } = view;
  // Mỗi gói tin là một mảng mới; chỉ dựng lại cảnh khi đất thật sự khác, tức là ván mới.
  const landKey = JSON.stringify(view.layers);
  const layers = useMemo(() => JSON.parse(landKey) as Layer[], [landKey]);

  const me = you === null ? null : view.players[you]!;
  const weapon = me && canUse(me, picked) ? picked : "shell";
  const canAct = hud?.canAct ?? false;
  const isSettled = hud?.isSettled ?? true;

  useEffect(() => {
    send.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    const created = new ArtilleryEngine({
      canvas: canvas.current!,
      map,
      layers,
      you,
      colors: [0, 1, 2, 3].map((seat) => root.getPropertyValue(`--seat-${seat}`).trim()),
      dials: dials.current,
      onMove: (move) => {
        send.current(move);
        setPicked("shell");
        setHasShot(true);
      },
      onHud: setHud,
    });
    engine.current = created;
    const unlisten = listenControls(stage.current!, created, setPicked);
    return () => {
      unlisten();
      created.stop();
      engine.current = null;
    };
  }, [map, layers, you]);

  useEffect(() => {
    faces.current!.querySelectorAll("svg").forEach((svg, seat) => {
      void drawFace(svg).then((face) => engine.current?.setFace(seat, face));
    });
  }, [avatars, map, layers, you]);

  useEffect(() => {
    engine.current!.setNames(names.split("\n"), {
      triple: t("weapons.triple"),
      bouncer: t("weapons.bouncer"),
      drill: t("weapons.drill"),
      kite: t("weapons.kite"),
    });
  }, [names, t, map, layers, you]);

  useEffect(() => {
    engine.current!.setView(view);
  }, [view, layers, map, you]);

  const { game } = snapshot;
  useEffect(() => {
    engine.current!.setTurn(active, game?.turnMsLeft ?? null);
  }, [active, game, layers, map, you]);

  useEffect(() => {
    engine.current!.setWeapon(weapon);
  }, [weapon, layers, map, you]);

  const wasActing = useRef(false);
  useEffect(() => {
    if (canAct && !wasActing.current) playSound("turn");
    wasActing.current = canAct;
  }, [canAct]);

  useEffect(() => {
    if (!isFull) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = overflow);
  }, [isFull]);

  const holdWalk = (step: number) => {
    if (engine.current) engine.current.held.walk = step;
  };
  const headline = hud?.headline ?? null;
  const winner = view.finished ? view.players.findIndex(({ hp }) => hp > 0) : -1;
  const isOver = view.finished && isSettled && isPlaying;
  const tideIn = CALM_ROUNDS + 1 - view.round;

  function headlineText(item: Headline): string {
    switch (item.kind) {
      case "out":
      case "drown":
        return t(`headlines.${item.kind}`, { name: nameOf(item.seat) });
      case "turn":
        return item.seat === you ? t("yourTurn") : t("turnOf", { name: nameOf(item.seat) });
      default:
        return t(`headlines.${item.kind}`);
    }
  }

  return (
    <section className={cn("ar-game", isFull && "ar-full")}>
      <div ref={faces} hidden>
        {seats.map((seat) => (
          <Avatar key={seat} id={avatarOf(seat)} />
        ))}
      </div>
      <div ref={stage} className="ar-stage" data-act={canAct} role="group" aria-label={t("board")}>
        <canvas ref={canvas} />
        {seats.map((seat) => (
          <span
            key={seat}
            ref={(element) => {
              dials.current.anchors[seat] = element;
            }}
            className="ar-anchor"
            data-seat-anchor={seat}
          />
        ))}

        <ul className="ar-players">
          {seats.map((seat) => {
            const { rage } = view.players[seat]!;
            const hp = hud?.hp[seat] ?? view.players[seat]!.hp;
            return (
              <li
                key={seat}
                data-turn={isSettled && !view.finished && view.turn === seat}
                data-out={hp <= 0}
                data-you={seat === you}
                style={{ "--seat": seatColor(seat) } as CSSProperties}
              >
                <Avatar id={avatarOf(seat)} className="size-8" />
                <div>
                  <p>
                    <span>{nameOf(seat)}</span>
                    <b>{hp}</b>
                  </p>
                  <div className="ar-hp" data-low={hp <= 30}>
                    <span style={{ width: `${hp}%` }} />
                  </div>
                  <div className="ar-rage" data-full={rage >= FULL_RAGE}>
                    <span style={{ width: `${rage}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="ar-top">
          <Wind value={view.wind} />
          <div className="ar-clock">{isSettled && !view.finished && <TurnClock game={game} />}</div>
          {!view.finished && (
            <p className="ar-round" data-tide={tideIn <= 1}>
              {tideIn > 0 ? t("tideIn", { count: tideIn }) : t("tideNow")}
            </p>
          )}
        </div>

        <button
          type="button"
          className="ar-size"
          hidden={!isPlaying}
          aria-label={t(isFull ? "shrink" : "expand")}
          title={t(isFull ? "shrink" : "expand")}
          onClick={() => setWantsFull(!isFull)}
        >
          {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
        </button>

        {isOver ? (
          <p className="ar-headline ar-win">
            {winner >= 0 ? t("win", { name: nameOf(winner) }) : t("draw")}
          </p>
        ) : (
          headline &&
          isPlaying && (
            <p
              key={headline.key}
              className="ar-headline"
              data-kind={headline.kind}
              aria-live="polite"
            >
              {headlineText(headline)}
            </p>
          )
        )}
        {canAct && !hasShot && !hud?.isPulling && <p className="ar-hint">{t("hint")}</p>}

        {me && me.hp > 0 && !view.finished && (
          <div className="ar-deck" data-act={canAct}>
            <div className="ar-walk">
              <WalkButton step={-1} label={t("walkLeft")} onHold={holdWalk} />
              <p
                ref={(element) => {
                  dials.current.steps = element;
                }}
                className="ar-steps"
                title={t("steps")}
              >
                <Footprints aria-hidden="true" />
              </p>
              <WalkButton step={1} label={t("walkRight")} onHold={holdWalk} />
            </div>

            <ul className="ar-weapons">
              {WEAPON_IDS.map((id, index) => {
                const isUsable = canUse(me, id);
                const count = id === "shell" ? "∞" : id === "storm" ? null : me.ammo[id];
                return (
                  <li key={id}>
                    <button
                      type="button"
                      disabled={!isUsable}
                      aria-pressed={weapon === id}
                      data-id={id}
                      title={`${t(`weapons.${id}`)}: ${t(`about.${id}`)}`}
                      aria-keyshortcuts={String(index + 1)}
                      style={{ "--fill": me.rage / FULL_RAGE } as CSSProperties}
                      onClick={() => setPicked(id)}
                    >
                      <WeaponIcon id={id} />
                      <span className="ar-weapon-name">{t(`weapons.${id}`)}</span>
                      {count !== null && <b>{count}</b>}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="ar-dial">
              <p>
                <small>{t("angle")}</small>
                <b
                  ref={(element) => {
                    dials.current.angle = element;
                  }}
                >
                  {Math.round(me.angle > 90 ? 180 - me.angle : me.angle)}°
                </b>
              </p>
              <p>
                <small>{t("power")}</small>
                <b
                  ref={(element) => {
                    dials.current.power = element;
                  }}
                >
                  {Math.round(me.power)}
                </b>
              </p>
              <div
                ref={(element) => {
                  dials.current.powerBar = element;
                }}
                className="ar-power"
              />
            </div>
          </div>
        )}
        {canAct && weapon !== "shell" && (
          <p key={weapon} className="ar-about">
            <b>{t(`weapons.${weapon}`)}</b> {t(`about.${weapon}`)}
          </p>
        )}
      </div>
      {me && !isFull && <p className="ar-keys">{t("keys")}</p>}
    </section>
  );
}

/** Mũi tên chỉ hướng gió, càng mạnh càng nhiều vạch. */
function Wind({ value }: { value: number }) {
  const t = useTranslations("games.artillery");
  const strength = Math.abs(value);
  const label =
    value === 0 ? t("noWind") : t(value > 0 ? "windRight" : "windLeft", { value: strength });
  return (
    <p className="ar-wind" title={label} data-side={Math.sign(value)}>
      <span className="sr-only">{label}</span>
      <small aria-hidden="true">{t("wind")}</small>
      <span aria-hidden="true" className="ar-arrows">
        {[0, 1, 2, 3].map((index) => (
          <ChevronRight key={index} data-on={strength > index * 2.4} />
        ))}
      </span>
      <b aria-hidden="true">{strength}</b>
    </p>
  );
}

function WalkButton({
  step,
  label,
  onHold,
}: {
  step: 1 | -1;
  label: string;
  onHold: (step: number) => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onHold(step);
      }}
      onPointerUp={() => onHold(0)}
      onPointerCancel={() => onHold(0)}
      onLostPointerCapture={() => onHold(0)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {step < 0 ? <ChevronLeft aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
    </button>
  );
}
