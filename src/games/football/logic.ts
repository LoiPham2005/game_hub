import type { Rng } from "../types";
import { isInGoal, speedOf, stepBall } from "./ball";
import { SLIDE_TICKS, stepBody, type Stick } from "./body";
import { SKILLS, think } from "./brain";
import { LOB_HOLD, pass, shoot } from "./kicks";
import { tendGoal } from "./keeper";
import {
  IDLE,
  SQUAD,
  distance,
  heat,
  isKeeper,
  meetBall,
  note,
  slotOf,
  teamOf,
  teamOfSeat,
  wobble,
  type Buttons,
  type FootballMove,
  type FootballState,
  type MatchBall,
  type Runner,
  type SeatPlay,
} from "./match";
import {
  HALF_LENGTH,
  HALF_WIDTH,
  SURFACES,
  TICK_MS,
  attackOf,
  clamp,
  rivalOf,
  type PitchId,
  type Team,
} from "./pitch";

const seconds = (value: number) => Math.round((value * 1000) / TICK_MS);
export const INTRO_TICKS = seconds(4.5);
export const KICKOFF_TICKS = seconds(1.6);
/** Ăn mừng rồi chiếu lại bàn thắng. */
export const CHEER_TICKS = seconds(2.6);
export const REPLAY_TICKS = seconds(4.2);
const GOLDEN_TICKS = seconds(60);
const EVENT_LIFE = seconds(2);
/** Bóng đang bay vào gôn lúc hết giờ thì chờ nốt. */
const BUZZER_TICKS = seconds(1.5);

const QUEUE_MAX = 8;
const STEPS_PER_TICK = 3;
const CREDIT_MAX = 4;
const PATIENCE = 5;
const READY_TICKS = 10;
const SLIDE_COST = 22;
const STEAL_TICKS = 5;
/** Bóng nằm trước mũi giày chừng này mét. */
export const DRIBBLE_REACH = 0.62;

/** Chỗ đứng giao bóng trên phần sân nhà, tính theo chiều tấn công. */
const LINE_UP = [
  [-HALF_LENGTH + 0.9, 0],
  [-13, 0],
  [-6.5, -6.5],
  [-6.5, 6.5],
  [-4, 1.5],
] as const;

function lineUp(kicksOff: Team, seats: SeatPlay[]): Runner[] {
  return Array.from({ length: SQUAD * 2 }, (_, index) => {
    const team = teamOf(index);
    const attack = attackOf(team);
    const isStarter = team === kicksOff && slotOf(index) === SQUAD - 1;
    const [x, z] = isStarter ? [-DRIBBLE_REACH, 0] : LINE_UP[slotOf(index)]!;
    const seat = seats.findIndex((play) => play.runner === index);
    return {
      x: x * attack,
      z: z * attack,
      vx: 0,
      vz: 0,
      heading: attack > 0 ? 0 : Math.PI,
      stamina: 100,
      isWinded: false,
      act: "run",
      left: 0,
      seat: seat < 0 ? null : seat,
      charge: 0,
      passing: 0,
      holdsShoot: false,
      holdsPass: false,
      ready: null,
      lock: 0,
    };
  });
}

const freshBall = (owner: number): MatchBall => ({
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  curl: 0,
  owner,
  last: owner,
  shooter: null,
  passer: null,
  passTo: null,
  isFire: false,
  kickedAt: 0,
  contest: 0,
});

/** Người chơi thứ mấy của đội thì đứng suất nào: tiền đạo trước, rồi hai biên, rồi hậu vệ. */
const START_SLOTS = [4, 2, 3, 1];

export function createFootballState(
  playerCount: number,
  pitch: PitchId,
  minutes: number,
  startSeat: number,
): FootballState {
  const kicksOff = teamOfSeat(startSeat);
  const seats: SeatPlay[] = Array.from({ length: playerCount }, (_, seat) => ({
    runner: teamOfSeat(seat) * SQUAD + START_SLOTS[Math.floor(seat / 2)]!,
    queue: [],
    credit: 0,
    missed: 0,
    ack: 0,
    held: IDLE,
  }));
  const length = seconds(minutes * 60);
  return {
    pitch,
    tick: 0,
    stage: "kickoff",
    since: 0,
    until: INTRO_TICKS,
    clock: length,
    length,
    isGolden: false,
    kicksOff,
    runners: lineUp(kicksOff, seats),
    ball: freshBall(kicksOff * SQUAD + SQUAD - 1),
    score: [0, 0],
    fever: [0, 0],
    shots: [0, 0],
    possession: [0, 0],
    goals: [],
    seats,
    events: [],
    nextEventId: 1,
    places: null,
  };
}

