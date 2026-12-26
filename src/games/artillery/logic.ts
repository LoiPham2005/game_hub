import { randomInt } from "../rng";
import { IllegalMoveError, type Rng } from "../types";
import {
  Battle,
  MAX_HP,
  TRACK_MS,
  type BodyTrack,
  type Crate,
  type Fighter,
  type Happening,
  type ShellTrack,
} from "./battle";
import { MAPS, WIDTH, makeLayers, spawnColumns, type Layer, type MapId } from "./maps";
import { walk, type Point } from "./physics";
import { Terrain, type Crater } from "./terrain";
import { FULL_RAGE, START_AMMO, type WeaponId } from "./weapons";

/** Một lượt bắn đã tính xong, để trình duyệt chiếu lại. Mọi mốc tính bằng ms từ đầu lượt. */
export type Show = {
  seat: number;
  weapon: WeaponId;
  angle: number;
  power: number;
  fireAt: number;
  shells: ShellTrack[];
  bodies: BodyTrack[];
  events: Happening[];
  ms: number;
};

export type ArtilleryState = {
  map: MapId;
  layers: Layer[];
  craters: Crater[];
  players: Fighter[];
  crates: Crate[];
  nextId: number;
  wind: number;
  waterline: number;
  turn: number;
  startSeat: number;
  round: number;
  turnCount: number;
  /** Đổi sau mỗi lượt bắn; cùng số thì không có gì mới để chiếu. */
  seq: number;
  show: Show | null;
  finished: boolean;
};
export type ArtilleryView = ArtilleryState;

export type ArtilleryMove = {
  /** Chỗ muốn đứng lúc bắn; đi không tới thì dừng ở chỗ gần nhất. */
  x: number;
  angle: number;
  power: number;
  weapon: WeaponId;
};

export const TURN_SECONDS = 30;
export const MIN_POWER = 8;
/** Hết vòng này thì nước bắt đầu dâng, để ván nào cũng có hồi kết. */
export const CALM_ROUNDS = 8;
const TIDE_STEP = 34;
/** Người đi sau có sẵn chút nộ, bù cho việc bị bắn trước. Đông người thì chia nhỏ ra. */
const LATE_RAGE = 64;
const MAX_CRATES = 3;

const WALK_SPEED = 190;
const AIM_MS = 520;
const TAIL_MS = 650;

export function createArtilleryState(
  playerCount: number,
  map: MapId,
  startSeat: number,
  rng: Rng,
): ArtilleryState {
  const layers = makeLayers(map, rng);
  const terrain = new Terrain(layers, []);
  const players = spawnColumns(map, playerCount, rng).map((x, seat): Fighter => {
    // Tảng đá lơ lửng nằm trên đầu, nên dò mặt đất từ dưới chúng.
    const y = terrain.groundBelow(x, map === "terrace" ? 0 : 470) ?? 700;
    return {
      x,
      y,
      hp: MAX_HP,
      angle: x < WIDTH / 2 ? 50 : 130,
      power: 55,
      rage: Math.round(
        (((seat - startSeat + playerCount) % playerCount) * LATE_RAGE) / playerCount,
      ),
      ammo: { ...START_AMMO },
      dealt: 0,
      outAt: null,
    };
  });
  return {
    map,
    layers,
    craters: [],
    players,
    crates: [],
    nextId: 1,
    wind: nextWind(map, rng),
    waterline: MAPS[map].waterline,
    turn: startSeat,
    startSeat,
    round: 1,
    turnCount: 0,
    seq: 0,
    show: null,
    finished: false,
  };
}

const nextWind = (map: MapId, rng: Rng): number => {
  const { maxWind } = MAPS[map];
  // Trừ ra 0 thay vì -0, vì JSON không giữ được -0.
  return maxWind === 0 ? 0 : randomInt(rng, maxWind * 2 + 1) - maxWind;
};

export const canUse = ({ ammo, rage }: Fighter, weapon: WeaponId): boolean =>
  weapon === "shell" || (weapon === "storm" ? rage >= FULL_RAGE : ammo[weapon] > 0);

/** Những người còn đứng trên sân, trừ `seat`: họ chắn đường đi. */
export const othersOf = (players: readonly Fighter[], seat: number): Point[] =>
  players.filter(({ hp }, index) => hp > 0 && index !== seat);

