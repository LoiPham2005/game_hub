"use client";

import { Bomb, Maximize2, Minimize2, MousePointerClick, Settings2, Skull } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import { GUN_IDS } from "@/games/shootout/guns";
import type { ShootoutFrame, ShootoutMove } from "@/games/shootout/game";
import { teamOf } from "@/games/shootout/match";
import { readShootout } from "@/games/shootout/wire";
import { cn } from "@/lib/cn";
import { MuteButton } from "../mute-button";
import { seatName, type BoardProps } from "../types";
import { useFullStage } from "../use-full-stage";
import { SPEEDS, ShootoutInput } from "./controls";
import { ShootoutEngine } from "./engine";
import { clockText, hudOf, type Hud } from "./hud";
import { WeaponIcon } from "./icons";
import { TouchPad } from "./touch-pad";
import "./shootout.css";

/** Đấu đội thì cả đội một màu, mỗi người đậm nhạt khác nhau một chút. */
const TEAM_COLORS = [
  ["#ef3b32", "#ff6a3d", "#d62a5b", "#ff8f4a"],
  ["#2f7bff", "#25a9f0", "#5a5cf0", "#3fc4d8"],
] as const;

export function ShootoutBoard({
  view: frame,
  snapshot,
  you,
  live,
  onMove,
}: BoardProps<ShootoutFrame, ShootoutMove>) {
  const t = useTranslations("games.shootout");
  const stageRef = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const radar = useRef<HTMLCanvasElement>(null);
  const send = useRef(onMove);
  const names = useRef<string[]>([]);
  const [input] = useState(() => new ShootoutInput());
  const [hud, setHud] = useState<Hud>(() => hudOf(readShootout(frame), you));
  const [isBroken, setIsBroken] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [hasTable, setHasTable] = useState(false);

  const { mode } = frame;
  const isTeam = mode === "team";
  const isPlaying = snapshot.status === "playing";
  const [wantsFull, setWantsFull] = useFullStage(isPlaying, you !== null);
  const isFull = wantsFull && !isBroken;
  const seatCount = frame.soldiers.length;

  const nameOf = (seat: number) => (seat === you ? t("you") : seatName(snapshot, seat));
  const colorOf = (seat: number) =>
    isTeam ? TEAM_COLORS[teamOf(seat)][Math.floor(seat / 2) % 4]! : `var(--seat-${seat})`;
  const tint = (seat: number) => ({ "--seat": colorOf(seat) }) as CSSProperties;

  useEffect(() => {
    send.current = onMove;
    names.current = Array.from({ length: seatCount }, (_, seat) => seatName(snapshot, seat));
  }, [onMove, snapshot, seatCount]);

  useEffect(() => {
    const stage = stageRef.current!;
    const root = getComputedStyle(document.documentElement);
    let shown = "";
    let engine: ShootoutEngine;
    try {
      engine = new ShootoutEngine({
        stage,
        overlay: overlay.current!,
        radar: radar.current!,
        live,
        input,
        you,
        names: () => names.current,
        colors: Array.from({ length: seatCount }, (_, seat) =>
          isTeam
            ? TEAM_COLORS[teamOf(seat)][Math.floor(seat / 2) % 4]!
            : root.getPropertyValue(`--seat-${seat}`).trim(),
        ),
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
      console.error("Shootout scene failed to start", error);
      const timer = setTimeout(() => setIsBroken(true));
      return () => clearTimeout(timer);
    }
    const stops = [
      input.listen(() => engine.isPlaying),
      input.listenMouse(stage, () => engine.isPlaying, setIsLocked),
    ];
    // Giữ Tab để xem bảng điểm đầy đủ.
    const table = (event: KeyboardEvent) => {
      if (event.code === "Tab" && engine.isPlaying) setHasTable(event.type === "keydown");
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

  const isOver = hud.stage === "over";
  useEffect(() => {
    if (isOver && document.pointerLockElement) document.exitPointerLock();
  }, [isOver]);

  const isFighting = isPlaying && you !== null && hud.stage === "play";
  const topRows = shortRows(hud, you);
  const { moment } = hud;

  return (
    <section className={cn("so-game", isFull && "so-full")}>
      <div
        ref={stageRef}
        className="so-stage"
        role="group"
        aria-label={t("board")}
        data-stage={hud.stage}
        data-alive={isFighting && !hud.death}
      >
        {/* Khung 3D do ShootoutEngine tự đặt vào đây. */}
        <canvas ref={overlay} className="so-overlay" aria-hidden="true" />
        {isBroken && <p className="so-broken">{t("noWebgl")}</p>}
        <i className="so-hurt" aria-hidden="true" />

        <div className="so-head" data-double={hud.isDouble}>
          {isTeam && <b data-team="0">{hud.teams[0]}</b>}
          <p role="timer" data-low={hud.seconds <= 10 && hud.stage === "play"}>
            {clockText(hud.seconds)}
          </p>
          {isTeam && <b data-team="1">{hud.teams[1]}</b>}
          {hud.isDouble && <span>{t("double")}</span>}
        </div>

        <div className="so-left">
          <canvas ref={radar} className="so-radar" aria-hidden="true" />
          <ol className="so-rows">
            {topRows.map(({ seat, score, rank }) => (
              <li key={seat} style={tint(seat)} data-self={seat === you}>
                <span>{rank}</span>
                <em>
                  {hud.wanted === seat && "★ "}
                  {nameOf(seat)}
                </em>
                <b>{score}</b>
              </li>
            ))}
          </ol>
        </div>

        <div className="so-tools">
          <MuteButton />
          <details className="so-settings">
            <summary aria-label={t("speed")} title={t("speed")}>
              <Settings2 aria-hidden="true" />
            </summary>
            <label>
              {t("speed")}
              <input
                type="range"
                {...SPEEDS}
                defaultValue={input.speed}
                onChange={(event) => input.setSpeed(Number(event.target.value))}
              />
            </label>
          </details>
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

        <ul className="so-feed" aria-live="polite">
          {hud.feed.map((kill) => (
            <li key={kill.id} data-mine={kill.by === you || kill.seat === you}>
              {kill.by !== kill.seat && <b style={tint(kill.by)}>{nameOf(kill.by)}</b>}
              <WeaponIcon weapon={kill.weapon} />
              {kill.isHead && <Skull aria-label={t("headshot")} />}
              <b style={tint(kill.seat)}>{nameOf(kill.seat)}</b>
            </li>
          ))}
        </ul>

        {hud.countdown !== null && (
          <div className="so-intro" role="status">
            <p>{t(`modes.${mode}`)}</p>
            <strong key={hud.countdown}>{hud.countdown}</strong>
            <span>
              {you === null ? t("watching") : isTeam ? t(`teamGoal.${teamOf(you)}`) : t("soloGoal")}
            </span>
          </div>
        )}
        {hud.isDoubleNew && (
          <p className="so-alert" role="status">
            {t("doubleNow")}
          </p>
        )}
        {moment && hud.stage === "play" && (
          <div key={moment.id} className="so-moment" role="status">
            {moment.chain >= 2 && <strong>{t(`chains.${chainKey(moment.chain)}`)}</strong>}
            {moment.chain < 2 && moment.streak >= 3 && (
              <strong>{t("streak", { count: moment.streak })}</strong>
            )}
            <p>
              {t("downed")} <b style={tint(moment.seat)}>{nameOf(moment.seat)}</b>
              <i>+{moment.points}</i>
            </p>
            <small>
              {moment.isHead && <span>{t("headshot")}</span>}
              {moment.feat && <span>{t(`feats.${moment.feat}`)}</span>}
            </small>
          </div>
        )}
        {hud.toast && !hud.death && (
          <p key={hud.toast.id} className="so-toast" data-kind={hud.toast.kind} role="status">
            {t(`pickups.${hud.toast.kind}`)}
          </p>
        )}
        {hud.death && (
          <div className="so-death" role="status">
            <Skull aria-hidden="true" />
            <p>
              {hud.death.by === you
                ? t("selfDown")
                : t.rich("downedBy", {
                    name: nameOf(hud.death.by),
                    b: (chunks) => <b style={tint(hud.death!.by)}>{chunks}</b>,
                  })}
            </p>
            <WeaponIcon weapon={hud.death.weapon} />
            <span>{t("backIn", { seconds: hud.death.left })}</span>
          </div>
        )}

        {you !== null && hud.stage !== "over" && (
          <>
            <div className="so-health">
              <i className="so-armor" />
              <i className="so-blood" />
              <b data-part="health" />
              {hud.powerLeft > 0 && <span>{t("power", { seconds: hud.powerLeft })}</span>}
            </div>
            <div className="so-gun">
              <p>
                <b data-part="ammo" />
                <small>
                  / <span data-part="reserve" />
                </small>
              </p>
              {GUN_IDS.map((gun) => (
                <span key={gun} data-gun={gun}>
                  <WeaponIcon weapon={gun} />
                  {t(`guns.${gun}`)}
                </span>
              ))}
              <em>
                <Bomb aria-hidden="true" />
                <span data-part="grenades" />
              </em>
            </div>
          </>
        )}
        {hud.offer && !hud.death && (
          <p className="so-offer">{t("offer", { gun: t(`guns.${hud.offer}`) })}</p>
        )}
        {isFighting && !isLocked && !hud.death && (
          <p className="so-capture">
            <MousePointerClick aria-hidden="true" />
            {t("capture")}
          </p>
        )}
        {isPlaying && you !== null && !isOver && (
          <TouchPad input={input} hasOffer={hud.offer !== null} />
        )}
        {(hasTable || isOver) && (
          <Table hud={hud} you={you} isOver={isOver} nameOf={nameOf} tint={tint}>
            {(seat) => <Avatar id={snapshot.seats[seat]?.avatar ?? "rat"} className="size-7" />}
          </Table>
        )}
      </div>
      {isPlaying && you !== null && <p className="so-keys">{t("keys")}</p>}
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
  const t = useTranslations("games.shootout");
  const [red, blue] = hud.teams;
  const isTeam = hud.mode === "team";
  const best = hud.rows[0]!;
  const title = !isTeam
    ? t(best.seat === you ? "youWin" : "wins", { name: nameOf(best.seat) })
    : red === blue
      ? t("draw")
      : t(`teamWins.${red > blue ? 0 : 1}`);
  return (
    <div className="so-table" data-over={isOver} role="status">
      {isOver && <p>{title}</p>}
      {isTeam && (
        <h3>
          <b data-team="0">{red}</b> – <b data-team="1">{blue}</b>
        </h3>
      )}
      <table>
        <thead>
          <tr>
            <th />
            <th />
            <th scope="col">{t("score")}</th>
            <th scope="col">{t("kills")}</th>
            <th scope="col">{t("deaths")}</th>
            <th scope="col">{t("best")}</th>
          </tr>
        </thead>
        <tbody>
          {hud.rows.map(({ seat, score, kills, deaths, best: streak }, index) => (
            <tr key={seat} style={tint(seat)} data-self={seat === you}>
              <td>{index + 1}</td>
              <th scope="row">
                {children(seat)}
                <span>{nameOf(seat)}</span>
              </th>
              <td>{score}</td>
              <td>{kills}</td>
              <td>{deaths}</td>
              <td>{streak}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
