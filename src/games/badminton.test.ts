import { describe, expect, it } from "vitest";
import { stepBody, type Body } from "./badminton/athlete";
import { HALF_LENGTH, NET_HEIGHT } from "./badminton/court";
import { badminton, viewBadminton } from "./badminton/game";
import {
  INTRO_TICKS,
  POINT_TICKS,
  SERVE_TICKS,
  createBadmintonState,
  enqueue,
  isMatchPoint,
  standFor,
  tickBadminton,
  winnerOf,
} from "./badminton/logic";
import type { BadmintonState, Button } from "./badminton/rally";
import { loft, pathOf, stepShuttle, strike, type Flight } from "./badminton/shuttle";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const at = (x: number, y: number, z = 0): Flight => ({ x, y, z, vx: 0, vy: 0, vz: 0 });
const press = (state: BadmintonState, seat: number, shot: Button | null, x = 0, z = 0) =>
  enqueue(state, seat, { seq: state.seats[seat]!.ack + 1, x, z, shot });

function until(
  state: BadmintonState,
  check: (state: BadmintonState) => boolean,
  rng = seededRng(3),
): BadmintonState {
  let now = state;
  for (let i = 0; i < 400 && !check(now); i++) now = tickBadminton(now, rng);
  expect(check(now)).toBe(true);
  return now;
}
const inRally = (playerCount = 2) => {
  const start = until(
    createBadmintonState(playerCount, "arena", 11, 0),
    (s) => s.stage === "serve",
  );
  return until(start, (s) => s.stage === "rally");
};
/** Đặt cầu ngay trước mặt người chơi, đang rơi xuống. */
const feed = (state: BadmintonState, seat: number, height: number): BadmintonState => {
  const { x, z } = state.players[seat]!;
  const team = (seat % 2) as 0 | 1;
  return { ...state, turn: team, shuttle: { ...at(x, height, z), vy: -3 } };
};

describe("đường bay của cầu", () => {
  it("slows a smash down much faster than a ball would", () => {
    let flight = { ...at(-5, 2.6), vx: 34 };
    for (let i = 0; i < 6; i++) flight = stepShuttle(flight).flight;
    expect(flight.vx).toBeLessThan(15);
  });

  it("lands lofted shots where they were aimed, over the net", () => {
    const from = at(-5.5, 2.3, 1);
    for (const to of [
      { x: 6, z: -2 },
      { x: 1.8, z: 1.5 },
    ]) {
      const path = pathOf(loft(from, to, to.x > 4 ? 0.82 : 0.1));
      const end = path.at(-1)!;
      expect(Math.hypot(end.x - to.x, end.z - to.z)).toBeLessThan(0.3);
      const crossing = path.find(({ x }) => x > 0)!;
      expect(crossing.y).toBeGreaterThan(NET_HEIGHT);
    }
  });

  it("aims a smash down into the court without touching the net", () => {
    const end = pathOf(strike(at(-4.5, 2.7), { x: 4.9, z: 2 }, 34)).at(-1)!;
    expect(end.x).toBeGreaterThan(3.5);
    expect(end.x).toBeLessThan(HALF_LENGTH);
  });

  it("drops a low shot into the net on the hitter's side", () => {
    const path = pathOf({ ...at(-1, 1), vx: 9 });
    expect(path.at(-1)!.x).toBeLessThan(0);
  });
});

describe("người chơi", () => {
  it("cannot cross the net or run far behind the court", () => {
    let body: Body = { x: -3, z: 0, vx: 0, vz: 0, act: "ready", left: 0 };
    for (let i = 0; i < 60; i++) body = stepBody(body, { x: 1, z: 0 }, 0);
    expect(body.x).toBeLessThan(-0.4);
    for (let i = 0; i < 90; i++) body = stepBody(body, { x: -1, z: 0 }, 0);
    expect(body.x).toBeGreaterThan(-HALF_LENGTH - 1.5);
  });

  it("walks to the shuttle by itself when the stick is released", () => {
    let state = inRally();
    state = { ...state, turn: 0, shuttle: loft(at(5, 1), { x: -5.5, z: 2 }, 0.9) };
    const before = state.players[0]!;
    for (let i = 0; i < 12; i++) state = tickBadminton(press(state, 0, null), seededRng(1));
    expect(state.players[0]!.z).toBeGreaterThan(before.z);
    expect(state.players[0]!.x).toBeLessThan(before.x);
  });
});

