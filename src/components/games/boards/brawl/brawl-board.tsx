"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ENERGY_MAX, SPECIAL_COST } from "@/games/brawl/fighter";
import type { BrawlMove, BrawlView } from "@/games/brawl/game";
import { cn } from "@/lib/cn";
import { seatColor, seatName, type BoardProps } from "../types";
import { useMedia } from "../use-media";
import { BrawlInput } from "./controls";
import { BrawlEngine, type Combo } from "./engine";
import { FighterCanvas } from "./fighter-canvas";
import { FighterPicker } from "./fighter-picker";
import { hudOf, type Headline, type Hud, type Side } from "./hud";
import { TouchPad } from "./touch-pad";
import "./brawl.css";

const COMBO_MS = 1_300;

export function BrawlBoard({
  view,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<BrawlView, BrawlMove>) {
  const t = useTranslations("games.brawl");
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const anchors = useRef<(HTMLElement | null)[]>([]);
  const send = useRef(onMove);
  const [input] = useState(() => new BrawlInput());
  const [hud, setHud] = useState<Hud>(() => hudOf(view));
  const [combo, setCombo] = useState<Combo | null>(null);
  /** `null`: chưa chọn, điện thoại tự mở to khi vào ván. */
  const [wantsFull, setWantsFull] = useState<boolean | null>(null);
  const isPhone = useMedia("(pointer: coarse)");

  const isPlaying = snapshot.status === "playing";
  const isFull = isPlaying && (wantsFull ?? (isPhone && you !== null));
  const nameOf = (seat: number) => seatName(snapshot, seat);
  const tags = [0, 1].map((seat) => (seat === you ? t("you") : nameOf(seat))).join("\n");

  useEffect(() => {
    send.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    let shown = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const engine = new BrawlEngine({
      stage: stage.current!,
      canvas: canvas.current!,
      live,
      input,
      you,
      tags: tags.split("\n"),
      colors: [0, 1].map((seat) => root.getPropertyValue(`--seat-${seat}`).trim()),
      labels: { broken: t("broken") },
      anchors: anchors.current,
      onMove: (move) => send.current(move),
      // Khung hình tới 20 lần mỗi giây; chỉ vẽ lại phần chữ khi có gì đổi.
      onFrame: (frame) => {
        const next = hudOf(frame);
        const key = JSON.stringify(next);
        if (key === shown) return;
        shown = key;
        setHud(next);
      },
      onCombo: (next) => {
        setCombo(next);
        clearTimeout(timer);
        timer = setTimeout(() => setCombo(null), COMBO_MS);
      },
    });
    return () => {
      clearTimeout(timer);
      engine.stop();
    };
  }, [live, input, you, tags, t]);

  useEffect(() => {
    if (!isFull) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = overflow);
  }, [isFull]);

  const headlineText = (headline: Headline): string => {
    switch (headline.kind) {
      case "round":
        return t("round", { round: headline.round });
      case "winner":
        return t(headline.isFinal ? "champion" : "wins", { name: nameOf(headline.seat) });
      default:
        return t(headline.kind);
    }
  };
  const { headline } = hud;
  const isPicking = hud.phase === "pick" && isPlaying;
  const canFight = you !== null && isPlaying && !isPicking && hud.phase !== "over";

  return (
    <section className={cn("bw-game", isFull && "bw-full")}>
      <div ref={stage} className="bw-stage" data-playing={canFight}>
        <canvas ref={canvas} className="bw-canvas" role="img" aria-label={t("board")} />
        {[0, 1].map((seat) => (
          <span
            key={seat}
            ref={(element) => {
              anchors.current[seat] = element;
            }}
            className="bw-anchor"
            data-seat-anchor={seat}
          />
        ))}

        {!isPicking && (
          <div className="bw-top">
            {hud.sides.map((side, seat) => (
              <Status
                key={seat}
                seat={seat}
                side={side}
                name={nameOf(seat)}
                winsNeeded={view.winsNeeded}
              />
            ))}
            <p
              className="bw-clock"
              data-late={hud.phase === "fight" && hud.seconds <= 10}
              role="timer"
            >
              {hud.seconds}
            </p>
          </div>
        )}
        <button
          type="button"
          className="bw-size"
          hidden={!isPlaying || isPicking}
          aria-label={t(isFull ? "shrinkView" : "expandView")}
          title={t(isFull ? "shrinkView" : "expandView")}
          onClick={() => setWantsFull(!isFull)}
        >
          {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
        </button>

        {combo && hud.phase !== "pick" && (
          <p key={combo.id} className="bw-combo" data-side={combo.seat}>
            <b>{combo.count}</b> {t("combo")}
          </p>
        )}
        {headline && !isPicking && (
          <p
            key={`${headline.kind}-${hud.phase}`}
            className="bw-headline"
            data-kind={headline.kind}
            aria-live="polite"
          >
            {headlineText(headline)}
            {headline.kind === "winner" && headline.isPerfect && <span>{t("perfect")}</span>}
          </p>
        )}
        {canFight && <TouchPad input={input} energy={hud.sides[you]!.energy} />}
        {isPicking && (
          <FighterPicker
            seconds={hud.seconds}
            mine={you === null ? undefined : hud.sides[you]!.pick}
            onPick={(fighter) => onMove({ type: "pick", fighter })}
          />
        )}
      </div>
      {you !== null && isPlaying && <p className="bw-keys">{t("keys")}</p>}
    </section>
  );
}

type StatusProps = { seat: number; side: Side; name: string; winsNeeded: number };

/** Một bên bảng điểm: máu, thế thủ, nộ, số hiệp thắng. */
function Status({ seat, side, name, winsNeeded }: StatusProps) {
  const t = useTranslations("games.brawl");
  const { hp, guard, energy, wins, pick } = side;
  return (
    <div
      className="bw-side"
      data-side={seat}
      style={{ "--seat": seatColor(seat), "--hp": hp / 100 } as CSSProperties}
    >
      <span className="bw-face">{pick && <FighterCanvas id={pick} part="head" />}</span>
      <div className="bw-bars">
        <div
          className="bw-hp"
          role="meter"
          aria-label={t("health", { name })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={hp}
          data-low={hp <= 25}
        >
          <i />
          <i />
        </div>
        <div className="bw-guard" style={{ "--fill": guard / 100 } as CSSProperties}>
          <i />
        </div>
        <p className="bw-name">
          <span>{name}</span>
          {Array.from({ length: winsNeeded }, (_, index) => (
            <b key={index} data-won={index < wins} />
          ))}
        </p>
        <div
          className="bw-energy"
          data-ready={energy >= SPECIAL_COST}
          data-super={energy >= ENERGY_MAX}
          style={{ "--fill": energy / ENERGY_MAX } as CSSProperties}
        >
          <i />
        </div>
      </div>
    </div>
  );
}
