import type { Foe, Player, Shell, TanksState } from "./battle";
import { isHiddenFrom, isRival } from "./sight";
import { FOE_KINDS, TANK_KINDS, createTank, type Tank } from "./tank";

/**
 * Khung hình gửi 20 lần mỗi giây nên phải nhẹ: xe và đạn là dãy số theo thứ tự cố định, không kèm tên
 * trường. Mỗi ghế nhận khung hình riêng: xe nấp trong bụi và mìn của địch không được gửi đi.
 */
const KINDS = [...TANK_KINDS, ...FOE_KINDS];
const TANK = [
  ...["x", "z", "vx", "vz", "hull", "aim", "reload", "skillRest", "dash", "level"],
] as readonly (keyof Tank)[] as readonly NumberKey<Tank>[];
const STATS = [
  ...["health", "shieldUntil", "turboUntil", "seenUntil", "hurtAt", "score", "kills", "deaths"],
  ...["streak", "bestStreak", "chain", "killedAt"],
] as readonly (keyof Player)[] as readonly NumberKey<Player>[];
const SHELL = [
  ...["id", "by", "x", "z", "vx", "vz"],
] as readonly (keyof Shell)[] as readonly NumberKey<Shell>[];
type NumberKey<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T];
const short = (value: number) => Math.round(value * 1_000) / 1_000;
/** Cách sân này xa tít: xe không ai được thấy thì để ở đây. */
export const NOWHERE = -50;

const packTank = (tank: Tank) => [
  KINDS.indexOf(tank.kind),
  Number(tank.isTurbo),
  ...TANK.map((key) => short(tank[key])),
];
function readTank(next: () => number): Tank {
  const tank = createTank(KINDS[next()]!, { x: 0, z: 0 }, 0);
  tank.isTurbo = next() === 1;
  for (const key of TANK) tank[key] = next();
  return tank;
}

export type SeenPlayer = Player & { isHidden: boolean };
function packPlayer(player: Player, isHidden: boolean): number[] {
  const { tank, pick, backAt, nemesis } = player;
  const shown = isHidden ? { ...tank, x: NOWHERE, z: NOWHERE, vx: 0, vz: 0 } : tank;
  return [
    ...packTank(shown),
    ...STATS.map((key) => short(player[key])),
    pick === null ? -1 : TANK_KINDS.indexOf(pick),
    backAt ?? -1,
    nemesis ?? -1,
    Number(isHidden),
  ];
}
const reader = (numbers: readonly number[]) => {
  let at = 0;
  return () => numbers[at++]!;
};
function readPlayer(numbers: readonly number[]): SeenPlayer {
  const next = reader(numbers);
  const tank = readTank(next);
  const stats = Object.fromEntries(STATS.map((key) => [key, next()])) as Record<
    NumberKey<Player>,
    number
  >;
  const [pick, backAt, nemesis, isHidden] = [next(), next(), next(), next()];
  return {
    ...stats,
    tank,
    pick: TANK_KINDS[pick] ?? null,
    backAt: backAt < 0 ? null : backAt,
    nemesis: nemesis < 0 ? null : nemesis,
    isHidden: isHidden === 1,
  };
}

const packFoe = ({ id, tank, health, healthMax, readyAt }: Foe) => [
  id,
  health,
  healthMax,
  readyAt,
  ...packTank(tank),
];
type SeenFoe = Omit<Foe, "isHunter">;
function readFoe(numbers: readonly number[]): SeenFoe {
  const next = reader(numbers);
  const [id, health, healthMax, readyAt] = [next(), next(), next(), next()];
  return { id, health, healthMax, readyAt, tank: readTank(next) as Foe["tank"] };
}

/** Cứ bốn khối một chữ số thập lục phân, bit 1 là đang vỡ. */
function packBroken(broken: readonly number[]): string {
  let text = "";
  for (let i = 0; i < broken.length; i += 4)
    text += [0, 1, 2, 3]
      .reduce((sum, bit) => sum + (broken[i + bit] ? 2 ** bit : 0), 0)
      .toString(16);
  return text;
}
const readBroken = (text: string) =>
  [...text].flatMap((digit) => {
    const value = parseInt(digit, 16);
    return [0, 1, 2, 3].map((bit) => Math.floor(value / 2 ** bit) % 2);
  });

type Hidden =
  "salt" | "seats" | "nextEventId" | "nextThingId" | "nextFoeId" | "players" | "foes" | "shells";
export type TanksView = Omit<TanksState, Hidden> & {
  acks: number[];
  players: SeenPlayer[];
  foes: SeenFoe[];
  shells: Pick<Shell, "id" | "kind" | "by" | "x" | "z" | "vx" | "vz">[];
};
export type TanksFrame = Omit<TanksView, "players" | "foes" | "shells" | "broken"> & {
  players: number[][];
  foes: number[][];
  shells: number[][];
  broken: string;
};

/** Mìn của địch chỉ hiện khi đã tới gần. */
const MINE_SIGHT = 4.5;

export function packTanks(state: TanksState, viewer: number | null): TanksFrame {
  const {
    seats,
    salt: _salt,
    nextEventId: _nextEventId,
    nextThingId: _nextThingId,
    nextFoeId: _nextFoeId,
    ...rest
  } = state;
  const me = viewer === null ? null : state.players[viewer]!;
  return {
    ...rest,
    acks: seats.map(({ ack }) => ack),
    players: state.players.map((player, seat) =>
      packPlayer(player, viewer !== null && isHiddenFrom(state, seat, viewer)),
    ),
    foes: state.foes.map(packFoe),
    shells: state.shells.map((shell) => [
      Number(shell.kind === "heavy"),
      ...SHELL.map((key) => shell[key]),
    ]),
    mines: state.mines.filter(
      ({ by, x, z }) =>
        me === null ||
        !isRival(state, viewer!, by) ||
        Math.hypot(me.tank.x - x, me.tank.z - z) < MINE_SIGHT,
    ),
    broken: packBroken(state.broken),
  };
}

export const readTanks = (frame: TanksFrame): TanksView => ({
  ...frame,
  players: frame.players.map(readPlayer),
  foes: frame.foes.map(readFoe),
  shells: frame.shells.map(([isHeavy, id, by, x, z, vx, vz]) => ({
    kind: isHeavy === 1 ? "heavy" : "shell",
    id: id!,
    by: by!,
    x: x!,
    z: z!,
    vx: vx!,
    vz: vz!,
  })),
  broken: readBroken(frame.broken),
});
