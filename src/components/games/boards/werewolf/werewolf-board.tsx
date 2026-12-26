"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import type { RoomSnapshot } from "@/games/protocol";
import type { WerewolfMove, WerewolfView } from "@/games/werewolf/game";
import { DEATH_MS, claimedRoles, tallyVotes, type Phase } from "@/games/werewolf/logic";
import { campOf, isWolf, type Role } from "@/games/werewolf/roles";
import { playSound } from "../../sound";
import { Campfire, RoleArt, Tombstone, VillageScene } from "../../werewolf-art";
import { seatColor, seatName, type BoardProps } from "../types";
import { ActionPanel } from "./action-panel";
import { StageEffects, deathDelay, type Spot } from "./stage-effects";
import { Saying, VillageLog } from "./village-log";
import "./werewolf.css";

/** Mọi người đứng thành vòng quanh đống lửa, mình luôn ở giữa phía dưới. Toạ độ theo % sân. */
function spotsAround(count: number, you: number | null): Spot[] {
  return Array.from({ length: count }, (_, seat) => {
    const angle = Math.PI / 2 + ((seat - (you ?? 0)) / count) * Math.PI * 2;
    return { x: 50 + Math.cos(angle) * 40, y: 56 + Math.sin(angle) * 32 };
  });
}

const NIGHT: readonly Phase[] = ["roles", "night", "witch"];

/** Phát tiếng theo đúng nhịp của hiệu ứng trong chặng. */
function usePhaseSounds({ phase, phaseId, news, winner, isRaging, isPardon }: WerewolfView) {
  const script = news.map(({ cause }) => cause).join();
  useEffect(() => {
    const cues: [ms: number, sound: Parameters<typeof playSound>[0]][] = [];
    if (phase === "night" || winner === "wolves") cues.push([200, "howl"]);
    if (phase === "night" && isRaging) cues.push([0, "thunder"], [900, "growl"]);
    if (isPardon) cues.push([1_200, "coin"]);
    if (phase === "discuss" || phase === "vote" || phase === "hunter") cues.push([0, "bell"]);
    if (script) {
      script.split(",").forEach((cause, index) => {
        const start = index * DEATH_MS;
        if (cause === "bite") cues.push([start + 100, "growl"], [start + 1_250, "bite"]);
        if (cause === "poison") cues.push([start + 500, "bubble"]);
        if (cause === "vote") cues.push([start + 900, "fire"]);
        if (cause === "shot") cues.push([start + 600, "gun"]);
        if (cause === "stab") cues.push([start + 300, "whoosh"], [start + 900, "clank"]);
        if (cause === "holy") cues.push([start + 300, "charge"], [start + 1_100, "thunder"]);
        if (cause === "backfire") cues.push([start + 300, "splash"], [start + 1_100, "thunder"]);
        if (cause === "heartbreak") cues.push([start + 900, "crash"]);
      });
    }
    const timers = cues.map(([ms, sound]) => setTimeout(() => playSound(sound), ms));
    return () => timers.forEach(clearTimeout);
  }, [phase, phaseId, script, winner, isRaging, isPardon]);
}

/** Tới cảnh cần xem mà đang cuộn xuống dưới thì kéo sân làng về lại màn hình. */
function useStageInView(phase: Phase) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!["night", "dawn", "vote", "verdict", "hunter", "shot"].includes(phase)) return;
    if (ref.current!.getBoundingClientRect().top < 0) {
      ref.current!.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [phase]);
  return ref;
}

/** Vai phải chọn hai người một lúc. */
const PAIR_ROLES: readonly (Role | null)[] = ["detective", "cupid", "piper"];

/** Ai bấm chọn được lúc này. */
function canTarget(view: WerewolfView, you: number | null, seat: number): boolean {
  if (you === null || !view.canAct || !view.players[seat]!.alive) return false;
  const { phase, role, hasActed } = view;
  if (phase === "discuss") return seat !== you && view.muted !== you;
  if (phase === "vote") return seat !== you;
  if (phase === "hunter") return !hasActed;
  if (phase === "witch") return !hasActed && view.witch!.poison && seat !== you;
  if (phase !== "night") return false;
  if (isWolf(role)) return !isWolf(view.players[seat]!.role);
  switch (role) {
    case "girl":
      return false;
    case "cupid":
      return !hasActed;
    case "seer":
    case "detective":
      return !hasActed && seat !== you;
    case "piper":
      return !hasActed && seat !== you && !view.charmed.includes(seat);
    case "killer":
    case "priest":
      return seat !== you;
    default:
      return seat !== view.barred;
  }
}