export function enqueue(state: FootballState, seat: number, move: FootballMove): FootballState {
  if (state.stage !== "play") return state;
  return {
    ...state,
    seats: state.seats.map((play, index) =>
      index === seat ? { ...play, queue: [...play.queue, move].slice(-QUEUE_MAX) } : play,
    ),
  };
}

export function tickFootball(previous: FootballState, rng: Rng): FootballState {
  const tick = previous.tick + 1;
  const state: FootballState = {
    ...previous,
    tick,
    runners: previous.runners.map((runner) => ({ ...runner })),
    ball: { ...previous.ball },
    score: [...previous.score],
    fever: [...previous.fever],
    shots: [...previous.shots],
    possession: [...previous.possession],
    goals: [...previous.goals],
    seats: previous.seats.map((play) => ({ ...play })),
    events: previous.events.filter((event) => tick - event.tick < EVENT_LIFE),
  };
  if (state.stage === "play") play(state, rng);
  else idle(state);
  return state;
}

/** Ngoài lúc bóng lăn: đứng chờ giao bóng, ăn mừng, chia tay khán giả. */
function idle(state: FootballState): void {
  const { runners, goals, ball } = state;
  for (const play of state.seats) {
    play.ack = play.queue.at(-1)?.seq ?? play.ack;
    Object.assign(play, { queue: [], credit: 0, missed: 0, held: IDLE });
  }
  if (state.stage === "goal") {
    const goal = goals.at(-1)!;
    Object.assign(ball, stepBall(ball, SURFACES[state.pitch]).ball);
    // Người ghi bàn chạy ra góc sân, cả đội đuổi theo ôm.
    const hero = goal.isOwn ? null : runners[goal.runner]!;
    const side = Math.sign(hero?.z ?? 1) || 1;
    const corner = { x: attackOf(goal.team) * (HALF_LENGTH - 3), z: side * (HALF_WIDTH - 2.5) };
    runners.forEach((runner, index) => {
      const isWinner = teamOf(index) === goal.team && !isKeeper(index);
      const spot = { x: corner.x - (index % 3) * 1.1, z: corner.z - side * (index % 2) * 1.3 };
      const target = !isWinner ? runner : runner === hero ? corner : spot;
      runners[index] = stepBody(runner, toward(runner, target, 0.95), false, SURFACES.stadium);
    });
  } else {
    runners.forEach((runner, index) => {
      runners[index] = stepBody(runner, IDLE, false, SURFACES.stadium);
    });
  }
  if (state.tick < state.until || state.stage === "over") return;
  if (state.stage === "goal") {
    if (state.isGolden) return finish(state);
    enter(state, "kickoff", KICKOFF_TICKS);
    state.runners = lineUp(state.kicksOff, state.seats);
    state.ball = freshBall(state.kicksOff * SQUAD + SQUAD - 1);
    const nearest = nearestSeat(state, state.ball.owner!);
    if (nearest !== null) takeControl(state, nearest, state.ball.owner!);
    return;
  }
  enter(state, "play", Infinity);
  note(state, "whistle");
}

function toward(from: { x: number; z: number }, to: { x: number; z: number }, pull: number): Stick {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const far = Math.hypot(dx, dz);
  if (far < 0.3) return { x: 0, z: 0, sprint: false };
  return { x: (dx / far) * pull, z: (dz / far) * pull, sprint: false };
}

function enter(state: FootballState, stage: FootballState["stage"], ticks: number): void {
  state.stage = stage;
  state.since = state.tick;
  state.until = ticks === Infinity ? 0 : state.tick + ticks;
}

