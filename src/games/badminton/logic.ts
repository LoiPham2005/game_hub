import type { Rng } from "../types";
import { LUNGE_TICKS, WHIFF_TICKS, stepBody } from "./athlete";
import { SKILLS, think } from "./brain";
import { TICK_MS, clamp, rivalOf, sideOf, type Team, type VenueId } from "./court";
import {
  IDLE,
  REACH,
  guided,
  marginOf,
  note,
  teamOf,
  toward,
  type BadmintonMove,
  type BadmintonState,
  type Buttons,
  type Player,
  type SeatPlay,
  type Verdict,
} from "./rally";
import { stepShuttle, type Spot } from "./shuttle";
import { heat, hit, serve } from "./strokes";

const seconds = (value: number) => Math.round((value * 1000) / TICK_MS);
export const INTRO_TICKS = seconds(4.5);
export const POINT_TICKS = seconds(2.6);
/** Cầm cầu lâu quá thì tự giao. */
export const SERVE_TICKS = seconds(6);
const SERVE_READY = seconds(0.6);
/** Bấm trước khi cầu tới tối đa chừng này nhịp, lâu hơn là vụt hụt. */
export const SWING_WINDOW = 8;
const EVENT_LIFE = seconds(2);
/** Hoà sát nút thì đánh tiếp tới khi hơn 2 điểm, nhưng không quá chừng này điểm thêm. */
const EXTRA = 4;
const QUEUE_MAX = 8;
const STEPS_PER_TICK = 3;
const CREDIT_MAX = 4;
const PATIENCE = 5;
const HAND_HEIGHT = 1.05;

/** Điểm chẵn giao từ ô phải, điểm lẻ từ ô trái; người nhận đứng chéo ô. */
export function standFor(
  { server, score, isDoubles }: Pick<BadmintonState, "server" | "score" | "isDoubles">,
  index: number,
): Spot {
  const team = teamOf(server);
  const side = sideOf(team);
  const box = -side * (score[team] % 2 === 0 ? 1 : -1);
  if (index === server) return { x: side * 2.5, z: box * 1.15 };
  if (teamOf(index) === team) return { x: side * 4.7, z: -box * 0.9 };
  const isReceiver = !isDoubles || index >= 2 === (score[team] % 2 === 1);
  return isReceiver ? { x: -side * 3.7, z: -box * 1.2 } : { x: -side * 4.6, z: box * 1.4 };
}

export function createBadmintonState(
  playerCount: number,
  venue: VenueId,
  target: number,
  startSeat: number,
): BadmintonState {
  const isDoubles = playerCount > 2;
  const start = { server: startSeat, score: [0, 0] as [number, number], isDoubles };
  const players = Array.from({ length: isDoubles ? 4 : 2 }, (_, index): Player => ({
    ...standFor(start, index),
    vx: 0,
    vz: 0,
    act: "ready",
    left: 0,
    seat: index < playerCount ? index : null,
    swing: null,
  }));
  const state: BadmintonState = {
    ...start,
    venue,
    target,
    tick: 0,
    stage: "intro",
    since: 0,
    until: INTRO_TICKS,
    players,
    shuttle: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
    turn: teamOf(startSeat),
    last: null,
    hits: 0,
    fever: [0, 0],
    verdict: null,
    best: { rally: 0, speed: 0, speedBy: null },
    smashes: [0, 0],
    seats: Array.from({ length: playerCount }, () => ({
      queue: [],
      credit: 0,
      missed: 0,
      ack: 0,
      held: IDLE,
    })),
    events: [],
    nextEventId: 1,
    places: null,
  };
  holdShuttle(state);
  return state;
}

export function enqueue(state: BadmintonState, seat: number, move: BadmintonMove): BadmintonState {
  if (state.stage !== "rally" && state.stage !== "serve") return state;
  return {
    ...state,
    seats: state.seats.map((play, index) =>
      index === seat ? { ...play, queue: [...play.queue, move].slice(-QUEUE_MAX) } : play,
    ),
  };
}

export function tickBadminton(previous: BadmintonState, rng: Rng): BadmintonState {
  const tick = previous.tick + 1;
  const state: BadmintonState = {
    ...previous,
    tick,
    players: previous.players.map((player) => ({ ...player })),
    shuttle: { ...previous.shuttle },
    score: [...previous.score],
    fever: [...previous.fever],
    smashes: [...previous.smashes],
    seats: previous.seats.map((play) => ({ ...play })),
    events: previous.events.filter((event) => tick - event.tick < EVENT_LIFE),
  };
  if (state.stage === "rally" || state.stage === "serve") play(state, rng);
  else rest(state);
  return state;
}

function enter(state: BadmintonState, stage: BadmintonState["stage"], ticks: number): void {
  state.stage = stage;
  state.since = state.tick;
  state.until = state.tick + ticks;
}