export function WerewolfBoard({
  view,
  snapshot,
  you,
  onMove,
}: BoardProps<WerewolfView, WerewolfMove>) {
  const t = useTranslations("games.werewolf");
  const [picked, setPicked] = useState<{ phaseId: number; seats: number[] }>();
  usePhaseSounds(view);
  const stageRef = useStageInView(view.phase);

  const { phase, phaseId, players, news } = view;
  const spots = spotsAround(players.length, you);
  const nameOf = (seat: number) => seatName(snapshot, seat);
  const targets =
    picked?.phaseId === phaseId ? picked.seats.filter((seat) => canTarget(view, you, seat)) : [];
  const limit = phase === "night" && PAIR_ROLES.includes(view.role) ? 2 : 1;
  const toggle = (seat: number) =>
    setPicked({
      phaseId,
      // Chọn quá số thì bỏ người chọn trước nhất.
      seats: targets.includes(seat)
        ? targets.filter((other) => other !== seat)
        : [...targets, seat].slice(-limit),
    });
  const time =
    view.winner === "wolves" ? "blood" : NIGHT.includes(phase) ? "night" : ("day" as const);
  // Sói cắn xong trời mới sáng.
  const sunrise = phase === "dawn" ? `${news.length * DEATH_MS}ms` : "0ms";

  return (
    <div className="grid gap-3">
      <div
        ref={stageRef}
        className="ww-stage"
        data-time={time}
        data-phase={phase}
        data-shake={news.some(({ cause }) => cause === "bite")}
        data-rage={view.isRaging}
        style={{ "--sunrise": sunrise } as CSSProperties}
      >
        <VillageScene />
        <div className="ww-bar">
          <strong>{t(`phases.${phase}`, { day: view.day })}</strong>
          <span className="living">
            {t("living", {
              living: players.filter(({ alive }) => alive).length,
              total: players.length,
            })}
          </span>
          <PhaseClock snapshot={snapshot} />
        </div>
        <div className="ww-fire" data-lit={news.some(({ cause }) => cause === "vote")}>
          <Campfire />
        </div>
        {(phase === "vote" || phase === "verdict") && <VoteLines view={view} spots={spots} />}
        <ul>
          {players.map((_, seat) => (
            <Player
              key={seat}
              seat={seat}
              spot={spots[seat]!}
              view={view}
              snapshot={snapshot}
              you={you}
              selected={targets.includes(seat)}
              onSelect={canTarget(view, you, seat) ? () => toggle(seat) : null}
            />
          ))}
        </ul>
        {phase === "roles" && view.role && (
          <div className="ww-card" data-camp={campOf(view.role)}>
            <div className="back" />
            <div className="front">
              <RoleArt role={view.role} className="w-full rounded-token-md" />
              <strong>{t(`roles.${view.role}.name`)}</strong>
              <p>{t(`roles.${view.role}.about`)}</p>
            </div>
          </div>
        )}
        <StageEffects key={phaseId} view={view} you={you} spots={spots} nameOf={nameOf} />
      </div>
      <ActionPanel view={view} you={you} targets={targets} nameOf={nameOf} onMove={onMove} />
      <VillageLog view={view} nameOf={nameOf} />
    </div>
  );
}

/** Điều mình tự biết về một người, hiện ngay trên đầu người đó. */
function markOf({ notes }: WerewolfView, seat: number) {
  const seen = notes.findLast((note) => note.type === "seen" && note.target === seat);
  if (seen?.type === "seen") {
    return seen.wolf
      ? ({ icon: "🐺", label: "markWolf" } as const)
      : ({ icon: "👍", label: "markGood" } as const);
  }
  const isGlimpsed = notes.some((note) => note.type === "glimpsed" && note.targets.includes(seat));
  return isGlimpsed ? ({ icon: "👀", label: "markGlimpsed" } as const) : null;
}

function PhaseClock({ snapshot }: { snapshot: RoomSnapshot }) {
  const { game, status } = snapshot;
  if (status !== "playing" || !game || game.turnMsLeft === null) return null;
  return <Seconds key={`${game.ply}-${game.turnMsLeft}`} ms={game.turnMsLeft} />;
}

function Seconds({ ms }: { ms: number }) {
  const [left, setLeft] = useState(ms);
  useEffect(() => {
    const started = performance.now();
    const timer = setInterval(() => setLeft(Math.max(0, ms - (performance.now() - started))), 250);
    return () => clearInterval(timer);
  }, [ms]);
  const seconds = Math.ceil(left / 1000);
  return (
    <span className="tabular-nums" data-urgent={seconds <= 5}>
      {seconds}s
    </span>
  );
}

