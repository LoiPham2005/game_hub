import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { GAME_REGISTRY } from "@/games/registry";
import { logger } from "@/lib/logger";
import type { BotJob, BotReply } from "./bot-worker";

/**
 * Máy mức "khó" tính tới nửa giây một nước. Chạy ngay trên luồng chính thì mọi phòng khác
 * đứng hình theo, nên việc đó đẩy sang worker. Worker hỏng thì lùi về mức "vừa" tại chỗ.
 */
const JOB_TIMEOUT_MS = 8_000;
const WORKER_COUNT = Math.max(1, Math.min(4, availableParallelism() - 1));

type Pending = { resolve: (move: unknown) => void; reject: (error: Error) => void };
type Slot = { worker: Worker; pending: Map<number, Pending> };

const slots: Slot[] = [];
let nextId = 0;
let closing = false;

function createSlot(): Slot {
  // Dev chạy file .ts qua tsx; bản build gom sẵn thành bot-worker.mjs đặt cạnh index.mjs.
  const extension = import.meta.url.endsWith(".ts") ? "ts" : "mjs";
  const worker = new Worker(new URL(`./bot-worker.${extension}`, import.meta.url));
  const slot: Slot = { worker, pending: new Map() };

  worker.on("message", ({ id, move, error }: BotReply) => {
    const job = slot.pending.get(id);
    slot.pending.delete(id);
    if (error) job?.reject(new Error(error));
    else job?.resolve(move);
  });
  worker.on("error", (error) => logger.error("Worker của máy bị lỗi", error));
  worker.on("exit", () => {
    for (const job of slot.pending.values()) job.reject(new Error("Worker đã dừng"));
    slot.pending.clear();
    const index = slots.indexOf(slot);
    if (index >= 0) slots.splice(index, 1);
  });
  worker.unref();
  return slot;
}

function runInWorker(job: Omit<BotJob, "id">): Promise<unknown> {
  if (closing) return Promise.reject(new Error("Đang tắt server"));
  while (slots.length < WORKER_COUNT) slots.push(createSlot());
  const slot = slots.reduce((a, b) => (b.pending.size < a.pending.size ? b : a));
  const id = ++nextId;

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      slot.pending.delete(id);
      reject(new Error("Máy nghĩ quá lâu"));
      void slot.worker.terminate();
    }, JOB_TIMEOUT_MS);
    const settle =
      <T>(done: (value: T) => void) =>
      (value: T) => {
        clearTimeout(timer);
        done(value);
      };
    slot.pending.set(id, { resolve: settle(resolve), reject: settle(reject) });
    slot.worker.postMessage({ id, ...job } satisfies BotJob);
  });
}

export async function thinkMove(job: Omit<BotJob, "id">): Promise<unknown> {
  const game = GAME_REGISTRY[job.gameId];
  if (job.level === "hard") {
    try {
      return await runInWorker(job);
    } catch (error) {
      logger.error("Máy mức khó không trả nước, dùng mức vừa", error, { gameId: job.gameId });
    }
  }
  const level = job.level === "hard" ? "medium" : job.level;
  return game.chooseMove({ state: job.state, seat: job.seat, level, rng: Math.random });
}

export async function closeBotPool(): Promise<void> {
  closing = true;
  await Promise.all(slots.map((slot) => slot.worker.terminate()));
}