/** Giữa hai pha cầu: đi về chỗ giao cầu kế tiếp. */
function rest(state: BadmintonState): void {
  for (const seat of state.seats) {
    seat.ack = seat.queue.at(-1)?.seq ?? seat.ack;
    Object.assign(seat, { queue: [], credit: 0, missed: 0, held: IDLE });
  }
  const isWalking = state.stage === "point" && state.tick - state.since > POINT_TICKS / 2;
  state.players = state.players.map((player, index) => {
    const stick = isWalking ? toward(player, standFor(state, index), 1) : IDLE;
    return stepBody(player, stick, teamOf(index));
  });
  // Cầu vướng lưới thì rơi nốt xuống sàn.
  if (state.shuttle.y > 0) state.shuttle = stepShuttle(state.shuttle).flight;
  if (state.tick < state.until || state.stage === "over") return;
  startServe(state);
}

function startServe(state: BadmintonState): void {
  enter(state, "serve", SERVE_TICKS);
  Object.assign(state, { hits: 0, last: null, verdict: null, turn: teamOf(state.server) });
  state.players = state.players.map((player, index) => ({
    ...player,
    ...standFor(state, index),
    vx: 0,
    vz: 0,
    act: "ready",
    left: 0,
    swing: null,
  }));
  holdShuttle(state);
}

function holdShuttle(state: BadmintonState): void {
  const { x, z } = state.players[state.server]!;
  const away = -Math.sign(x);
  Object.assign(state.shuttle, {
    x: x + away * 0.45,
    y: HAND_HEIGHT,
    z: z - away * 0.2,
    vx: 0,
    vy: 0,
    vz: 0,
  });
}

// --- Trong pha cầu ------------------------------------------------------------------------

function play(state: BadmintonState, rng: Rng): void {
  state.seats.forEach((_, seat) => drain(state, seat, rng));
  state.players.forEach((player, index) => {
    if (player.seat === null) control(state, index, think(state, index, SKILLS.mate, rng), rng);
  });
  if (state.stage === "serve") {
    holdShuttle(state);
    const age = state.tick - state.since;
    const { swing } = state.players[state.server]!;
    if (swing && age >= SERVE_READY) launch(state, swing.shot, swing.aim, rng);
    else if (age >= SERVE_TICKS) launch(state, "clear", 0, rng);
    return;
  }
  // Ai đang vung vợt mà cầu trong tầm thì đánh trước khi cầu bay tiếp.
  if (contact(state, rng)) return;
  const { flight, knock } = stepShuttle(state.shuttle);
  state.shuttle = flight;
  if (knock === "net" || knock === "tape") note(state, knock);
  if (knock === "net") return settle(state, "net");
  if (knock === "floor") {
    note(state, "land");
    return settle(state, marginOf(flight, state.isDoubles) >= -0.03 ? "in" : "out");
  }
  expire(state);
}

function launch(
  state: BadmintonState,
  shot: Parameters<typeof serve>[1],
  aim: number,
  rng: Rng,
): void {
  serve(state, shot, aim, rng);
  enter(state, "rally", 0);
}

/** Chạy các lệnh đang chờ của một ghế. Lệnh tới dồn thì chạy bù có hạn mức. */
function drain(state: BadmintonState, seat: number, rng: Rng): void {
  const play: SeatPlay = state.seats[seat]!;
  play.credit = Math.min(CREDIT_MAX, play.credit + 1);
  const steps = Math.min(play.queue.length, play.credit, STEPS_PER_TICK);
  const due = play.queue.slice(0, steps);
  play.queue = play.queue.slice(steps);
  play.credit -= steps;
  play.missed = steps > 0 ? 0 : play.missed + 1;
  for (const move of due) {
    play.held = move;
    play.ack = move.seq;
    control(state, seat, move, rng);
  }
  if (play.missed > PATIENCE) {
    play.held = IDLE;
    control(state, seat, IDLE, rng);
  }
}

function control(state: BadmintonState, index: number, buttons: Buttons, _rng: Rng): void {
  const player = state.players[index]!;
  const canSwing = player.swing === null && player.act !== "whiff" && player.act !== "lunge";
  if (buttons.shot && canSwing && (state.stage === "rally" || index === state.server)) {
    const aim = Math.abs(buttons.z) > 0.25 ? clamp(buttons.z * 1.25, -1, 1) : 0;
    player.swing = { shot: buttons.shot, since: state.tick, aim };
  }
  if (state.stage === "serve") return;
  state.players[index] = stepBody(player, guided(state, index, buttons), teamOf(index));
}

/** Khoảng cách ngang từ tay đánh tới cầu. */
const gapOf = (player: Spot, shuttle: Spot) =>
  Math.hypot(shuttle.x - player.x, shuttle.z - player.z);