function Player({
  seat,
  spot,
  view,
  snapshot,
  you,
  selected,
  onSelect,
}: {
  seat: number;
  spot: Spot;
  view: WerewolfView;
  snapshot: RoomSnapshot;
  you: number | null;
  selected: boolean;
  onSelect: (() => void) | null;
}) {
  const t = useTranslations("games.werewolf");
  const { phase, players, news, day } = view;
  const { alive, role } = players[seat]!;
  const name = seatName(snapshot, seat);
  const nameOf = (other: number) => seatName(snapshot, other);
  const dying = news.findIndex((death) => death.seat === seat);
  const votes = phase === "vote" || phase === "verdict" ? view.votes : [];
  const votedBy = tallyVotes(votes, view.mayor)[seat] ?? 0;
  const hunted = view.wolfPicks?.filter((pick) => pick === seat).length ?? 0;
  const mark = markOf(view, seat);
  const claimed = alive && !role ? claimedRoles(view.statements).get(seat) : undefined;
  const saying =
    phase === "discuss"
      ? view.statements.findLast((said) => said.seat === seat && said.day === day)
      : undefined;
  const isMuted = view.muted === seat;
  const isLover = view.notes.some((note) => note.type === "lover" && note.target === seat);
  const isCharmed = view.charmed.includes(seat);
  const asleep = (phase === "night" || phase === "witch") && alive && !hunted;
  const roleName = role && t(`roles.${role}.name`);

  return (
    <li
      className="ww-player"
      data-alive={alive}
      data-dying={dying >= 0 ? news[dying]!.cause : undefined}
      data-you={seat === you}
      data-pardon={view.isPardon && view.pardoned === seat}
      style={
        {
          "--x": `${spot.x}%`,
          "--y": `${spot.y}%`,
          "--seat": seatColor(seat),
          "--at": deathDelay(Math.max(0, dying)),
        } as CSSProperties
      }
    >
      <button
        type="button"
        disabled={!onSelect}
        aria-pressed={selected}
        aria-label={[name, !alive && t("dead"), roleName].filter(Boolean).join(", ")}
        onClick={() => onSelect?.()}
      >
        <span className="face" data-seat-anchor={seat}>
          <Avatar id={snapshot.seats[seat]?.avatar ?? "rat"} className="size-full" />
        </span>
        <Tombstone className="grave" />
        {role && <RoleArt role={role} className="role-badge" />}
        {mark && !role && (
          <span className="mark" title={t(mark.label)}>
            {mark.icon}
          </span>
        )}
        {claimed && (
          <span className="claimed" title={t("claimed", { role: t(`roles.${claimed}.name`) })}>
            <RoleArt role={claimed} className="size-full rounded-[inherit]" />
          </span>
        )}
        {alive && (isMuted || isLover || isCharmed) && (
          <span
            className="bond"
            title={t(isMuted ? "markMuted" : isLover ? "markLover" : "markCharmed")}
          >
            {isMuted ? "🤐" : isLover ? "❤️" : "🎵"}
          </span>
        )}
        {asleep && !role && !mark && <span className="zzz">💤</span>}
        {alive && view.ready[seat] && phase !== "vote" && (
          <span className="tick">
            <Check aria-hidden="true" />
          </span>
        )}
        {votedBy + hunted > 0 && <span className="count">{hunted ? `🐾${hunted}` : votedBy}</span>}
        <span className="name">{seat === you ? t("you") : name}</span>
      </button>
      {saying && (
        <p key={saying.id} className="saying" data-side={spot.x > 50 ? "right" : "left"}>
          <Saying statement={saying} nameOf={nameOf} />
        </p>
      )}
    </li>
  );
}

/** Dây từ người bỏ phiếu tới người bị chọn. */
function VoteLines({ view, spots }: { view: WerewolfView; spots: Spot[] }) {
  return (
    <svg className="ww-votes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {view.votes.map((ballot, seat) => {
        if (typeof ballot !== "number") return null;
        const [from, to] = [spots[seat]!, spots[ballot]!];
        // Hơi cong vào giữa để hai dây ngược chiều không đè lên nhau.
        const middle = `${(from.x + to.x + 50) / 3} ${(from.y + to.y + 56) / 3}`;
        return (
          <path
            key={`${seat}-${ballot}`}
            d={`M${from.x} ${from.y}Q${middle} ${to.x} ${to.y}`}
            stroke={seatColor(seat)}
          />
        );
      })}
    </svg>
  );
}