export function playShot(state: ArtilleryState, move: ArtilleryMove, rng: Rng): ArtilleryState {
  const seat = state.turn;
  const { weapon, angle, power } = move;
  if (!canUse(state.players[seat]!, weapon)) throw new IllegalMoveError("invalidMove");

  const arena = {
    map: state.map,
    wind: state.wind,
    waterline: state.waterline,
    turnCount: state.turnCount + 1,
    terrain: new Terrain(state.layers, state.craters),
    craters: [...state.craters],
    crates: state.crates.map((crate) => ({ ...crate })),
    players: state.players.map((player) => ({ ...player, ammo: { ...player.ammo } })),
  };
  const shooter = arena.players[seat]!;
  if (weapon === "storm") shooter.rage = 0;
  else if (weapon !== "shell") shooter.ammo[weapon]--;
  [shooter.angle, shooter.power] = [angle, power];

  const path = walk(arena.terrain, shooter, move.x, othersOf(arena.players, seat));
  const walkMs = ((path.length / 2 - 1) * 2 * 1000) / WALK_SPEED;
  const battle = new Battle(arena, seat, walkMs, rng);
  if (path.length > 2) {
    battle.bodies.push({ seat, how: "walk", at: 0, points: resample(path) });
    [shooter.x, shooter.y] = path.slice(-2) as [number, number];
    const steps = Array.from({ length: path.length / 2 }, (_, i) => ({
      x: path[i * 2]!,
      y: path[i * 2 + 1]!,
    }));
    battle.collect(seat, steps);
  }
  battle.now = walkMs + AIM_MS;
  const fireAt = Math.round(battle.now);
  battle.fire(weapon, angle, power);

  const isAlive = (index: number) => arena.players[index]!.hp > 0;
  const count = arena.players.length;
  let { round, waterline, nextId } = state;
  let turn = seat;
  const order = (index: number) => (index - state.startSeat + count) % count;
  for (let step = 1; step <= count; step++) {
    const next = (seat + step) % count;
    if (!isAlive(next)) continue;
    if (order(next) <= order(seat)) round++;
    turn = next;
    break;
  }
  const alive = () => arena.players.filter(({ hp }) => hp > 0).length;

  if (alive() > 1 && round > CALM_ROUNDS) {
    waterline -= TIDE_STEP;
    battle.now += 250;
    battle.events.push({ at: battle.now, type: "tide", level: waterline });
    battle.now += 700;
    arena.players.forEach((player, index) => {
      if (player.hp <= 0 || player.y <= waterline + 12) return;
      battle.events.push({ at: battle.now, type: "splash", x: player.x, y: waterline });
      player.hp = 0;
      battle.out(index, "water");
    });
    while (alive() > 0 && !isAlive(turn)) turn = (turn + 1) % count;
  }

  // Hộp mất chỗ kê thì rơi xuống chỗ thấp hơn, xuống nước là mất.
  let crates = arena.crates.flatMap((crate) => {
    const y = arena.terrain.groundBelow(crate.x, crate.y - 4);
    return y === null || y > waterline - 4 ? [] : [{ ...crate, y }];
  });
  const finished = alive() <= 1;
  if (!finished && arena.turnCount % 2 === 0 && crates.length < MAX_CRATES) {
    const crate = dropCrate(arena.terrain, arena.players, crates, waterline, nextId, rng);
    if (crate) {
      nextId++;
      crates = [...crates, crate];
      battle.events.push({ at: battle.now, type: "drop", crate });
    }
  }

  const events = battle.events
    .map((event) => ({ ...event, at: Math.round(event.at) }))
    .sort((a, b) => a.at - b.at);
  return {
    ...state,
    craters: arena.craters,
    players: arena.players,
    crates,
    nextId,
    wind: nextWind(state.map, rng),
    waterline,
    turn,
    round,
    turnCount: arena.turnCount,
    seq: state.seq + 1,
    show: {
      seat,
      weapon,
      angle,
      power,
      fireAt,
      shells: battle.shells,
      bodies: battle.bodies,
      events,
      ms: Math.round(battle.now) + TAIL_MS,
    },
    finished,
  };
}

/** Đường đi bộ ghi mỗi 2 đơn vị; đổi sang mốc thời gian đều nhau như mọi đường khác. */
function resample(path: readonly number[]): number[] {
  const stride = (WALK_SPEED * TRACK_MS) / 1000 / 2;
  const last = path.length / 2 - 1;
  const points: number[] = [];
  for (let at = 0; at < last; at += stride) {
    const index = Math.floor(at);
    points.push(path[index * 2]!, path[index * 2 + 1]!);
  }
  return [...points, path[last * 2]!, path[last * 2 + 1]!];
}

function dropCrate(
  terrain: Terrain,
  players: readonly Fighter[],
  crates: readonly Crate[],
  waterline: number,
  id: number,
  rng: Rng,
): Crate | null {
  for (let attempt = 0; attempt < 12; attempt++) {
    const x = 60 + randomInt(rng, WIDTH - 120);
    const y = terrain.groundBelow(x, 0);
    if (y === null || y > waterline - 40) continue;
    const isBusy =
      players.some((player) => player.hp > 0 && Math.abs(player.x - x) < 70) ||
      crates.some((crate) => Math.abs(crate.x - x) < 90);
    if (!isBusy) return { id, x, y, kind: rng() < 0.45 ? "heal" : "ammo" };
  }
  return null;
}

/** Trụ lại lâu hơn thì hạng cao hơn; cùng bị loại một lượt thì đồng hạng. */
export function placesOf({ players }: Pick<ArtilleryState, "players">): number[] {
  const scores = players.map(({ hp, outAt }) => (hp > 0 ? 1e6 + hp : (outAt ?? 0)));
  return scores.map((own) => 1 + scores.filter((other) => other > own).length);
}
