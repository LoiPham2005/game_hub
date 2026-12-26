import { INTRO_TICKS, PICK_TICKS, TICK_MS, type BrawlView } from "@/games/brawl/logic";
import type { FighterId } from "@/games/brawl/moves";

const PER_SECOND = 1000 / TICK_MS;
const FIGHT_SHOWS = 16;
const KO_SHOWS = 24;

export type Headline =
  | { kind: "round"; round: number }
  | { kind: "fight" | "ko" | "time" | "draw" }
  | { kind: "winner"; seat: number; isPerfect: boolean; isFinal: boolean };
export type Side = {
  pick: FighterId | null;
  hp: number;
  guard: number;
  energy: number;
  wins: number;
};
export type Hud = {
  phase: BrawlView["phase"];
  seconds: number;
  sides: Side[];
  headline: Headline | null;
};

export function hudOf(view: BrawlView): Hud {
  const { phase, tick, since, picks, fighters, wins } = view;
  const left = phase === "pick" ? PICK_TICKS - (tick - since) : view.clock;
  return {
    phase,
    seconds: Math.max(0, Math.ceil(left / PER_SECOND)),
    sides: fighters.map(({ hp, guard, energy }, seat) => ({
      pick: picks[seat]!,
      hp,
      guard: Math.round(guard / 4) * 4,
      energy: Math.floor(energy),
      wins: wins[seat]!,
    })),
    headline: headlineOf(view),
  };
}

function headlineOf({ phase, tick, since, round, fighters, places }: BrawlView): Headline | null {
  const spent = tick - since;
  if (phase === "intro" && spent < INTRO_TICKS - 4) return { kind: "round", round };
  if (phase === "fight" && spent < FIGHT_SHOWS) return { kind: "fight" };
  if (phase === "over") {
    const seat = places![0] === places![1] ? -1 : places!.indexOf(1);
    return seat < 0 ? { kind: "draw" } : { kind: "winner", seat, isPerfect: false, isFinal: true };
  }
  if (phase !== "ko") return null;
  const [a, b] = fighters.map(({ hp }) => hp) as [number, number];
  if (spent < KO_SHOWS) return { kind: a > 0 && b > 0 ? "time" : "ko" };
  if (a === b) return { kind: "draw" };
  const seat = a > b ? 0 : 1;
  return { kind: "winner", seat, isPerfect: fighters[seat]!.hp === 100, isFinal: false };
}
