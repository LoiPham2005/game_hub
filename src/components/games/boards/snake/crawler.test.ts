import { describe, expect, it } from "vitest";
import { snake as game } from "@/games/snake/game";
import { packSnakes } from "@/games/snake/wire";
import { seededRng } from "@/games/rng";
import { Crawler, headOf } from "./crawler";

const rng = seededRng(5);
const started = () => {
  let state = game.createState({
    playerCount: 2,
    options: { seconds: 180, field: "meadow" },
    startSeat: 0,
    rng,
  });
  while (state.tick < 5) state = game.realtime!.tick(state, rng);
  return state;
};

describe("Crawler", () => {
  it("draws the driven snake exactly where the server will put it, frame after frame", () => {
    let state = started();
    const crawler = new Crawler();
    crawler.receive(packSnakes(state).snakes[0]!, state.tick, state.tick, 0);
    const inFlight: ReturnType<Crawler["drive"]>[] = [];
    const drawn: { x: number; y: number }[] = [];
    for (let i = 0; i < 40; i++) {
      inFlight.push(crawler.drive({ aim: i / 9, boost: false }, state.tick));
      drawn.push(crawler.shape(state.tick, 1, 16));
      // Lệnh tới server trễ ba nhịp.
      if (inFlight.length <= 3) continue;
      state = game.applyMove(state, 0, inFlight.shift()!, rng);
      state = game.realtime!.tick(state, rng);
      crawler.receive(packSnakes(state).snakes[0]!, state.tick, state.tick, 1);
      const real = headOf(packSnakes(state).snakes[0]!);
      const guess = drawn[i - 3]!;
      expect(Math.hypot(real.x - guess.x, real.y - guess.y)).toBeLessThan(1);
    }
  });

  it("hands the snake back to the server without a jump when the player goes away", () => {
    const state = started();
    const crawler = new Crawler();
    crawler.receive(packSnakes(state).snakes[0]!, state.tick, state.tick, 0);
    crawler.drive({ aim: 1, boost: false }, state.tick);
    const before = crawler.shape(state.tick + 1, 0.5, 0);
    crawler.letGo(state.tick + 1, 0.5);
    const after = crawler.shape(state.tick + 1, 0.5, 0);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1);
    expect(after.path.every(Number.isFinite)).toBe(true);
  });
});
