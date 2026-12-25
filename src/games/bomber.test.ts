import { describe, expect, it } from "vitest";
import { Predictor } from "@/components/games/boards/bomber/predictor";
import { ARENA_IDS, CELLS, COLS, FALL_ORDER, cellAt, layoutOf } from "./bomber/arenas";
import { bomber, viewBomber } from "./bomber/game";
import {
  BURN_TICKS,
  FUSE_TICKS,
  SHRINK_TICKS,
  UNIT,
  cellOf,
  createBomberState,
  enqueue,
  fallTick,
  hurryBomber,
  placesOf,
  tickBomber,
  type BomberState,
  type Dir,
  type Fighter,
} from "./bomber/logic";
import { seededRng } from "./rng";

const [UP, RIGHT, DOWN, LEFT] = [0, 1, 2, 3] as const;
/** Không thùng nào cho đồ, không ô nào ngẫu nhiên có thùng. */
const noLuck = () => 0.999;

/** Sân cỏ không thùng, đã qua đếm ngược. */
function arena(playerCount = 2, patch: Partial<BomberState> = {}): BomberState {
  return { ...createBomberState(playerCount, "garden", 0, noLuck), tick: 0, ...patch };
}
function withPlayer(state: BomberState, seat: number, patch: Partial<Fighter>): BomberState {
  const players = state.players.map((p, index) => (index === seat ? { ...p, ...patch } : p));
  return { ...state, players };
}
const at = (col: number, row: number) => ({ x: col * UNIT, y: row * UNIT });
const withCrates = (state: BomberState, ...cells: number[]) => ({
  ...state,
  grid: [...state.grid].map((tile, cell) => (cells.includes(cell) ? "x" : tile)).join(""),
});

let seq = 0;
function run(state: BomberState, ticks: number, dir: Dir | null = null, bomb = false, seat = 0) {
  let next = state;
  for (let i = 0; i < ticks; i++) {
    if (dir !== null || (bomb && i === 0)) {
      next = enqueue(next, seat, { seq: ++seq, dir, bomb: bomb && i === 0, ticks: 1 });
    }
    next = tickBomber(next, noLuck);
  }
  return next;
}
const spotOf = ({ players }: BomberState, seat = 0) => ({
  x: players[seat]!.x,
  y: players[seat]!.y,
});

describe("bomber: moving", () => {
  it("stays put during the countdown", () => {
    const start = createBomberState(2, "garden", 0, noLuck);
    expect(spotOf(run(start, 30, RIGHT))).toEqual(at(0, 0));
  });

  it("walks 20 units a tick and stops at the edge", () => {
    expect(spotOf(run(arena(), 5, RIGHT))).toEqual(at(1, 0));
    expect(spotOf(run(arena(), 5, LEFT))).toEqual(at(0, 0));
  });

  it("slides around a pillar instead of getting stuck", () => {
    // Cột 1 hàng 1 là tường: đứng lệch về cột 2 mà bấm xuống thì tự lách sang cột 2.
    const state = withPlayer(arena(), 0, { x: 140, y: 0 });
    const { x, y } = spotOf(run(state, 8, DOWN));
    expect(x).toBe(2 * UNIT);
    expect(y).toBeGreaterThan(0);
  });

  it("runs no faster when commands are sent in bulk", () => {
    let state = arena();
    for (let i = 0; i < 50; i++)
      state = enqueue(state, 0, { seq: i, dir: RIGHT, bomb: false, ticks: 1 });
    for (let i = 0; i < 5; i++) state = tickBomber(state, noLuck);
    expect(state.players[0]!.x).toBeLessThanOrEqual(5 * 2 * 20);
  });
});

