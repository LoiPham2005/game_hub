import type { GunId } from "@/games/shootout/guns";
import { DOUBLE_TICKS, extraGunOf, pickupNear, teamScore } from "@/games/shootout/logic";
import { ARENAS, type PickupKind } from "@/games/shootout/maps";
import type { MatchEvent, Mode } from "@/games/shootout/match";
import { TICKS_PER_SECOND } from "@/games/shootout/world";
import type { ShootoutView } from "@/games/shootout/wire";

type Kill = Extract<MatchEvent, { type: "kill" }>;
export type Row = { seat: number; score: number; kills: number; deaths: number; best: number };
export type Hud = {
  stage: ShootoutView["stage"];
  mode: Mode;
  countdown: number | null;
  seconds: number;
  isDouble: boolean;
  /** Vừa vào hồi điểm đôi: hiện băng chữ một lúc. */
  isDoubleNew: boolean;
  /** Xếp từ cao xuống thấp. */
  rows: Row[];
  teams: [number, number];
  feed: Kill[];
  /** Người mình vừa hạ. */
  moment: Kill | null;
  death: { by: number; weapon: Kill["weapon"]; left: number } | null;
  toast: { id: number; kind: PickupKind } | null;
  wanted: number | null;
  powerLeft: number;
  /** Súng dưới chân, muốn lấy phải bấm nút. */
  offer: GunId | null;
};

const FEED_ROWS = 4;
const MOMENT_TICKS = 2.4 * TICKS_PER_SECOND;
const toSeconds = (ticks: number) => Math.max(0, Math.ceil(ticks / TICKS_PER_SECOND));

export function hudOf(view: ShootoutView, you: number | null): Hud {
  const { stage, tick, length, soldiers, events, mode, map } = view;
  const me = you === null ? null : soldiers[you]!;
  const kills = events.filter((event): event is Kill => event.type === "kill");
  const lastDeath = kills.findLast(({ seat }) => seat === you);
  const ground = me && me.backAt === null ? pickupNear(map, me.body) : null;
  const offered =
    ground !== null && view.pickups[ground] === 0
      ? extraGunOf(ARENAS[map].pickups[ground]!.kind)
      : null;
  const picked = events.findLast(
    (event): event is Extract<MatchEvent, { type: "pickup" }> =>
      event.type === "pickup" && event.seat === you,
  );
  return {
    stage,
    mode,
    countdown: stage === "intro" ? toSeconds(-tick) : null,
    seconds: toSeconds(length - Math.max(0, tick)),
    isDouble: stage === "play" && tick >= length - DOUBLE_TICKS,
    isDoubleNew:
      stage === "play" && tick >= length - DOUBLE_TICKS && tick < length - DOUBLE_TICKS + 50,
    rows: soldiers
      .map(({ score, kills: count, deaths, bestStreak }, seat) => ({
        seat,
        score,
        kills: count,
        deaths,
        best: bestStreak,
      }))
      .sort((a, b) => b.score - a.score || a.deaths - b.deaths),
    teams: [teamScore(soldiers, 0), teamScore(soldiers, 1)],
    feed: kills.slice(-FEED_ROWS),
    moment:
      you === null
        ? null
        : (kills.findLast(
            ({ by, seat, tick: at }) => by === you && seat !== you && tick - at < MOMENT_TICKS,
          ) ?? null),
    death:
      me?.backAt != null && stage === "play" && lastDeath
        ? { by: lastDeath.by, weapon: lastDeath.weapon, left: toSeconds(me.backAt - tick) }
        : null,
    toast: picked ? { id: picked.id, kind: ARENAS[map].pickups[picked.index]!.kind } : null,
    wanted: view.wanted,
    powerLeft: me && stage === "play" ? toSeconds(me.powerUntil - tick) : 0,
    offer: offered && me?.body.extra && me.body.extra.gun !== offered ? offered : null,
  };
}

export const clockText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