function contact(state: BadmintonState, rng: Rng): boolean {
  const { players, shuttle, turn } = state;
  const side = sideOf(turn);
  if (shuttle.x * side < 0.02) return false;
  const next = stepShuttle(shuttle).flight;
  let best: { index: number; gap: number } | null = null;
  players.forEach((player, index) => {
    if (teamOf(index) !== turn || !player.swing) return;
    const top = player.swing.shot === "smash" ? REACH.jump : REACH.high;
    const gap = gapOf(player, shuttle);
    if (gap > REACH.far || shuttle.y > top) return;
    // Chưa ở tầm đẹp mà nhịp sau cầu còn tới gần hơn thì chờ thêm.
    const isCloser = next.y > 0.15 && gapOf(player, next) < gap - 0.02;
    if (gap > REACH.near && isCloser) return;
    if (!best || gap < best.gap) best = { index, gap };
  });
  if (!best) return false;
  const { index, gap } = best as { index: number; gap: number };
  const { shot, aim } = players[index]!.swing!;
  hit(state, index, shot, aim, gap, rng);
  return true;
}

/** Vung quá sớm hoặc quá xa: vụt vào không khí. */
function expire(state: BadmintonState): void {
  state.players.forEach((player, index) => {
    if (!player.swing || state.tick - player.swing.since < SWING_WINDOW) return;
    // Bấm trước khi tới lượt đỡ thì bỏ qua, không phạt.
    const isDue = teamOf(index) === state.turn;
    Object.assign(player, { swing: null });
    if (!isDue || gapOf(player, state.shuttle) > 4.5) return;
    Object.assign(player, { act: "whiff", left: WHIFF_TICKS });
    note(state, "whiff", { player: index });
  });
}

// --- Điểm số ------------------------------------------------------------------------------

function settle(state: BadmintonState, reason: Verdict["reason"]): void {
  const { shuttle, last, isDoubles } = state;
  const hitter = teamOf(last!.player);
  const isOwnSide = shuttle.x * sideOf(hitter) > 0;
  // Rơi trong sân đối phương thì người đánh ăn điểm; còn lại đều là lỗi của họ.
  const team: Team = reason === "in" && !isOwnSide ? hitter : rivalOf(hitter);
  const spot = { x: shuttle.x, z: shuttle.z };
  const why = reason === "in" && isOwnSide ? "net" : reason;
  state.verdict = {
    team,
    reason: why,
    by: last!.player,
    stroke: last!.stroke,
    spot,
    margin: marginOf(spot, isDoubles),
    hits: state.hits,
  };
  state.score[team] += 1;
  state.best = { ...state.best, rally: Math.max(state.best.rally, state.hits) };
  heat(state, rivalOf(team), 10);
  // Cố đỡ mà không tới: đổ người theo cầu.
  if (why === "in") {
    state.players.forEach((player, index) => {
      if (teamOf(index) === team || gapOf(player, spot) > 2.2) return;
      Object.assign(player, { act: "lunge", left: LUNGE_TICKS });
    });
  }
  for (const player of state.players) player.swing = null;
  // Thắng pha nào thì giao cầu pha đó; đánh đôi thì hai người thay nhau giao.
  state.server = team + (isDoubles && state.score[team] % 2 === 1 ? 2 : 0);
  note(state, "point", { player: last!.player, stroke: last!.stroke });
  if (winnerOf(state) !== null) return finish(state);
  if (isMatchPoint(state)) note(state, "matchPoint");
  enter(state, "point", POINT_TICKS);
}

export function winnerOf({ score, target }: Pick<BadmintonState, "score" | "target">): Team | null {
  const [one, two] = score;
  const top = Math.max(one, two);
  if (top < target || (Math.abs(one - two) < 2 && top < target + EXTRA)) return null;
  return one > two ? 0 : 1;
}

export const isMatchPoint = ({ score, target }: Pick<BadmintonState, "score" | "target">) =>
  ([0, 1] as const).some(
    (team) =>
      winnerOf({
        target,
        score: [score[0] + Number(team === 0), score[1] + Number(team === 1)],
      }) === team,
  );

function finish(state: BadmintonState): void {
  const [one, two] = state.score;
  const winner = one === two ? null : one > two ? 0 : 1;
  const winners = state.seats.filter((_, seat) => teamOf(seat) === winner).length;
  state.places = state.seats.map((_, seat) =>
    winner === null || teamOf(seat) === winner ? 1 : winners + 1,
  );
  enter(state, "over", 0);
  note(state, "over");
}

/** Không còn người thật nào: chốt tỉ số đang có. */
export function hurryBadminton(state: BadmintonState): BadmintonState {
  if (state.places) return state;
  const next = { ...state, events: [...state.events] };
  finish(next);
  return next;
}
