import { describe, expect, it } from "vitest";
import { isInGoal, stepBall, type Ball } from "./football/ball";
import { football } from "./football/game";
import { createFootballState, enqueue, hurryFootball, tickFootball } from "./football/logic";
import {
  IDLE,
  keeperOf,
  teamOf,
  teamOfSeat,
  type Buttons,
  type FootballState,
} from "./football/match";
import { GOAL, HALF_LENGTH, HALF_WIDTH, SURFACES } from "./football/pitch";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const REST: Ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, curl: 0 };

/** Bóng đã lăn, hai ghế: 0 đội đỏ (đánh sang +x), 1 đội xanh. */
function kickedOff(playerCount = 2): FootballState {
  let state = createFootballState(playerCount, "stadium", 2, 0);
  while (state.stage !== "play") state = tickFootball(state, seededRng(1));
  return state;
}

/** Dọn mọi người ra góc xa để thử riêng một tình huống. */
function cleared(playerCount = 2): FootballState {
  const state = kickedOff(playerCount);
  state.runners = state.runners.map((runner, index) => ({
    ...runner,
    x: teamOf(index) === 0 ? -20 : 20,
    z: -12 + (index % 5) * 0.8,
  }));
  Object.assign(state.ball, { owner: null, last: null, x: 0, z: 0 });
  return state;
}

let seq = 1;
function press(state: FootballState, seat: number, buttons: Partial<Buttons>, ticks = 1) {
  for (let i = 0; i < ticks; i++) {
    state = tickFootball(enqueue(state, seat, { ...IDLE, ...buttons, seq: seq++ }), seededRng(seq));
  }
  return state;
}

function runUntil(state: FootballState, isDone: (state: FootballState) => boolean, limit = 200) {
  const rng = seededRng(5);
  for (let i = 0; i < limit && !isDone(state); i++) state = tickFootball(state, rng);
  return state;
}

describe("football ball", () => {
  const fly = (ball: Ball, ticks: number) => {
    const knocks: string[] = [];
    for (let i = 0; i < ticks; i++) {
      const step = stepBall(ball, SURFACES.stadium);
      ball = step.ball;
      if (step.knock) knocks.push(step.knock);
    }
    return { ball, knocks };
  };

  it("goes in between the posts and stays in the net", () => {
    const { ball } = fly({ ...REST, x: 15, vx: 25, vy: 1 }, 30);
    expect(isInGoal(ball)).toBe(true);
    expect(ball.x).toBeLessThanOrEqual(HALF_LENGTH + GOAL.depth);
  });

  it("bounces off the post, the bar and the boards", () => {
    const post = fly({ ...REST, x: 15, z: GOAL.half, vx: 25 }, 12);
    expect(post.knocks).toContain("post");
    expect(isInGoal(post.ball)).toBe(false);
    const bar = fly({ ...REST, x: 21, y: GOAL.height - 0.25, vx: 20, vy: 0.3 }, 6);
    expect(bar.knocks).toContain("post");
    const wall = fly({ ...REST, z: 10, vz: 15 }, 10);
    expect(wall.knocks).toContain("wall");
    expect(Math.abs(wall.ball.z)).toBeLessThan(HALF_WIDTH);
  });

  it("bends with spin and rolls to a stop, slower on grass than on sand", () => {
    expect(fly({ ...REST, vx: 20, vy: 4, curl: 8 }, 10).ball.z).toBeGreaterThan(0.5);
    const roll = (pitch: "street" | "beach") => {
      let ball: Ball = { ...REST, vx: 8 };
      for (let i = 0; i < 200; i++) ball = stepBall(ball, SURFACES[pitch]).ball;
      expect(ball.vx).toBe(0);
      return ball.x;
    };
    expect(roll("street")).toBeGreaterThan(roll("beach") * 1.5);
  });
});