describe("giao cầu và đánh cầu", () => {
  it("waits for the server, then serves by itself when time runs out", () => {
    const state = until(createBadmintonState(2, "arena", 11, 1), (s) => s.stage === "serve");
    expect(state.tick).toBe(INTRO_TICKS);
    expect(state.server).toBe(1);
    const served = until(state, (s) => s.stage === "rally");
    expect(served.tick - state.tick).toBe(SERVE_TICKS);
    expect(served.turn).toBe(0);
  });

  it("serves diagonally into the receiver's box", () => {
    for (const shot of ["drop", "clear", "smash"] as const) {
      let state = until(createBadmintonState(2, "arena", 11, 0), (s) => s.stage === "serve");
      const from = state.players[0]!.z;
      for (let i = 0; i < 20; i++) state = tickBadminton(press(state, 0, shot), seededRng(i));
      expect(state.stage).toBe("rally");
      const end = pathOf(state.shuttle).at(-1)!;
      expect(end.x).toBeGreaterThan(1.9);
      expect(end.x).toBeLessThan(HALF_LENGTH);
      expect(Math.sign(end.z)).toBe(-Math.sign(from));
    }
  });

  it.each([
    [2.7, "smash", "smash"],
    [2.3, "clear", "clear"],
    [2.3, "drop", "drop"],
    [1.4, "smash", "drive"],
    [1.2, "clear", "lift"],
    [0.8, "drop", "net"],
  ] as const)("turns a shuttle at %s m and the %s button into a %s", (height, shot, stroke) => {
    const state = tickBadminton(press(feed(inRally(), 0, height), 0, shot), seededRng(4));
    expect(state.last?.stroke).toBe(stroke);
    expect(state.turn).toBe(1);
    expect(state.shuttle.vx).toBeGreaterThan(0);
  });

  it("sends the shuttle to the side the stick points at", () => {
    const land = (z: number) => {
      const state = tickBadminton(press(feed(inRally(), 0, 2.3), 0, "clear", 0, z), seededRng(4));
      return pathOf(state.shuttle).at(-1)!.z;
    };
    expect(land(-1)).toBeLessThan(-1);
    expect(land(1)).toBeGreaterThan(1);
  });

  it("turns the next smash into a thunder smash when the bar is full", () => {
    const state = { ...feed(inRally(), 0, 2.4), fever: [100, 0] as [number, number] };
    const after = tickBadminton(press(state, 0, "smash"), seededRng(4));
    expect(after.last?.stroke).toBe("thunder");
    expect(after.fever[0]).toBe(0);
  });

  it("punishes a swing at thin air", () => {
    let state = inRally();
    state = { ...state, turn: 0, shuttle: loft(at(5, 1), { x: -1, z: 0 }, 1.2) };
    state = press(state, 0, "smash");
    const after = until(state, (s) => s.events.some(({ type }) => type === "whiff"));
    expect(after.players[0]!.act).toBe("whiff");
  });
});

describe("tính điểm", () => {
  const settleAt = (x: number, z: number, hitter: number) => {
    const state = inRally();
    return tickBadminton(
      {
        ...state,
        turn: hitter === 0 ? 1 : 0,
        last: { player: hitter, stroke: "clear", at: state.tick },
        shuttle: { ...at(x, 0.05, z), vy: -5 },
      },
      seededRng(1),
    );
  };

  it("gives the point to the hitter when it lands in, to the other side when out", () => {
    expect(settleAt(6, 1, 0).score).toEqual([1, 0]);
    const out = settleAt(7.2, 1, 0);
    expect(out.score).toEqual([0, 1]);
    expect(out.verdict?.reason).toBe("out");
    expect(out.server).toBe(1);
  });

  it("uses the wider court for doubles", () => {
    expect(settleAt(5, 2.8, 0).verdict?.reason).toBe("out");
    const state = createBadmintonState(4, "park", 11, 0);
    expect(state.isDoubles).toBe(true);
    expect(state.players).toHaveLength(4);
  });

  it("needs a two point lead, up to a cap", () => {
    const winner = (one: number, two: number) => winnerOf({ score: [one, two], target: 11 });
    expect(winner(11, 9)).toBe(0);
    expect(winner(11, 10)).toBeNull();
    expect(winner(12, 14)).toBe(1);
    expect(winner(15, 14)).toBe(0);
    expect(isMatchPoint({ score: [10, 3], target: 11 })).toBe(true);
    expect(isMatchPoint({ score: [9, 9], target: 11 })).toBe(false);
  });

  it("walks everybody to the next serve positions", () => {
    let state = settleAt(6, 1, 0);
    for (let i = 0; i < POINT_TICKS; i++) state = tickBadminton(state, seededRng(1));
    expect(state.stage).toBe("serve");
    const { x, z } = standFor(state, 0);
    expect(state.players[0]).toMatchObject({ x, z });
  });
});

describe("máy chơi", () => {
  const play = (levels: BotLevel[], seed: number): BadmintonState => {
    const rng = seededRng(seed);
    const options = { venue: "arena", points: 5 } as const;
    let state = badminton.createState({
      playerCount: levels.length,
      options,
      startSeat: seed % 2,
      rng,
    });
    for (let i = 0; i < 20_000 && !badminton.result(state); i++) {
      for (const seat of badminton.realtime!.idleSeats(state)) {
        const move = badminton.chooseMove({ state, seat, level: levels[seat]!, rng });
        expect(badminton.moveSchema.safeParse(move).success).toBe(true);
        state = badminton.applyMove(state, seat, move, rng);
      }
      state = badminton.realtime!.tick(state, rng);
    }
    return state;
  };

  it("finishes singles, doubles and a three player match with a stand-in partner", () => {
    for (const count of [2, 3, 4]) {
      const state = play(
        Array.from({ length: count }, () => "medium" as const),
        count,
      );
      expect(state.places).toHaveLength(count);
      expect(Math.max(...state.score)).toBeGreaterThanOrEqual(5);
    }
  });

  it("makes the hard bot beat the easy one", () => {
    for (let seed = 1; seed <= 4; seed++)
      expect(play(["easy", "hard"], seed).places).toEqual([2, 1]);
  });

  it("keeps command queues out of what players see", () => {
    const view = viewBadminton(inRally());
    expect(view.seats[0]).toEqual({ ack: 0 });
    expect(view).not.toHaveProperty("nextEventId");
  });
});
