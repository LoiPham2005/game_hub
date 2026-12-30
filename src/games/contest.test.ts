import { expect, it } from "vitest";
import { GAME_REGISTRY } from "./registry";
import { seededRng } from "./rng";
it.each(["archery", "blocks", "fishing"] as const)(
  "%s: hard bots outplay easy bots in short matches",
  (id) => {
    const game = GAME_REGISTRY[id],
      rt = game.realtime!;
    let wins = 0;
    for (let j = 0; j < 10; j++) {
      const rng = seededRng(44 + j);
      let state = game.createState({
        playerCount: 2,
        startSeat: 0,
        options: game.optionsSchema.parse({}),
        rng,
      });
      for (let i = 0; !game.result(state) && i < 3100; i++) {
        for (const seat of rt.idleSeats(state)) {
          const move = game.chooseMove({ state, seat, level: seat === 1 ? "hard" : "easy", rng });
          state = game.applyMove(state, seat, move, rng);
        }
        state = rt.tick(state, rng);
      }
      expect(game.result(state)).toBeTruthy();
      if (game.result(state)?.places[0] === 2) wins++;
    }
    expect(wins).toBeGreaterThan(5);
  },
);