describe("football match", () => {
  it("puts even seats against odd seats and starts with the ball at a player's feet", () => {
    const state = kickedOff(4);
    expect(state.seats.map(({ runner }) => teamOf(runner))).toEqual([0, 1, 0, 1]);
    expect(state.runners[state.ball.owner!]!.seat).toBe(0);
    const { seats } = createFootballState(8, "street", 3, 1);
    expect(new Set(seats.map(({ runner }) => runner)).size).toBe(8);
  });

  it("passes to the teammate in the pressed direction and hands over control", () => {
    let state = cleared();
    const me = state.seats[0]!.runner;
    Object.assign(state.runners[me]!, { x: 0, z: 0 });
    Object.assign(state.runners[2]!, { x: 8, z: 0, seat: null });
    Object.assign(state.ball, { owner: me, last: me });
    state = press(state, 0, { x: 1, pass: true });
    state = press(state, 0, { x: 1 });
    expect(state.ball.passTo).toBe(2);
    expect(state.seats[0]!.runner).toBe(2);
    state = runUntil(state, ({ ball }) => ball.owner !== null, 40);
    expect(state.ball.owner).toBe(2);
  });

  it("shoots harder the longer the button is held", () => {
    const shotSpeed = (held: number) => {
      let state = cleared();
      const me = state.seats[0]!.runner;
      Object.assign(state.runners[me]!, { x: 4, z: 6 });
      Object.assign(state.ball, { owner: me, last: me });
      state = press(state, 0, { x: 1, shoot: true }, held);
      state = press(state, 0, { x: 1 });
      expect(state.shots[0]).toBe(1);
      return Math.hypot(state.ball.vx, state.ball.vz);
    };
    expect(shotSpeed(12)).toBeGreaterThan(shotSpeed(3) + 5);
  });

  it("scores, credits the scorer and gives the kickoff to the other side", () => {
    let state = cleared();
    const me = state.seats[0]!.runner;
    Object.assign(state.runners[keeperOf(1)]!, { x: 0, z: 12 });
    Object.assign(state.runners[me]!, { x: 17, z: 0 });
    Object.assign(state.ball, { owner: me, last: me });
    state = press(state, 0, { x: 1, shoot: true }, 6);
    state = press(state, 0, { x: 1 });
    state = runUntil(state, ({ stage }) => stage === "goal", 40);
    expect(state.score).toEqual([1, 0]);
    expect(state.goals[0]).toMatchObject({ team: 0, runner: me, seat: 0, isOwn: false });
    state = runUntil(state, ({ stage }) => stage === "kickoff", 200);
    expect(teamOf(state.ball.owner!)).toBe(1);
    expect(state.runners[state.ball.owner!]!.seat).toBe(1);
  });

  it("wins the ball with a slide and switches player with the pass button", () => {
    let state = cleared();
    const [me, rival] = state.seats.map(({ runner }) => runner) as [number, number];
    Object.assign(state.runners[me]!, { x: 0, z: 0 });
    Object.assign(state.runners[rival]!, { x: 2.4, z: 0, heading: Math.PI });
    Object.assign(state.ball, { owner: rival, last: rival, x: 1.8 });
    const slid = press(press(state, 0, { x: 1, shoot: true }), 0, { x: 1 }, 5);
    expect(slid.ball.owner).not.toBe(rival);
    expect(slid.runners[rival]!.act).toBe("down");

    Object.assign(state.runners[3]!, { x: 3, z: 1, seat: null });
    Object.assign(state.runners[me]!, { x: -15 });
    state = press(state, 0, { pass: true });
    expect(state.seats[0]!.runner).toBe(3);
  });

  it("turns a strong shot into a fire shot once the meter is full", () => {
    let state = cleared();
    const me = state.seats[0]!.runner;
    state.fever = [100, 0];
    Object.assign(state.runners[me]!, { x: 5, z: 0 });
    Object.assign(state.ball, { owner: me, last: me });
    state = press(state, 0, { x: 1, shoot: true }, 12);
    state = press(state, 0, { x: 1 });
    expect(state.ball.isFire).toBe(true);
    expect(state.fever[0]).toBeLessThan(20);
  });

  it("adds golden-goal time when level, then calls a draw", () => {
    let state = cleared();
    state.clock = 1;
    state = tickFootball(state, seededRng(1));
    expect(state.isGolden).toBe(true);
    state.clock = 1;
    state.score = [0, 0];
    state = tickFootball(state, seededRng(1));
    expect(state.places).toEqual([1, 1]);
  });

  it("ranks the whole winning side first", () => {
    const state = kickedOff(5);
    state.score = [0, 2];
    expect(hurryFootball(state).places).toEqual([3, 1, 3, 1, 3]);
    expect(teamOfSeat(3)).toBe(1);
  });

  it("never sends queued commands to the browser", () => {
    const state = enqueue(kickedOff(), 0, { ...IDLE, seq: 1 });
    expect(JSON.stringify(football.viewFor(state, 1))).not.toContain("queue");
  });
});

describe("football bots", () => {
  it("score a lively number of goals and hard beats easy", { timeout: 30_000 }, () => {
    const total = [0, 0];
    const levels: BotLevel[] = ["hard", "easy"];
    for (let game = 1; game <= 4; game++) {
      const rng = seededRng(game);
      let state = createFootballState(2, "stadium", 2, game % 2);
      while (!state.places) {
        for (const seat of football.realtime!.idleSeats(state)) {
          const move = football.chooseMove({ state, seat, level: levels[seat]!, rng });
          state = football.applyMove(state, seat, move, rng);
        }
        state = tickFootball(state, rng);
      }
      total[0]! += state.score[0];
      total[1]! += state.score[1];
    }
    expect(total[0]).toBeGreaterThan(total[1]! + 3);
    expect(total[0]! + total[1]!).toBeLessThan(60);
  });
});
