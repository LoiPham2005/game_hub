"use client";

import {
  Bomb,
  BrickWall,
  Crosshair,
  EyeOff,
  Flame,
  Maximize2,
  Minimize2,
  Plane,
  Shield,
  Skull,
  Star,
  Wind,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import { isFoe, teamOf, type Cause, type GiftKind } from "@/games/tanks/battle";
import type { TanksFrame, TanksMove } from "@/games/tanks/game";
import { LEVEL_MAX, type FoeKind, type TankKind } from "@/games/tanks/tank";
import { readTanks } from "@/games/tanks/wire";
import { cn } from "@/lib/cn";
import { MuteButton } from "../mute-button";
import { seatName, type BoardProps } from "../types";
import { useFullStage } from "../use-full-stage";
import { ClassPicker } from "./class-picker";
import { TanksInput } from "./controls";
import { TanksEngine } from "./engine";
import { clockText, hudOf, type Hud } from "./hud";
import { TankIcon } from "./icons";
import { TouchPad } from "./touch-pad";
import "./tanks.css";

/** Đấu đội thì cả đội một màu, mỗi người đậm nhạt khác nhau một chút. */
const TEAM_COLORS = [
  ["#ef3b32", "#ff6a3d", "#d62a5b", "#ff8f4a"],
  ["#2f7bff", "#25a9f0", "#5a5cf0", "#3fc4d8"],
] as const;
const SKILL_ICONS: Record<TankKind, LucideIcon> = { scout: Wind, ranger: Bomb, heavy: Flame };
const CAUSE_ICONS: Record<Cause, LucideIcon> = {
  shell: Crosshair,
  heavy: Flame,
  mine: Bomb,
  strike: Plane,
  barrel: Flame,
  ram: Wind,
};
const GIFT_ICONS: Record<GiftKind, LucideIcon> = {
  star: Star,
  repair: Wrench,
  shield: Shield,
  turbo: Zap,
  strike: Plane,
  wall: BrickWall,
};

export function TanksBoard({
  view: frame,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<TanksFrame, TanksMove>) {
  const t = useTranslations("games.tanks");
  const stageRef = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const plan = useRef<HTMLCanvasElement>(null);
  const send = useRef(onMove);
  const names = useRef<string[]>([]);
  const translate = useRef(t);
  const [input] = useState(() => new TanksInput());
  const [hud, setHud] = useState<Hud>(() => hudOf(readTanks(frame), you));
  const [isBroken, setIsBroken] = useState(false);
  const [hasTable, setHasTable] = useState(false);

  const { mode } = frame;
  const isTeam = mode === "team";
  const isPlaying = snapshot.status === "playing";
  const [wantsFull, setWantsFull] = useFullStage(isPlaying, you !== null);
  const isFull = wantsFull && !isBroken;
  const seatCount = frame.players.length;

  const nameOf = (seat: number) => (seat === you ? t("you") : seatName(snapshot, seat));
  const tint = (seat: number) =>
    ({
      "--seat": isTeam
        ? TEAM_COLORS[teamOf(seat)][Math.floor(seat / 2) % 4]!
        : `var(--seat-${seat})`,
    }) as CSSProperties;
  const label = (id: number, foe: FoeKind | null) =>
    isFoe(id) ? (
      <b className="tk-foe">{t(`foes.${foe ?? "grunt"}`)}</b>
    ) : (
      <b style={tint(id)}>{nameOf(id)}</b>
    );

  useEffect(() => {
    send.current = onMove;
    translate.current = t;
    names.current = Array.from({ length: seatCount }, (_, seat) => seatName(snapshot, seat));
  }, [onMove, snapshot, seatCount, t]);

  useEffect(() => {
    const stage = stageRef.current!;
    const root = getComputedStyle(document.documentElement);
    let shown = "";
    let engine: TanksEngine;
    try {
      engine = new TanksEngine({
        stage,
        overlay: overlay.current!,
        plan: plan.current!,
        live,
        input,
        you,
        names: () => names.current,
        colors: Array.from({ length: seatCount }, (_, seat) =>
          isTeam
            ? TEAM_COLORS[teamOf(seat)][Math.floor(seat / 2) % 4]!
            : root.getPropertyValue(`--seat-${seat}`).trim(),
        ),
        giftName: (kind) => translate.current(`gifts.${kind}`),
        onMove: (move) => send.current(move),
        // Khung hình tới 20 lần mỗi giây; chỉ vẽ lại phần chữ khi có gì đổi.
        onFrame: (view) => {
          const next = hudOf(view, you);
          const key = JSON.stringify(next);
          if (key === shown) return;
          shown = key;
          setHud(next);
        },
      });
    } catch (error) {
      // Trình duyệt tắt WebGL hoặc máy quá cũ.
      console.error("Tanks scene failed to start", error);
      const timer = setTimeout(() => setIsBroken(true));
      return () => clearTimeout(timer);
    }
    const stops = [
      input.listen(() => engine.isPlaying),
      input.listenMouse(stage, () => engine.isPlaying),
    ];
    // Giữ Tab để xem bảng điểm đầy đủ.
    const table = (event: KeyboardEvent) => {
      if (event.code !== "Tab" || !engine.isPlaying) return;
      event.preventDefault();
      setHasTable(event.type === "keydown");
    };
    window.addEventListener("keydown", table);
    window.addEventListener("keyup", table);
    return () => {
      stops.forEach((stop) => stop());
      window.removeEventListener("keydown", table);
      window.removeEventListener("keyup", table);
      input.release();
      engine.stop();
    };
  }, [live, input, you, seatCount, isTeam]);

  const pick = useCallback((kind: TankKind) => send.current({ type: "pick", kind }), []);

  const isOver = hud.stage === "over";
  const isFighting = isPlaying && you !== null && hud.stage === "play";
  const { moment, banner, siege, death } = hud;
  const mine = hud.kind;
  const SkillIcon = SKILL_ICONS[mine ?? "ranger"];
  const ToastIcon = hud.toast && GIFT_ICONS[hud.toast.kind];
  const DeathIcon = death && CAUSE_ICONS[death.cause];

  return (
    <section className={cn("tk-game", isFull && "tk-full")}>
      <div
        ref={stageRef}
        className="tk-stage"
        role="group"
        aria-label={t("board")}
        data-stage={hud.stage}
        data-mode={mode}
        data-alive={isFighting && !death}
      >
        {/* Khung 3D do TanksEngine tự đặt vào đây. */}
        <canvas ref={overlay} className="tk-overlay" aria-hidden="true" />
        {isBroken && <p className="tk-broken">{t("noWebgl")}</p>}
        <i className="tk-hurt" aria-hidden="true" />

        <div className="tk-head">
          {isTeam && <Side side={0} hud={hud} />}
          {siege ? (
            <div className="tk-wave">
              <p>{t("wave", { wave: Math.max(1, siege.wave), waves: siege.waves })}</p>
              <small>
                {siege.rest !== null
                  ? t("rest", { seconds: siege.rest })
                  : t("left", { count: siege.left })}
              </small>
              <BaseBar health={hud.bases[0]!.health} label={t("base")} side="home" />
            </div>
          ) : (
            <p role="timer" data-low={hud.seconds! <= 10 && hud.stage === "play"}>
              {clockText(hud.seconds!)}
              {hud.isDouble && <span>{t("double")}</span>}
            </p>
          )}
          {isTeam && <Side side={1} hud={hud} />}
        </div>

        <div className="tk-left">
          <canvas ref={plan} className="tk-plan" aria-hidden="true" />
          <ol className="tk-rows">
            {shortRows(hud, you).map(({ seat, score, rank }) => (
              <li key={seat} style={tint(seat)} data-self={seat === you}>
                <span>{rank}</span>
                <em>{nameOf(seat)}</em>
                <b>{score}</b>
              </li>
            ))}
          </ol>
        </div>

        <div className="tk-tools">
          <MuteButton />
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

        <ul className="tk-feed" aria-live="polite">
          {hud.feed.map((kill) => {
            const Icon = CAUSE_ICONS[kill.cause];
            return (
              <li key={kill.id} data-mine={kill.by === you || kill.target === you}>
                {label(kill.by, null)}
                <Icon aria-hidden="true" />
                {label(kill.target, kill.foe)}
              </li>
            );
          })}
        </ul>

        {hud.pickSeconds !== null && you !== null && (
          <ClassPicker picked={hud.picks[you] ?? null} seconds={hud.pickSeconds} onPick={pick} />
        )}
        {hud.countdown !== null && (
          <div className="tk-intro" role="status">
            <p>{t(`modes.${mode}`)}</p>
            <strong key={hud.countdown}>{hud.countdown}</strong>
            <span>
              {you === null
                ? t("watching")
                : isTeam
                  ? t(`goals.team.${teamOf(you)}`)
                  : t(mode === "defend" ? "goals.defend" : "goals.solo")}
            </span>
          </div>
        )}
        {banner && (
          <p
            key={banner.id}
            className="tk-banner"
            role="status"
            data-kind={banner.kind === "wave" && banner.hasBoss ? "boss" : banner.kind}
          >
            {banner.kind === "double"
              ? t("doubleNow")
              : banner.kind === "cleared"
                ? t("cleared")
                : t(banner.hasBoss ? "bossNow" : "waveNow", { wave: banner.wave })}
          </p>
        )}
        {moment && hud.stage === "play" && !banner && (
          <div key={moment.id} className="tk-moment" role="status">
            {moment.chain >= 2 && <strong>{t(`chains.${chainKey(moment.chain)}`)}</strong>}
            {moment.chain < 2 && moment.streak >= 3 && (
              <strong>{t("streak", { count: moment.streak })}</strong>
            )}
            <p>
              {t("downed")} {label(moment.target, moment.foe)}
              <i>+{moment.points}</i>
            </p>
            {moment.feat && <small>{t(`feats.${moment.feat}`)}</small>}
          </div>
        )}
        {hud.toast && ToastIcon && !death && (
          <p key={hud.toast.id} className="tk-toast" data-kind={hud.toast.kind} role="status">
            <ToastIcon aria-hidden="true" />
            {t(`gifts.${hud.toast.kind}`)}
          </p>
        )}
        {death && DeathIcon && (
          <div className="tk-death" role="status">
            <DeathIcon aria-hidden="true" />
            <p>
              {t.rich("downedBy", {
                name: death.foe ? t("foes.grunt") : nameOf(death.by),
                b: (chunks) =>
                  death.foe ? (
                    <b className="tk-foe">{chunks}</b>
                  ) : (
                    <b style={tint(death.by)}>{chunks}</b>
                  ),
              })}
            </p>
            <span>{t("backIn", { seconds: death.left })}</span>
          </div>
        )}

        {mine && !isOver && hud.stage !== "pick" && (
          <div className="tk-me">
            <div className="tk-perks">
              {hud.isHiding && (
                <span data-kind="hiding">
                  <EyeOff aria-hidden="true" />
                  {t("hiding")}
                </span>
              )}
              {hud.shieldLeft > 0 && (
                <span data-kind="shield">{t("shield", { seconds: hud.shieldLeft })}</span>
              )}
              {hud.turboLeft > 0 && (
                <span data-kind="turbo">{t("turbo", { seconds: hud.turboLeft })}</span>
              )}
            </div>
            <div className="tk-health">
              <TankIcon kind={mine} />
              <p>
                <i />
                <b data-part="health" />
              </p>
              <span className="tk-level">
                {Array.from({ length: LEVEL_MAX }, (_, index) => (
                  <Star key={index} data-star={index + 1} aria-hidden="true" />
                ))}
              </span>
            </div>
            <div className="tk-skill">
              <i />
              <SkillIcon aria-hidden="true" />
              <small>{t(`tanks.${mine}.skill`)}</small>
            </div>
          </div>
        )}
        {isPlaying && you !== null && !isOver && (
          <TouchPad input={input} skill={<SkillIcon aria-hidden="true" />} />
        )}
        {((hasTable && hud.stage === "play") || isOver) && (
          <Table hud={hud} you={you} isOver={isOver} nameOf={nameOf} tint={tint}>
            {(seat) => <Avatar id={snapshot.seats[seat]?.avatar ?? "rat"} className="size-7" />}
          </Table>
        )}
      </div>
      {isPlaying && you !== null && <p className="tk-keys">{t("keys")}</p>}
    </section>
  );
}

const chainKey = (chain: number) => Math.min(chain, 5) as 2 | 3 | 4 | 5;

/** Ba người đầu bảng, và mình nếu đang đứng ngoài tốp ba. */
function shortRows({ rows }: Hud, you: number | null) {
  const ranked = rows.map((row, index) => ({ ...row, rank: index + 1 }));
  const mine = ranked.find(({ seat }) => seat === you);
  return mine && mine.rank > 3 ? [...ranked.slice(0, 2), mine] : ranked.slice(0, 3);
}

function BaseBar({ health, label, side }: { health: number; label: string; side: string }) {
  return (
    <span
      className="tk-base"
      data-side={side}
      role="meter"
      aria-label={label}
      aria-valuenow={health}
      aria-valuemin={0}
      aria-valuemax={100}
      data-low={health < 30}
    >
      <i style={{ width: `${health}%` }} />
      <small>
        <span>{label}</span>
        {health}%
      </small>
    </span>
  );
}

function Side({ side, hud }: { side: 0 | 1; hud: Hud }) {
  const t = useTranslations("games.tanks");
  const base = hud.bases.find((each) => each.side === side)!;
  return (
    <div className="tk-side" data-team={side}>
      <b>{hud.teams[side]}</b>
      <BaseBar health={base.health} label={t(`bases.${side}`)} side={String(side)} />
    </div>
  );
}

function Table({
  hud,
  you,
  isOver,
  nameOf,
  tint,
  children,
}: {
  hud: Hud;
  you: number | null;
  isOver: boolean;
  nameOf: (seat: number) => string;
  tint: (seat: number) => CSSProperties;
  children: (seat: number) => React.ReactNode;
}) {
  const t = useTranslations("games.tanks");
  const { mode, winner, siege, teams } = hud;
  const title =
    mode === "defend"
      ? t(winner === 0 ? "defended" : "overrun")
      : mode === "solo"
        ? t(winner === you ? "youWin" : "wins", { name: nameOf(winner ?? 0) })
        : winner === null
          ? t("draw")
          : t(`teamWins.${winner as 0 | 1}`);
  return (
    <div className="tk-table" data-over={isOver} role="status">
      {isOver && <p>{title}</p>}
      {isOver && siege && winner !== 0 && (
        <h3>{t("reached", { wave: siege.wave, waves: siege.waves })}</h3>
      )}
      {mode === "team" && (
        <h3>
          <b data-team="0">{teams[0]}</b> – <b data-team="1">{teams[1]}</b>
        </h3>
      )}
      <table>
        <thead>
          <tr>
            <th />
            <th />
            <th scope="col">{t("score")}</th>
            <th scope="col">{t("kills")}</th>
            <th scope="col">
              <Skull aria-label={t("deaths")} />
            </th>
            <th scope="col">{t("best")}</th>
          </tr>
        </thead>
        <tbody>
          {hud.rows.map(({ seat, score, kills, deaths, best }, index) => (
            <tr key={seat} style={tint(seat)} data-self={seat === you}>
              <td>{index + 1}</td>
              <th scope="row">
                {children(seat)}
                <span>{nameOf(seat)}</span>
              </th>
              <td>{score}</td>
              <td>{kills}</td>
              <td>{deaths}</td>
              <td>{best}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