// --- Bóng lăn -----------------------------------------------------------------------------

function play(state: FootballState, rng: Rng): void {
  const { runners, ball } = state;
  for (const runner of runners) if (runner.lock > 0) runner.lock -= 1;
  state.seats.forEach((_, seat) => drain(state, seat, rng));
  runners.forEach((runner, index) => {
    if (isKeeper(index)) tendGoal(state, index, rng);
    else if (runner.seat === null)
      control(state, index, think(state, index, SKILLS.mate, rng), rng);
  });
  separate(runners);
  slides(state, rng);
  if (ball.owner === null) fly(state, rng);
  if (state.stage !== "play") return;
  if (ball.owner !== null) {
    state.possession[teamOf(ball.owner)] += 1;
    carryBall(state);
    contest(state, rng);
  }
  runClock(state);
}

/** Chạy các lệnh đang chờ của một ghế. Lệnh tới dồn thì chạy bù có hạn mức. */
function drain(state: FootballState, seat: number, rng: Rng): void {
  const play = state.seats[seat]!;
  play.credit = Math.min(CREDIT_MAX, play.credit + 1);
  const steps = Math.min(play.queue.length, play.credit, STEPS_PER_TICK);
  const due = play.queue.slice(0, steps);
  play.queue = play.queue.slice(steps);
  play.credit -= steps;
  play.missed = steps > 0 ? 0 : play.missed + 1;
  for (const move of due) {
    play.held = move;
    play.ack = move.seq;
    control(state, play.runner, move, rng);
  }
  if (steps > 0) return;
  if (play.missed > PATIENCE) play.held = IDLE;
  // Đường truyền khựng một nhịp: cứ chạy tiếp theo lệnh cũ, đừng đứng sững.
  if (play.missed > PATIENCE) control(state, play.runner, IDLE, rng);
}

/** Cầu thủ đang chờ đường chuyền thì tự chạy tới đón, cần gạt chỉ chỉnh thêm. */
export function guided(runner: Runner, index: number, ball: MatchBall, stick: Stick): Stick {
  if (ball.owner !== null || ball.passTo !== index) return stick;
  const meet = meetBall(runner, ball, 6.5);
  const run = toward(runner, meet, 1);
  return { x: run.x * 0.8 + stick.x * 0.2, z: run.z * 0.8 + stick.z * 0.2, sprint: stick.sprint };
}

function control(state: FootballState, index: number, buttons: Buttons, rng: Rng): void {
  const { ball, runners } = state;
  const runner = runners[index]!;
  const hasBall = ball.owner === index;
  const canAct = runner.act === "run" || runner.act === "kick" || runner.act === "header";
  const rivalHasBall = ball.owner !== null && teamOf(ball.owner) !== teamOf(index);
  const isPressed = {
    shoot: buttons.shoot && !runner.holdsShoot,
    pass: buttons.pass && !runner.holdsPass,
  };
  runner.holdsShoot = buttons.shoot;
  runner.holdsPass = buttons.pass;

  if (buttons.shoot) {
    if (isPressed.shoot && rivalHasBall && canAct && !isKeeper(ball.owner!)) {
      startSlide(state, index, buttons);
    } else if (canAct && !rivalHasBall && (isPressed.shoot || runner.charge > 0)) {
      runner.charge += 1;
    }
  } else if (runner.charge > 0) {
    if (hasBall) shoot(state, index, buttons, runner.charge, rng);
    else runner.ready = readied(state, "shoot", runner.charge);
    runner.charge = 0;
  }
  if (ball.owner === index && runner.charge > 26) shoot(state, index, buttons, runner.charge, rng);

  if (buttons.pass) {
    const isComing = ball.passTo === index || (ball.owner === null && distance(runner, ball) < 3.5);
    if (isPressed.pass && !hasBall && !isComing) {
      if (runner.seat !== null) switchRunner(state, runner.seat);
    } else if (isPressed.pass || runner.passing > 0) runner.passing += 1;
  } else if (runner.passing > 0) {
    const isLob = runner.passing >= LOB_HOLD;
    if (ball.owner === index) handOver(state, index, pass(state, index, buttons, isLob));
    else runner.ready = readied(state, "pass", Number(isLob));
    runner.passing = 0;
  }
  if (ball.owner === index && runner.passing > 12)
    handOver(state, index, pass(state, index, buttons, true));

  const now = runners[index]!;
  runners[index] = stepBody(
    now,
    guided(now, index, ball, buttons),
    ball.owner === index,
    SURFACES[state.pitch],
  );
}

