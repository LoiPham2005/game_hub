"use client";
import {
  ArrowBigUpDash,
  Bomb,
  BrickWall,
  Coins,
  Crosshair,
  HeartPulse,
  Maximize2,
  Minimize2,
  Skull,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cost, MAX_WAVE, weapons, type Move, type Frame } from "@/games/zombie/logic";
import { playSound } from "../../sound";
import { StickInput } from "../stick-input";
import { TouchStick } from "../touch-stick";
import { MuteButton } from "../mute-button";
import { useFullStage } from "../use-full-stage";
import { seatName, type BoardProps } from "../types";
import { scene } from "./scene";
import "./style.css";

type Action = NonNullable<Move["action"]>;
class Input extends StickInput<Action> {
  constructor() {
    super({ Space: "grenade", KeyE: "wall", KeyQ: "switch", KeyR: "upgrade" });
  }
  take(): Move {
    const { x, z, wasPressed } = this.read({ x: 0, z: -1 });
    const action = (["grenade", "wall", "upgrade", "switch"] as const).find(wasPressed);
    return action ? { x, z, action } : { x, z };
  }
}
function hud(f: Frame, you: number | null) {
  const p = f.players[you ?? 0]!,
    boss = f.foes.find((e) => e.kind === "boss");
  const seconds = (v: number) => Math.max(0, Math.ceil((v - f.time) / 10));
  return {
    hp: p.hp,
    kills: p.kills,
    gun: weapons[p.gun]!,
    level: p.level,
    cash: p.cash,
    cost: cost(p),
    grenade: seconds(p.grenade),
    wall: seconds(p.wall),
    wave: f.wave,
    waves: f.waves,
    prep: seconds(f.start),
    clock: seconds(f.start + MAX_WAVE),
    left: f.remaining + f.foes.length,
    alive: f.players.filter((p) => p.hp).length,
    rescue: p.rescue,
    boss: boss ? Math.ceil((boss.hp / boss.max) * 100) : 0,
    result: f.places?.[0] ?? 0,
  };
}
export function ZombieBoard({ view, snapshot, you, live, onMove }: BoardProps<Frame, Move>) {
  const t = useTranslations("games.zombie");
  const stage = useRef<HTMLDivElement>(null),
    send = useRef(onMove),
    names = useRef<string[]>([]);
  const [h, setHud] = useState(() => hud(view, you));
  const [input] = useState(() => new Input());
  const [broken, setBroken] = useState(false);
  const playing = snapshot.status === "playing",
    active = playing && you !== null;
  const [full, setFull] = useFullStage(playing && !broken, you !== null);
  useEffect(() => {
    send.current = onMove;
    names.current = view.players.map((_, i) => seatName(snapshot, i));
  }, [onMove, snapshot, view]);
  useEffect(() => {
    const get = () => live.latest() as Frame;
    let dispose: () => void;
    try {
      dispose = scene(stage.current!, get, you, () => names.current);
    } catch (error) {
      console.error("Zombie scene", error);
      const timer = setTimeout(() => setBroken(true));
      return () => clearTimeout(timer);
    }
    let last = hud(get(), you);
    const sync = setTimeout(() => setHud(hud(get(), you)));
    const stop = live.subscribe(() => {
      const f = get(),
        next = hud(f, you);
      if (next.hp < last.hp) playSound("bite");
      if (next.boss && !last.boss) playSound("growl");
      if (next.wave !== last.wave) playSound("bell");
      if (!next.prep && last.prep) playSound("alarm");
      if (next.level > last.level) playSound("coin");
      if (next.gun !== last.gun) playSound("reload");
      if (f.time !== 0 && !last.result) {
        const shot = f.events.some((e) => e.kind === "shot" && e.seat === (you ?? 0));
        if (shot)
          playSound(
            ({ rifle: "rifleShot", shotgun: "shotgunShot", rail: "sniperShot" } as const)[next.gun],
          );
        if (f.events.some((e) => e.kind === "blast" || e.kind === "smash")) playSound("explode");
        if (f.events.some((e) => e.kind === "revive" || (e.kind === "heal" && e.seat === you)))
          playSound("pickup");
        if (f.events.some((e) => e.kind === "build" && e.seat === you)) playSound("hammer");
      }
      if (JSON.stringify(last) !== JSON.stringify(next)) setHud(next);
      last = next;
    });
    const unbind = input.listen(() => active && !get().places);
    const timer = setInterval(() => {
      if (!active || you === null) return;
      const m = input.take(),
        f = get();
      if (!f.places && f.players[you]?.hp && input.isPresent) send.current(m);
    }, 95);
    return () => {
      clearInterval(timer);
      clearTimeout(sync);
      unbind();
      input.release();
      stop();
      dispose();
    };
  }, [input, live, active, you]);
  const tap = (a: Action) => {
    input.hold(a, true);
    input.hold(a, false);
  };
  const hint = h.result
    ? t(h.result === 1 ? "win" : "lose")
    : you === null
      ? t("watch")
      : !h.hp
        ? t("down", { progress: Math.round((h.rescue / 15) * 100) })
        : h.prep
          ? t(h.wave % 5 === 0 ? "bossSoon" : "ready", { n: h.prep })
          : h.alive < view.players.length
            ? t("rescue")
            : h.boss
              ? t("boss")
              : h.clock <= 10
                ? t("hurry")
                : null;
  return (
    <section
      className="zb"
      data-full={full}
      data-gun={h.gun}
      data-wave={h.wave}
      data-count={view.players.length}
      data-ready={h.prep === 0}
      data-hp={h.hp}
    >
      <header>
        <strong>{t("wave", { n: h.wave, total: h.waves })}</strong>
        <span>
          <Skull />
          {h.left}
        </span>
        <span>
          <Users />
          {h.alive}/{view.players.length}
        </span>
        <b>{h.prep ? "—" : h.clock + "s"}</b>
        <MuteButton />
        {playing && !broken && (
          <button aria-label={t(full ? "small" : "full")} onClick={() => setFull(!full)}>
            {full ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
      </header>
      <div className="zb-field">
        <div className="zb-scene" ref={stage} />
        {broken ? (
          <div className="zb-title">{t("failed")}</div>
        ) : hint ? (
          <div className="zb-title" data-center={!!(h.prep || h.result || (!h.hp && active))}>
            {hint}
          </div>
        ) : null}
        {h.boss > 0 && (
          <div className="zb-boss">
            <i style={{ width: h.boss + "%" }} />
          </div>
        )}
        {active && !h.result && <TouchStick input={input} label={t("move")} />}
      </div>
      {you !== null && (
        <footer>
          <div className="zb-stats">
            <span>
              <HeartPulse />
              {h.hp}
            </span>
            <meter value={h.hp} max={100} />
            <span>
              <Skull />
              {h.kills}
            </span>
            <span>
              <Coins />
              {h.cash}
            </span>
          </div>
          {active && !h.result && (
            <div className="zb-actions">
              <button disabled={!h.hp} onClick={() => tap("switch")}>
                <Crosshair />
                {t(h.gun)} · {h.level}
                <kbd>Q</kbd>
              </button>
              <button
                disabled={!h.hp || h.level >= 5 || h.cash < h.cost}
                onClick={() => tap("upgrade")}
              >
                <ArrowBigUpDash />
                {h.level === 5 ? t("max") : t("upgrade", { n: h.cost })}
                <kbd>R</kbd>
              </button>
              <button disabled={!h.hp || !!h.wall} onClick={() => tap("wall")}>
                <BrickWall />
                {h.wall ? h.wall + "s" : t("wall")}
                <kbd>E</kbd>
              </button>
              <button disabled={!h.hp || !!h.grenade || h.prep > 0} onClick={() => tap("grenade")}>
                <Bomb />
                {h.grenade ? h.grenade + "s" : t("grenade")}
                <kbd>␣</kbd>
              </button>
            </div>
          )}
        </footer>
      )}
    </section>
  );
}
