import {
  teamOf,
  type BattleEvent,
  type Cause,
  type GiftKind,
  type Mode,
} from "@/games/tanks/battle";
import { tileAt } from "@/games/tanks/field";
import { INTRO_TICKS, isDouble, teamScores } from "@/games/tanks/logic";
import { TICKS_PER_SECOND, type TankKind } from "@/games/tanks/tank";
import type { TanksView } from "@/games/tanks/wire";

type EventOf<T extends BattleEvent["type"]> = Extract<BattleEvent, { type: T }>;
type Kill = EventOf<"kill">;
export type Row = { seat: number; score: number; kills: number; deaths: number; best: number };
export type Hud = {
  stage: TanksView["stage"];
  mode: Mode;
  /** Giây còn lại để chọn xe. */
  pickSeconds: number | null;
  picks: (TankKind | null)[];
  /** Loại xe của mình. */
  kind: TankKind | null;
  countdown: number | null;
  seconds: number | null;
  isDouble: boolean;
  rows: Row[];
  teams: [number, number];
  /** Phần căn cứ còn lại của phe dưới và phe trên, 0 tới 100. */
  bases: { side: number; health: number }[];
  siege: { wave: number; waves: number; left: number; rest: number | null } | null;
  feed: Kill[];
  moment: Kill | null;
  banner:
    | { id: number; kind: "wave"; wave: number; hasBoss: boolean }
    | { id: number; kind: "cleared"; wave: number }
    | { id: number; kind: "double" }
    | null;
  death: { by: number; cause: Cause; left: number; foe: boolean } | null;
  toast: { id: number; kind: GiftKind } | null;
  isHiding: boolean;
  turboLeft: number;
  shieldLeft: number;
  /** Phe thắng; `null` là chưa xong hoặc hoà. */
  winner: number | null;
};

const FEED_ROWS = 4;
const MOMENT_TICKS = 2.2 * TICKS_PER_SECOND;
const TOAST_TICKS = 2.4 * TICKS_PER_SECOND;
const BANNER_TICKS = 2.6 * TICKS_PER_SECOND;
const toSeconds = (ticks: number) => Math.max(0, Math.ceil(ticks / TICKS_PER_SECOND));

export function hudOf(view: TanksView, you: number | null): Hud {
  const { stage, tick, length, players, events, mode, siege, foes } = view;
  const me = you === null ? null : players[you]!;
  const kills = events.filter((event): event is Kill => event.type === "kill");
  const lastDeath = kills.findLast(({ target }) => target === you);
  const isPlaying = stage === "play";
  const gift = events.findLast(
    (event): event is EventOf<"gift"> =>
      event.type === "gift" && event.seat === you && tick - event.tick < TOAST_TICKS,
  );
  const news = events.findLast(
    (event): event is EventOf<"wave" | "cleared" | "double"> =>
      ["wave", "cleared", "double"].includes(event.type) && tick - event.tick < BANNER_TICKS,
  );
  return {
    stage,
    mode,
    pickSeconds: stage === "pick" ? toSeconds(-INTRO_TICKS - tick) : null,
    picks: stage === "pick" ? players.map(({ pick }) => pick) : [],
    kind: me && (me.tank.kind as TankKind),
    countdown: stage === "intro" ? Math.min(3, toSeconds(-tick)) : null,
    seconds: length === null ? null : toSeconds(length - Math.max(0, tick)),
    isDouble: isPlaying && isDouble(view),
    rows: players
      .map(({ score, kills: count, deaths, bestStreak }, seat) => ({
        seat,
        score,
        kills: count,
        deaths,
        best: bestStreak,
      }))
      .sort((a, b) => b.score - a.score || a.deaths - b.deaths),
    teams: teamScores(view),
    bases: view.bases.map(({ side, health, healthMax }) => ({
      side,
      health: Math.ceil((health / healthMax) * 100),
    })),
    siege: siege && {
      wave: siege.wave,
      waves: siege.waves,
      left: siege.queue.length + foes.length,
      rest: siege.restUntil > 0 ? toSeconds(siege.restUntil - tick) : null,
    },
    feed: kills.slice(-FEED_ROWS),
    moment:
      you === null
        ? null
        : (kills.findLast(
            ({ by, foe, chain, tick: at }) =>
              // Hạ xe địch thường thì đã có số điểm bay lên, chỉ báo khi hạ liền tay hay hạ trùm.
              by === you &&
              tick - at < MOMENT_TICKS &&
              (foe === null || foe === "boss" || chain >= 2),
          ) ?? null),
    banner:
      !isPlaying || !news
        ? null
        : news.type === "wave"
          ? { id: news.id, kind: "wave", wave: news.wave, hasBoss: news.hasBoss }
          : news.type === "cleared"
            ? { id: news.id, kind: "cleared", wave: news.wave }
            : { id: news.id, kind: "double" },
    death:
      me?.backAt != null && isPlaying && lastDeath
        ? {
            by: lastDeath.by,
            cause: lastDeath.cause,
            foe: lastDeath.by >= players.length,
            left: toSeconds(me.backAt - tick),
          }
        : null,
    toast: gift && isPlaying ? { id: gift.id, kind: gift.kind } : null,
    isHiding:
      me !== null &&
      isPlaying &&
      me.backAt === null &&
      tick >= me.seenUntil &&
      tileAt(view.map, me.tank.x, me.tank.z) === "bush",
    turboLeft: me && isPlaying ? toSeconds(me.turboUntil - tick) : 0,
    shieldLeft: me && isPlaying ? toSeconds(me.shieldUntil - tick) : 0,
    winner: winnerOf(view),
  };
}

function winnerOf({ places, mode, players }: TanksView): number | null {
  if (!places) return null;
  const seat = places.indexOf(1);
  if (mode === "solo") return seat;
  if (mode === "defend") return seat < 0 ? 1 : 0;
  // Cả hai đội cùng hạng nhất là hoà.
  return places.every((place) => place === 1) && players.length > 1 ? null : teamOf(seat);
}

export const clockText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