const readied = (state: FootballState, kind: "shoot" | "pass", power: number) => ({
  kind,
  power,
  until: state.tick + READY_TICKS,
});

function startSlide(state: FootballState, index: number, stick: Stick): void {
  const runner = state.runners[index]!;
  if (runner.stamina < SLIDE_COST) return;
  const heading =
    Math.hypot(stick.x, stick.z) > 0.2 ? Math.atan2(stick.z, stick.x) : runner.heading;
  Object.assign(runner, {
    act: "slide",
    left: SLIDE_TICKS,
    heading,
    vx: Math.cos(heading) * 9.5,
    vz: Math.sin(heading) * 9.5,
    stamina: runner.stamina - SLIDE_COST,
    charge: 0,
  });
  note(state, "slide", index);
}

/** Hai người đứng chồng nhau thì đẩy ra. */
function separate(runners: Runner[]): void {
  for (let a = 0; a < runners.length; a++) {
    for (let b = a + 1; b < runners.length; b++) {
      const [one, two] = [runners[a]!, runners[b]!];
      if (one.act === "slide" || two.act === "slide") continue;
      if (one.act === "down" || two.act === "down") continue;
      const [dx, dz] = [two.x - one.x, two.z - one.z];
      const gap = Math.hypot(dx, dz);
      if (gap >= 0.72 || gap === 0) continue;
      const push = (0.72 - gap) / 2 / gap;
      one.x -= dx * push;
      one.z -= dz * push;
      two.x += dx * push;
      two.z += dz * push;
    }
  }
}

function carryBall({ ball, runners, tick }: FootballState): void {
  const owner = runners[ball.owner!]!;
  const inHands = isKeeper(ball.owner!);
  // Chạy nhanh thì bóng đẩy dài hơn, dễ bị cướp hơn.
  const speed = Math.hypot(owner.vx, owner.vz);
  const reach = inHands ? 0.4 : DRIBBLE_REACH + Math.max(0, speed - 5) * 0.09;
  const limitX = HALF_LENGTH - 0.2;
  const limitZ = HALF_WIDTH - 0.2;
  ball.x = clamp(owner.x + Math.cos(owner.heading) * reach, -limitX, limitX);
  ball.z = clamp(owner.z + Math.sin(owner.heading) * reach, -limitZ, limitZ);
  ball.y = inHands ? 1 : 0;
  ball.vx = owner.vx;
  ball.vz = owner.vz;
  ball.vy = 0;
  if (!inHands) ball.kickedAt = tick;
}

/** Áp sát đủ lâu thì cướp được bóng. Che bóng bằng thân thì đối thủ không với tới. */
function contest(state: FootballState, rng: Rng): void {
  const { ball, runners } = state;
  const owner = ball.owner!;
  if (isKeeper(owner)) return;
  let thief: number | null = null;
  runners.forEach((rival, index) => {
    if (teamOf(index) === teamOf(owner) || rival.lock > 0 || rival.act !== "run") return;
    const gap = distance(rival, ball);
    if (
      gap < (isKeeper(index) ? 1 : 0.68) &&
      (thief === null || gap < distance(runners[thief]!, ball))
    )
      thief = index;
  });
  if (thief === null) {
    ball.contest = Math.max(0, ball.contest - 1);
    return;
  }
  ball.contest += 1;
  const need = isKeeper(thief) ? 2 : STEAL_TICKS + (rng() < 0.5 ? 2 : 0);
  if (ball.contest < need) return;
  runners[owner]!.lock = 12;
  gain(state, thief, rng);
}

