import { describe, expect, it } from "vitest";
import { seededRng } from "./rng";
import { START_MASS, lengthOf, stepHead } from "./snake/body";
import { snake as game } from "./snake/game";
import {
  RESPAWN_TICKS,
  createSnakeState,
  placesOf,
  radiusAt,
  tickSnake,
  type Food,
  type Snake,
  type SnakeState,
} from "./snake/logic";
import { packSnakes, readFood, readTrail } from "./snake/wire";
import type { BotLevel } from "./types";

const rng = seededRng(7);

/** Sân trống, đã qua đếm ngược, mỗi con nằm ngang ở chỗ được chỉ. */
function arena(...snakes: (Partial<Snake> & { x: number; y: number; heading: number })[]) {
  const state = createSnakeState(Math.max(2, snakes.length), 180, "meadow", 0, seededRng(1));
  return {
    ...state,
    tick: 1,
    food: [],
    snakes: state.snakes.map((base, seat): Snake => {
      const placed = snakes[seat];
      if (!placed) return { ...base, respawnAt: 99_999 };
      const { x, y, heading, mass = START_MASS } = placed;
      const nodes: number[] = [];
      for (let back = lengthOf(mass) + 20; back > 0; back -= 20) {
        nodes.push(
          Math.round(x - Math.cos(heading) * back),
          Math.round(y - Math.sin(heading) * back),
        );
      }
      return { ...base, aim: heading, mass, nodes, ...placed };
    }),
  } satisfies SnakeState;
}

const run = (state: SnakeState, ticks: number) => {
  let next = state;
  for (let i = 0; i < ticks; i++) next = { ...tickSnake(next, rng), items: [] };
  return next;
};
/** Mồi do sân tự rải thì bỏ, chỉ giữ thứ bài test đặt vào. */
const eat = (state: SnakeState) => tickSnake(state, rng).snakes[0]!.mass;

describe("snake rules", () => {
  it("dies on the fence, drops food, and comes back smaller and safe", () => {
    const dead = tickSnake(arena({ x: 870, y: 0, heading: 0, mass: 400 }), rng);
    expect(dead.snakes[0]).toMatchObject({ mass: 120, respawnAt: dead.tick + RESPAWN_TICKS });
    expect(dead.events).toMatchObject([{ type: "death", seat: 0, by: null, mass: 400 }]);
    const dropped = dead.food.filter(({ value }) => value > 2);
    expect(dropped.reduce((sum, { value }) => sum + value, 0)).toBeGreaterThan(200);
    const back = run(dead, RESPAWN_TICKS);
    expect(back.snakes[0]!.respawnAt).toBeNull();
    expect(back.snakes[0]!.until.ghost).toBeGreaterThan(back.tick);
  });

  it("kills the snake whose head hits a body and credits the other", () => {
    const next = run(arena({ x: 0, y: 60, heading: -Math.PI / 2 }, { x: 60, y: 0, heading: 0 }), 6);
    expect(next.snakes[0]!.respawnAt).not.toBeNull();
    expect(next.snakes[1]).toMatchObject({ respawnAt: null, kills: 1 });
  });

  it("lets the heavier snake survive a head-on crash, and neither if equal", () => {
    const meet = (mass: number) =>
      run(arena({ x: -40, y: 0, heading: 0, mass }, { x: 40, y: 0, heading: Math.PI }), 4).snakes;
    expect(meet(200).map(({ respawnAt }) => respawnAt === null)).toEqual([true, false]);
    expect(meet(START_MASS).map(({ respawnAt }) => respawnAt === null)).toEqual([false, false]);
  });

  it("passes through others as a ghost and gets time to leave when it ends", () => {
    const start = arena(
      { x: 0, y: 60, heading: -Math.PI / 2 },
      { x: 60, y: 0, heading: 0, mass: 90 },
    );
    const until = { magnet: 0, ghost: 7, feast: 0 };
    const ghost = { ...start, snakes: start.snakes.with(0, { ...start.snakes[0]!, until }) };
    expect(run(ghost, 20).snakes[0]!.respawnAt).toBeNull();
  });

  it("grows by eating, doubles with the feast and reaches further with the magnet", () => {
    const start = arena({ x: 0, y: 0, heading: 0 });
    const place = (x: number, until = { magnet: 0, ghost: 0, feast: 0 }) => ({
      ...start,
      food: [{ x, y: 0, value: 5, color: 0 }],
      snakes: start.snakes.with(0, { ...start.snakes[0]!, until }),
    });
    expect(eat(place(20))).toBe(START_MASS + 5);
    expect(eat(place(20, { magnet: 0, ghost: 0, feast: 99 }))).toBe(START_MASS + 10);
    expect(eat(place(110))).toBe(START_MASS);
    expect(eat(place(110, { magnet: 99, ghost: 0, feast: 0 }))).toBe(START_MASS + 5);
  });

  it("boosts faster at the cost of mass, and not when too small", () => {
    const travel = (mass: number, boost: boolean) =>
      run(arena({ x: -300, y: 0, heading: 0, mass, boost }), 20).snakes[0]!;
    const [slow, fast] = [travel(100, false), travel(100, true)];
    expect(fast.x - slow.x).toBeGreaterThan(100);
    expect(travel(10, true).x).toBeCloseTo(travel(10, false).x, 0);
    const spent = arena({ x: 0, y: 0, heading: 0, mass: 100, boost: true });
    expect(tickSnake({ ...spent, tick: 3 }, rng).snakes[0]!.mass).toBeLessThan(100);
  });

  it("never turns or moves faster by sending more commands", () => {
    const start = arena({ x: 0, y: 0, heading: 0 });
    let flooded: SnakeState = start;
    for (let seq = 1; seq <= 30; seq++) {
      flooded = game.applyMove(flooded, 0, { seq, aim: 3, boost: false }, rng);
    }
    expect(flooded.snakes[0]!.queue.length).toBeLessThanOrEqual(6);
    const { x, y } = stepHead(start.snakes[0]!, { aim: 3, boost: false }, START_MASS);
    const next = tickSnake(flooded, rng);
    expect(next.snakes[0]).toMatchObject({ x, y });
    expect(game.applyMove(next, 0, { seq: 1, aim: 0, boost: false }, rng)).toBe(next);
  });

  it("ignores commands during the countdown and while dead", () => {
    const waiting = createSnakeState(2, 180, "meadow", 0, rng);
    const move = { seq: 1, aim: 0, boost: false };
    expect(game.applyMove(waiting, 0, move, rng)).toBe(waiting);
    expect(run(waiting, 60).snakes).toEqual(waiting.snakes);
    const alone = arena({ x: 0, y: 0, heading: 0 });
    expect(game.applyMove(alone, 1, move, rng)).toBe(alone);
  });

  it("shrinks the field near the end, ranks by mass, then by best mass", () => {
    const state = createSnakeState(4, 120, "candy", 0, rng);
    expect(radiusAt(state, 0)).toBe(state.fullRadius);
    expect(radiusAt(state, state.endAt)).toBe(Math.round(state.fullRadius / 2));
    const last = tickSnake({ ...arena({ x: 0, y: 0, heading: 0 }), endAt: 2 }, rng);
    expect(last.overAt).toBe(2);
    expect(game.result(last)?.places).toHaveLength(2);
    const ranked = [
      { mass: 50, peak: 80 },
      { mass: 90, peak: 90 },
      { mass: 50, peak: 60 },
      { mass: 50, peak: 80 },
    ];
    expect(placesOf(ranked)).toEqual([2, 1, 4, 2]);
  });
});

