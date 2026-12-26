import { z } from "zod";
import { IllegalMoveError, type GameDefinition } from "../types";
import { chooseArtilleryMove } from "./bot";
import {
  MIN_POWER,
  TURN_SECONDS,
  createArtilleryState,
  placesOf,
  playShot,
  type ArtilleryMove,
  type ArtilleryState,
  type ArtilleryView,
} from "./logic";
import { MAP_IDS, WIDTH, type MapId } from "./maps";
import { WEAPON_IDS } from "./weapons";

export type { ArtilleryMove, ArtilleryView };

/** Người thắng ăn mừng rồi mới hiện bảng kết quả. */
const CELEBRATE_MS = 2_600;

const moveSchema: z.ZodType<ArtilleryMove> = z.object({
  x: z.number().min(0).max(WIDTH),
  angle: z.number().min(-60).max(240),
  power: z.number().min(MIN_POWER).max(100),
  weapon: z.enum(WEAPON_IDS),
});

export const artillery: GameDefinition<
  ArtilleryState,
  ArtilleryMove,
  ArtilleryView,
  { map: MapId }
> = {
  id: "artillery",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: TURN_SECONDS,
  optionsSchema: z.object({ map: z.enum(MAP_IDS).default("terrace") }),
  moveSchema,

  createState: ({ playerCount, options, startSeat, rng }) =>
    createArtilleryState(playerCount, options.map, startSeat, rng),
  currentSeat: (state) => (state.finished ? null : state.turn),
  applyMove(state, seat, move, rng) {
    if (artillery.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    return playShot(state, move, rng);
  },
  viewFor: (state) => state,
  chooseMove: ({ state, seat, level, rng }) => chooseArtilleryMove(state, seat, level, rng),
  result: (state) => (state.finished ? { places: placesOf(state) } : null),
  settleMs: ({ show, finished }) => (show?.ms ?? 0) + (finished ? CELEBRATE_MS : 0),
  isOut: (state, seat) => (state.players[seat]?.hp ?? 1) <= 0,
  stop: (state) => ({ ...state, finished: true }),
};