function slides(state: FootballState, rng: Rng): void {
  const { ball, runners } = state;
  runners.forEach((slider, index) => {
    if (slider.act !== "slide" || slider.left <= 2) return;
    const foot = {
      x: slider.x + Math.cos(slider.heading) * 0.6,
      z: slider.z + Math.sin(slider.heading) * 0.6,
    };
    const owner = ball.owner;
    if (owner !== null && teamOf(owner) !== teamOf(index) && !isKeeper(owner)) {
      if (distance(foot, ball) < 0.85) {
        // Cướp sạch: bóng văng theo hướng xoạc, người mất bóng ngã.
        runners[owner]!.lock = 12;
        knockDown(runners[owner]!, 12);
        const angle = slider.heading + wobble(rng) * 0.5;
        Object.assign(ball, {
          owner: null,
          last: index,
          passer: null,
          passTo: null,
          shooter: null,
          contest: 0,
          vx: Math.cos(angle) * 6.5,
          vz: Math.sin(angle) * 6.5,
          vy: 1.5,
          curl: 0,
        });
        heat(state, teamOf(index), 12);
        note(state, "steal", index);
        return;
      }
    }
    runners.forEach((rival, other) => {
      if (teamOf(other) === teamOf(index) || rival.act === "down" || isKeeper(other)) return;
      if (rival.act === "slide" || other === ball.owner || distance(foot, rival) > 0.6) return;
      knockDown(rival, 14);
      note(state, "trip", other);
    });
  });
}

function knockDown(runner: Runner, ticks: number): void {
  Object.assign(runner, { act: "down", left: ticks, charge: 0, passing: 0, ready: null });
}

// --- Bóng bay và người chạm bóng ------------------------------------------------------------

function fly(state: FootballState, rng: Rng): void {
  const { ball, runners, tick } = state;
  const before = { ...ball };
  const { knock } = stepBall(ball, SURFACES[state.pitch], (now) => {
    Object.assign(ball, now);
    if (isInGoal(now)) return true;
    for (const index of runners.keys()) {
      if (runners[index]!.lock > 0) continue;
      if (isKeeper(index) ? keeperTouch(state, index, rng) : touch(state, index, rng)) return true;
    }
    return false;
  });
  const isTouched = ball.owner !== null || ball.kickedAt === tick;
  if (isInGoal(ball)) return score(state);
  if (isTouched || !knock || knock === "net") return;
  const impact = Math.hypot(before.vx, before.vz, before.vy) / 30;
  if (knock === "post") note(state, "post", ball.last, impact);
  else if (impact > 0.12) note(state, knock, null, impact);
  if (knock !== "bounce") ball.passTo = null;
}

/** Cầu thủ chạm bóng đang bay; trả `true` nếu đường bay bị đổi. */
function touch(state: FootballState, index: number, rng: Rng): boolean {
  const { ball, runners, tick } = state;
  const runner = runners[index]!;
  if (runner.act === "down" || runner.act === "slide") return false;
  if (ball.y > 2.2 || distance(runner, ball) > 0.78) return false;
  const team = teamOf(index);
  // Cú sút của đồng đội thì tránh ra, đừng cản.
  if (ball.shooter !== null && teamOf(ball.shooter) === team && tick - ball.kickedAt < 14)
    return false;
  const stick = runner.seat === null ? headingOf(runner) : state.seats[runner.seat]!.held;
  const ready = runner.ready && runner.ready.until >= tick ? runner.ready : null;
  if (ball.y > 1.05) {
    if (ready?.kind === "pass") {
      handOver(state, index, pass(state, index, stick, true, true));
      return true;
    }
    if (ready || runner.charge > 0) {
      shoot(state, index, stick, Math.max(6, ready?.power ?? runner.charge), rng, true);
      return true;
    }
    if (ball.y > 1.5) return false;
  }
  const rush = Math.hypot(ball.vx - runner.vx, ball.vz - runner.vz);
  if (rush < (ball.passTo === index ? 30 : 15)) {
    gain(state, index, rng);
    return true;
  }
  if (ball.isFire) return false;
  // Bóng quá mạnh: chặn được nhưng văng ra.
  const angle = Math.atan2(ball.z - runner.z, ball.x - runner.x) + wobble(rng) * 0.8;
  Object.assign(ball, {
    vx: Math.cos(angle) * rush * 0.35,
    vz: Math.sin(angle) * rush * 0.35,
    vy: 2 + rng() * 3,
    curl: 0,
    last: index,
    passTo: null,
    kickedAt: tick,
  });
  runner.lock = 4;
  note(state, "block", index);
  return true;
}