describe("snake matches", () => {
  const play = (levels: BotLevel[], seed: number, check?: (state: SnakeState) => void) => {
    const random = seededRng(seed);
    let state = game.createState({
      playerCount: levels.length,
      options: { seconds: 120, field: "night" },
      startSeat: seed % levels.length,
      rng: random,
    });
    while (!state.places) {
      for (const seat of game.realtime!.idleSeats(state)) {
        const move = game.chooseMove({ state, seat, level: levels[seat]!, rng: random });
        state = game.applyMove(state, seat, move, random);
      }
      state = game.realtime!.tick(state, random);
      check?.(state);
    }
    return state;
  };

  it("packs every frame small and reads back the same field", () => {
    play(Array<BotLevel>(8).fill("medium"), 3, (state) => {
      if (state.tick % 40 !== 0) return;
      const view = packSnakes(state);
      expect(JSON.stringify(view).length).toBeLessThan(8_000);
      expect(view.snakes[0]).not.toHaveProperty("queue");
      state.snakes.forEach(({ nodes }, seat) => {
        const trail = readTrail(view.snakes[seat]!).map((node) => node + 0);
        const pairs = Array.from({ length: trail.length / 2 }, (_, i) =>
          trail.slice(i * 2, i * 2 + 2),
        );
        expect(pairs.reverse().flat()).toEqual(nodes.map((node) => node + 0));
      });
      const food = readFood(view.food);
      const spot = ({ x, y, value, color }: Food) => `${x} ${y} ${value} ${color}`;
      expect(new Set([...food.values()].map(spot))).toEqual(new Set(state.food.map(spot)));
    });
  });

  it("makes stronger bots win more", () => {
    const levels: BotLevel[] = ["easy", "hard", "easy", "hard"];
    let hard = 0;
    for (let seed = 0; seed < 10; seed++) {
      const { places } = play(levels, seed);
      if (places![1] === 1 || places![3] === 1) hard++;
    }
    expect(hard).toBeGreaterThanOrEqual(8);
  });
});