describe("bomber: bombs", () => {
  it("lets the owner step off a bomb but not back onto it", () => {
    let state = run(arena(), 1, null, true);
    expect(state.bombs).toHaveLength(1);
    state = run(state, 5, RIGHT);
    expect(spotOf(state)).toEqual(at(1, 0));
    expect(spotOf(run(state, 5, LEFT))).toEqual(at(1, 0));
  });

  it("explodes on time, breaks the first crate only and stops at walls", () => {
    const base = withCrates(arena(), cellAt(2, 0), cellAt(3, 0));
    let state = run(withPlayer(base, 0, { fire: 5 }), 1, null, true);
    state = withPlayer(state, 0, at(6, 6));
    state = run(state, FUSE_TICKS);
    expect(state.blasts[0]?.arms).toEqual([0, 2, 5, 0]);
    expect(state.grid[cellAt(2, 0)]).toBe(".");
    expect(state.grid[cellAt(3, 0)]).toBe("x");
    expect(run(state, BURN_TICKS).blasts).toEqual([]);
  });

  it("sets off other bombs in the fire", () => {
    let state = withPlayer(arena(), 0, { bombs: 2, fire: 3 });
    state = run(state, 1, null, true);
    state = run(withPlayer(state, 0, at(2, 0)), 20);
    state = run(state, 1, null, true);
    state = run(withPlayer(state, 0, at(6, 6)), 32);
    expect(state.bombs).toEqual([]);
    expect(state.blasts).toHaveLength(2);
  });

  it("only places as many bombs as the player carries", () => {
    const state = run(arena(), 1, null, true);
    expect(run(withPlayer(state, 0, at(4, 0)), 1, null, true).bombs).toHaveLength(1);
  });

  it("kicks a bomb until something stops it", () => {
    const base = withPlayer(arena(), 1, at(5, 0));
    const bomb = { id: 9, owner: 1, ...at(1, 0), slide: null, fire: 2, boomAt: 900 };
    const kicked = run(withPlayer({ ...base, bombs: [bomb] }, 0, { kick: true }), 20, RIGHT);
    expect(cellOf(kicked.bombs[0]!)).toBe(cellAt(4, 0));
    expect(kicked.bombs[0]!.slide).toBeNull();
    const pushed = run({ ...base, bombs: [bomb] }, 20, RIGHT);
    expect(cellOf(pushed.bombs[0]!)).toBe(cellAt(1, 0));
  });
});

describe("bomber: living and dying", () => {
  it("collects items, up to the limit", () => {
    const items = [{ cell: cellAt(1, 0), kind: "fire" as const, at: 0 }];
    expect(run(arena(2, { items }), 5, RIGHT).players[0]!.fire).toBe(3);
    const full = withPlayer(arena(2, { items }), 0, { fire: 7 });
    expect(run(full, 5, RIGHT).players[0]!.fire).toBe(7);
  });

  it("ends the game and credits the killer", () => {
    const base = withPlayer(arena(), 1, at(1, 0));
    let state = run(base, 1, null, true);
    state = run(withPlayer(state, 0, at(6, 6)), FUSE_TICKS);
    expect(state.players[1]).toMatchObject({ alive: false, killer: 0 });
    expect(state.players[0]!.kills).toBe(1);
    expect(bomber.result(state)).toEqual({ places: [1, 2] });
  });

  it("lets a shield take one hit", () => {
    const base = withPlayer(arena(), 1, { ...at(1, 0), shield: true });
    let state = run(base, 1, null, true);
    state = run(withPlayer(state, 0, at(6, 6)), FUSE_TICKS + BURN_TICKS);
    expect(state.players[1]).toMatchObject({ alive: true, shield: false });
  });

  it("calls it a draw when the last two fall together", () => {
    let state = run(withPlayer(arena(), 1, at(1, 0)), 1, null, true);
    state = run(state, FUSE_TICKS);
    expect(placesOf(state)).toEqual([1, 1]);
  });

  it("drops the loot of a dead player back into the arena", () => {
    let state = withPlayer(arena(3), 1, { ...at(1, 0), speed: 2, kick: true });
    state = run(state, 1, null, true);
    state = tickBomber(run(withPlayer(state, 0, at(6, 6)), FUSE_TICKS - 1), seededRng(1));
    expect(state.items.map(({ kind }) => kind).sort()).toEqual(["kick", "speed", "speed"]);
  });
});