const headingOf = ({ heading }: Runner): Buttons => ({
  ...IDLE,
  x: Math.cos(heading),
  z: Math.sin(heading),
});

function keeperTouch(state: FootballState, index: number, rng: Rng): boolean {
  const { ball, runners, tick } = state;
  const keeper = runners[index]!;
  const team = teamOf(index);
  if (keeper.act === "down") return false;
  const isDiving = keeper.act === "dive";
  if (Math.abs(ball.x - keeper.x) > 0.55) return false;
  if (Math.abs(ball.z - keeper.z) > (isDiving ? 1.15 : 0.7)) return false;
  if (ball.y > (isDiving ? 2 : 2.35)) return false;
  const attack = attackOf(team);
  const speed = speedOf(ball);
  const isShot = ball.shooter !== null && teamOf(ball.shooter) !== team;
  if (ball.isFire && rng() < 0.72) {
    // Cú sút lửa hất văng cả thủ môn.
    knockDown(keeper, 24);
    keeper.vx = -attack * 3;
    keeper.lock = 24;
    ball.vx *= 0.8;
    ball.vz *= 0.8;
    note(state, "burn", index);
    return false;
  }
  if (speed < 15 || (speed < 21 && rng() < (isDiving ? 0.3 : 0.6))) {
    Object.assign(ball, {
      owner: index,
      last: index,
      shooter: null,
      passer: null,
      passTo: null,
      isFire: false,
      contest: 0,
      curl: 0,
      kickedAt: tick,
    });
    if (isDiving) keeper.left = Math.min(keeper.left, 6);
    if (isShot) heat(state, team, 10);
    note(state, isShot ? "catch" : "gain", index);
    return true;
  }
  // Đẩy ra ngoài, chếch sang hai bên.
  const side = Math.sign(ball.z - keeper.z || rng() - 0.5);
  Object.assign(ball, {
    vx: attack * (3 + speed * 0.16),
    vz: side * (4 + speed * 0.22 + rng() * 3),
    vy: 3 + rng() * 3,
    curl: 0,
    last: index,
    shooter: null,
    passTo: null,
    isFire: false,
    kickedAt: tick,
  });
  keeper.lock = 8;
  heat(state, team, 12);
  note(state, "save", index);
  return true;
}

/** `index` khống chế được bóng. */
function gain(state: FootballState, index: number, rng: Rng): void {
  const { ball, runners, tick } = state;
  const team = teamOf(index);
  const runner = runners[index]!;
  const isSwitch = ball.last !== null && teamOf(ball.last) !== team;
  if (isSwitch) heat(state, team, 9);
  else if (ball.passer !== null && ball.passer !== index) heat(state, team, 6);
  // Đồng đội vừa chuyền thì nhớ lại để tính kiến tạo; bóng đổi chủ thì xoá.
  const passer = isSwitch || ball.passer === index ? null : ball.passer;
  Object.assign(ball, {
    owner: index,
    last: index,
    shooter: null,
    passer,
    passTo: null,
    isFire: false,
    contest: 0,
    curl: 0,
    y: 0,
    vy: 0,
    kickedAt: tick,
  });
  note(state, isSwitch ? "steal" : "gain", index);
  if (runner.seat === null && !isKeeper(index)) {
    const seat = nearestSeat(state, index);
    if (seat !== null) takeControl(state, seat, index);
  }
  const { ready } = runner;
  runner.ready = null;
  if (!ready || ready.until < tick || isKeeper(index)) return;
  const stick = runner.seat === null ? headingOf(runner) : state.seats[runner.seat]!.held;
  if (ready.kind === "shoot") shoot(state, index, stick, ready.power, rng);
  else handOver(state, index, pass(state, index, stick, ready.power === 1));
}

// --- Đổi người điều khiển ---------------------------------------------------------------------

