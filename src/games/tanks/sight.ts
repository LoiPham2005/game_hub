import { sideOf, type Foe, type Player, type TanksState } from "./battle";
import { tileAt } from "./field";
import { SPECS, type Tank } from "./tank";

/** Nấp trong bụi mà địch lại gần chừng này thì vẫn bị thấy. */
const BUSH_SIGHT = 3.4;

export const isRival = ({ mode }: Pick<TanksState, "mode">, one: number, two: number) =>
  sideOf(mode, one) !== sideOf(mode, two);

export type Body = { id: number; tank: Tank };
type Crowd = {
  players: readonly Pick<Player, "tank" | "backAt">[];
  foes: readonly Pick<Foe, "id" | "tank">[];
};
/** Mọi xe đang chạy trên sân, của người lẫn của địch. */
export function alive({ players, foes }: Crowd): Body[] {
  return [
    ...players.flatMap(({ tank, backAt }, id) => (backAt === null ? [{ id, tank }] : [])),
    ...foes.map(({ id, tank }) => ({ id, tank })),
  ];
}

/** Những xe đang cản đường xe này. */
export const othersOf = (state: Crowd, id: number) =>
  alive(state).flatMap(({ id: other, tank }) =>
    other === id ? [] : [{ x: tank.x, z: tank.z, radius: SPECS[tank.kind].radius }],
  );

/** Đang nấp kín trong bụi: phe kia không thấy, trừ khi lại gần hoặc xe vừa bắn. */
export function isHiddenFrom(state: TanksState, seat: number, viewer: number): boolean {
  const player = state.players[seat]!;
  if (player.backAt !== null || state.stage !== "play" || !isRival(state, seat, viewer))
    return false;
  if (state.tick < player.seenUntil || tileAt(state.map, player.tank.x, player.tank.z) !== "bush")
    return false;
  return !alive(state).some(
    ({ id, tank }) =>
      !isRival(state, id, viewer) &&
      Math.hypot(tank.x - player.tank.x, tank.z - player.tank.z) < BUSH_SIGHT,
  );
}