describe("bomber: shrinking arena", () => {
  it.each(ARENA_IDS)("%s: buries every open cell exactly once", (id) => {
    const open = [...layoutOf(id)].filter((tile) => tile === ".").length;
    expect(new Set(FALL_ORDER[id]).size).toBe(open);
    const ticks = FALL_ORDER[id].map((cell) => fallTick({ arena: id, shrinkAt: 0 }, cell));
    expect(new Set(ticks).size).toBe(open);
  });

  it("crushes whoever stands under the rock", () => {
    const state = run(arena(2, { tick: SHRINK_TICKS - 1 }), 1);
    expect(state.grid[0]).toBe("#");
    expect(state.players[0]).toMatchObject({ alive: false, killer: null });
  });

  it("starts early once only bots are left", () => {
    expect(hurryBomber(arena()).shrinkAt).toBeLessThan(SHRINK_TICKS);
    const late = arena(2, { tick: SHRINK_TICKS + 10 });
    expect(hurryBomber(late)).toBe(late);
  });
});

describe("bomber: prediction in the browser", () => {
  it("matches the server exactly, with network delay and corners", () => {
    const LAG = 3;
    let server = withPlayer(arena(), 0, { speed: 2 });
    const predictor = new Predictor(0);
    const frames = [viewBomber(server)];
    const sent: { due: number; move: Parameters<typeof enqueue>[2] }[] = [];
    predictor.receive(frames[0]!);
    const route: (Dir | null)[] = [RIGHT, RIGHT, DOWN, DOWN, RIGHT, UP, null, LEFT];
    for (let tick = 0; tick < 240; tick++) {
      const view = frames[Math.max(0, frames.length - 1 - LAG)]!;
      predictor.receive(view);
      const move = predictor.step(route[Math.floor(tick / 9) % route.length]!, false, view);
      if (move) sent.push({ due: tick + LAG, move });
      while (sent[0] && sent[0].due <= tick) server = enqueue(server, 0, sent.shift()!.move);
      server = tickBomber(server, noLuck);
      frames.push(viewBomber(server));
    }
    const guess = predictor.position(1, 0);
    // Để server chạy nốt các lệnh còn trên đường.
    for (const { move } of sent) server = tickBomber(enqueue(server, 0, move), noLuck);
    for (let i = 0; i < 5; i++) server = tickBomber(server, noLuck);
    expect(spotOf(server)).not.toEqual(at(0, 0));
    expect(guess).toEqual(spotOf(server));
  });

  it("shows a new bomb at once and blocks the way back", () => {
    const view = viewBomber(arena());
    const predictor = new Predictor(0);
    predictor.receive(view);
    predictor.step(null, true, view);
    expect(predictor.newBombs).toEqual([0]);
    for (let i = 0; i < 5; i++) predictor.step(RIGHT, false, view);
    for (let i = 0; i < 5; i++) predictor.step(LEFT, false, view);
    expect(predictor.position(1, 0)).toEqual(at(1, 0));
  });
});

describe("bomber: bots", () => {
  it.each(ARENA_IDS)("%s: play whole games without leaving the arena", (id) => {
    for (let seed = 1; seed <= 4; seed++) {
      const rng = seededRng(seed);
      let state = createBomberState(4, id, 0, rng);
      while (!bomber.result(state)) {
        for (const seat of bomber.realtime!.idleSeats(state)) {
          const move = bomber.chooseMove({ state, seat, level: "hard", rng });
          expect(bomber.moveSchema.safeParse(move).success).toBe(true);
          state = bomber.applyMove(state, seat, move, rng);
        }
        state = tickBomber(state, rng);
        for (const player of state.players) {
          const cell = cellOf(player);
          expect(cell >= 0 && cell < CELLS && player.x <= (COLS - 1) * UNIT).toBe(true);
          if (player.alive) expect(state.grid[cell]).toBe(".");
        }
      }
      expect(state.tick).toBeLessThan(SHRINK_TICKS + 1_500);
    }
  });
});