/** Chuyền cho đồng đội do máy giữ thì mình điều khiển luôn người đó. */
function handOver(state: FootballState, from: number, to: number | null): void {
  const { seat } = state.runners[from]!;
  if (seat === null || to === null || isKeeper(to) || state.runners[to]!.seat !== null) return;
  takeControl(state, seat, to);
}

function takeControl(state: FootballState, seat: number, index: number): void {
  const play = state.seats[seat]!;
  const [before, after] = [state.runners[play.runner]!, state.runners[index]!];
  Object.assign(before, { seat: null, charge: 0, passing: 0, ready: null });
  // Nút đang giữ từ người cũ không được tính là vừa bấm ở người mới.
  Object.assign(after, { seat, charge: 0, passing: 0, holdsShoot: true, holdsPass: true });
  play.runner = index;
}

/** Ghế cùng đội đang đứng gần `index` nhất. */
function nearestSeat({ seats, runners }: FootballState, index: number): number | null {
  let best: number | null = null;
  const gap = (seat: number) => distance(runners[seats[seat]!.runner]!, runners[index]!);
  seats.forEach((_, seat) => {
    if (teamOfSeat(seat) !== teamOf(index)) return;
    if (best === null || gap(seat) < gap(best)) best = seat;
  });
  return best;
}

/** Bấm chuyền lúc không có bóng: đổi sang đồng đội gần bóng nhất chưa ai giữ. */
function switchRunner(state: FootballState, seat: number): void {
  const { runners, ball, seats } = state;
  const team = teamOfSeat(seat);
  let best: number | null = null;
  let bestTime = Infinity;
  runners.forEach((runner, index) => {
    if (teamOf(index) !== team || isKeeper(index) || runner.seat !== null) return;
    if (runner.act === "down") return;
    const { time } = meetBall(runner, ball, 6);
    if (time < bestTime) [best, bestTime] = [index, time];
  });
  if (best !== null && best !== seats[seat]!.runner) takeControl(state, seat, best);
}

// --- Bàn thắng và đồng hồ ------------------------------------------------------------------

function score(state: FootballState): void {
  const { ball } = state;
  const team: Team = ball.x > 0 ? 0 : 1;
  const by = ball.shooter ?? ball.last!;
  const isOwn = teamOf(by) !== team;
  const { passer } = ball;
  const assist = !isOwn && passer !== null && passer !== by && teamOf(passer) === team;
  state.score[team] += 1;
  state.goals.push({
    team,
    runner: by,
    seat: state.runners[by]!.seat,
    assist: assist ? passer : null,
    isOwn,
    second: Math.round(((state.length - state.clock) * TICK_MS) / 1000),
  });
  heat(state, rivalOf(team), 30);
  note(state, "goal", by);
  state.kicksOff = rivalOf(team);
  for (const runner of state.runners) Object.assign(runner, { charge: 0, passing: 0, ready: null });
  enter(state, "goal", CHEER_TICKS + REPLAY_TICKS);
}

function runClock(state: FootballState): void {
  state.clock -= 1;
  if (state.clock > 0) return;
  const { ball, tick } = state;
  const isFlying = ball.shooter !== null && tick - ball.kickedAt < BUZZER_TICKS;
  if (isFlying && state.clock > -BUZZER_TICKS) return;
  if (state.score[0] !== state.score[1] || state.isGolden) return finish(state);
  state.isGolden = true;
  state.clock = GOLDEN_TICKS;
  state.length += GOLDEN_TICKS;
  note(state, "golden");
}

function finish(state: FootballState): void {
  const [red, blue] = state.score;
  const winner = red === blue ? null : red > blue ? 0 : 1;
  const winners = state.seats.filter((_, seat) => teamOfSeat(seat) === winner).length;
  state.places = state.seats.map((_, seat) =>
    winner === null || teamOfSeat(seat) === winner ? 1 : winners + 1,
  );
  enter(state, "over", 0);
  note(state, "over");
}

/** Không còn người thật nào: chốt tỉ số đang có. */
export function hurryFootball(state: FootballState): FootballState {
  if (state.places) return state;
  const next = { ...state, events: [...state.events] };
  finish(next);
  return next;
}
