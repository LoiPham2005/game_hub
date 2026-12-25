import { parentPort } from "node:worker_threads";
import type { GameId } from "../games/catalog";
import { GAME_REGISTRY } from "../games/registry";
import type { BotLevel } from "../games/types";

export type BotJob = { id: number; gameId: GameId; state: unknown; seat: number; level: BotLevel };
export type BotReply = { id: number; move?: unknown; error?: string };

parentPort?.on("message", ({ id, gameId, state, seat, level }: BotJob) => {
  let reply: BotReply;
  try {
    reply = {
      id,
      move: GAME_REGISTRY[gameId].chooseMove({ state, seat, level, rng: Math.random }),
    };
  } catch (error) {
    reply = { id, error: String(error) };
  }
  parentPort?.postMessage(reply);
});
