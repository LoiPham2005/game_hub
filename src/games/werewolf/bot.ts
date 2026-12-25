import { randomInt } from "../rng";
import type { BotLevel, Rng } from "../types";
import type { WerewolfView } from "./game";
import type { Statement, WerewolfMove } from "./logic";

/** Máy chỉ đọc `WerewolfView` của chính nó, nên không thể biết nhiều hơn một người ngồi ghế đó. */
type Context = { view: WerewolfView; me: number; level: BotLevel; rng: Rng };

const CERTAIN = 80;

/** Linh cảm riêng của từng máy về từng người, cố định trong ngày để lời nói khớp với lá phiếu. */
function hunch(me: number, seat: number, { day, salt }: WerewolfView): number {
  let mixed = Math.imul((me * 31 + seat) * 31 + day + salt, 0x9e3779b1);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x85ebca77);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae3d);
  return (((mixed ^ (mixed >>> 16)) >>> 0) / 2 ** 32) * 14;
}

/** Người từng tự nhận tiên tri (nói đã soi ai đó). */
function seerClaimants(statements: Statement[]): number[] {
  const reports = statements.filter(({ claim }) => claim === "seenWolf" || claim === "seenGood");
  return [...new Set(reports.map(({ seat }) => seat))];
}

/** Mức nghi từng người là sói. `asOutsider`: bỏ qua điều riêng mình biết, để sói đoán dân nghĩ gì. */
function suspicion({ view, me }: Context, asOutsider = false): number[] {
  const { players, statements, voteHistory, sightings, day } = view;
  const own = asOutsider ? "villager" : view.role;
  // Chỉ vai của người chết là ai cũng biết; vai đồng bọn thì sói phải giả vờ không biết.
  const roleOf = (seat: number) =>
    asOutsider && players[seat]!.alive ? null : players[seat]!.role;
  const claimants = seerClaimants(statements);
  const score = players.map((_, seat) => hunch(me, seat, view));

  for (const { target, wolf } of asOutsider ? [] : sightings) score[target]! += wolf ? 200 : -90;

  for (const { seat, claim, target, day: said } of statements) {
    if (target === null) continue;
    if (claim === "seenWolf" || claim === "seenGood") {
      const role = roleOf(seat);
      const trust =
        own === "seer" ? 0 : role ? (role === "seer" ? 2 : -0.4) : claimants.length > 1 ? 0.5 : 1;
      if (target === me && !asOutsider) {
        if (claim === "seenWolf" && own !== "wolf") score[seat]! += 70;
      } else {
        score[target]! += trust * (claim === "seenWolf" ? 55 : -30);
      }
    } else if (roleOf(target) === "wolf") {
      score[seat]! += claim === "trust" ? 10 : -8;
    } else if (said === day && seat !== me) {
      score[target]! += claim === "suspect" ? 2 : -2;
      if (target === me && claim === "suspect") score[seat]! += 4;
    }
  }
  // Mình là tiên tri thật thì ai khác nhận tiên tri là nói dối.
  if (own === "seer") for (const seat of claimants) if (seat !== me) score[seat]! += 60;

  for (const { votes } of voteHistory) {
    votes.forEach((vote, seat) => {
      if (typeof vote !== "number") return;
      const role = roleOf(vote);
      if (role === "wolf") score[seat]! -= 12;
      else if (role && role !== "jester") score[seat]! += 6;
    });
  }
  players.forEach((_, seat) => {
    const role = roleOf(seat);
    if (role) score[seat] = role === "wolf" ? 200 : -200;
  });
  return score;
}

function best(seats: number[], score: (seat: number) => number): number | null {
  return seats.reduce<number | null>(
    (top, seat) => (top === null || score(seat) > score(top) ? seat : top),
    null,
  );
}

const pickRandom = (seats: number[], rng: Rng) =>
  seats.length > 0 ? seats[randomInt(rng, seats.length)]! : null;

function others({ view, me }: Context): number[] {
  return view.players.flatMap(({ alive }, seat) => (alive && seat !== me ? [seat] : []));
}

function chooseNight(ctx: Context): WerewolfMove {
  const { view, me, level, rng } = ctx;
  const seats = others(ctx);
  const claimants = seerClaimants(view.statements);
  const pick = (target: number | null): WerewolfMove => ({ type: "pick", target });

  if (view.role === "wolf") {
    // Đồng bọn đã chọn thì theo, để không chia phiếu.
    const agreed = view.wolfPicks?.find((target) => target !== null);
    if (agreed != null) return pick(agreed);
    const prey = seats.filter((seat) => view.players[seat]!.role !== "wolf");
    if (level === "easy") return pick(pickRandom(prey, rng));
    const doubt = suspicion(ctx, true);
    // Cắn người nhận tiên tri trước, rồi tới người ít bị nghi (để dành người bị nghi cho làng treo).
    return pick(
      best(prey, (seat) => (claimants.includes(seat) ? 60 : 0) - doubt[seat]! + rng() * 18),
    );
  }
  if (view.role === "seer") {
    const seen = new Set(view.sightings.map(({ target }) => target));
    const unseen = seats.filter((seat) => !seen.has(seat));
    const pool = unseen.length > 0 ? unseen : seats;
    if (level === "easy") return pick(pickRandom(pool, rng));
    const doubt = suspicion(ctx);
    return pick(best(pool, (seat) => doubt[seat]! + rng() * 6));
  }
  const last = view.guard?.last ?? null;
  const allowed = [...seats, me].filter((seat) => seat !== last);
  if (level === "easy") return pick(pickRandom(allowed, rng));
  const doubt = suspicion(ctx);
  return pick(
    best(
      allowed,
      (seat) => (claimants.includes(seat) ? 45 : 0) - Math.max(-40, doubt[seat]!) + rng() * 25,
    ),
  );
}

function choosePotion(ctx: Context): WerewolfMove {
  const { view, me, level, rng } = ctx;
  const { victim, heal, poison } = view.witch!;
  const doubt = suspicion(ctx);
  const worth =
    victim === me || (victim !== null && seerClaimants(view.statements).includes(victim));
  const save =
    heal &&
    victim !== null &&
    (worth || (doubt[victim]! < 30 && rng() < (view.day > 1 ? 0.7 : 0.45)));
  const suspect = best(others(ctx), (seat) => doubt[seat]!);
  const sure = suspect !== null && doubt[suspect]! >= (level === "hard" ? 45 : CERTAIN);
  const reckless = level === "easy" && rng() < 0.2;
  return {
    type: "potion",
    heal: save,
    poison: poison && suspect !== victim && (sure || reckless) ? suspect : null,
  };
}

/** Người sói muốn làng treo: dân bị nghi nhất, không phải đồng bọn. */
function wolfScapegoat(ctx: Context): { target: number | null; doubt: number[] } {
  const doubt = suspicion(ctx, true);
  const prey = others(ctx).filter((seat) => ctx.view.players[seat]!.role !== "wolf");
  return { target: best(prey, (seat) => doubt[seat]!), doubt };
}

function chooseVote(ctx: Context): WerewolfMove {
  const { view, level, rng } = ctx;
  const seats = others(ctx);
  const vote = (target: number | null): WerewolfMove => ({ type: "vote", target });
  if (level === "easy" && rng() < 0.4) return vote(pickRandom(seats, rng));
  const crowd = (seat: number) => view.votes.filter((ballot) => ballot === seat).length * 4;

  if (view.role === "wolf") {
    const { doubt } = wolfScapegoat(ctx);
    const doomed = best(seats, (seat) => doubt[seat]! + crowd(seat))!;
    // Đồng bọn đã lộ hẳn thì bỏ phiếu theo làng cho khỏi bị nghi lây.
    const abandon = level === "hard" && doubt[doomed]! + crowd(doomed) > 55;
    const pool = abandon ? seats : seats.filter((s) => view.players[s]!.role !== "wolf");
    return vote(best(pool, (seat) => doubt[seat]! + crowd(seat)));
  }
  if (view.role === "jester") return vote(pickRandom(seats, rng));
  const doubt = suspicion(ctx);
  const target = best(seats, (seat) => doubt[seat]! + crowd(seat))!;
  // Ngày đầu chưa có manh mối thì đôi khi bỏ phiếu trắng.
  if (doubt[target]! < 16 && view.voteHistory.length === 0 && rng() < 0.3) return vote(null);
  return vote(target);
}

function chooseTalk(ctx: Context): WerewolfMove {
  const { view, me, level, rng } = ctx;
  const today = view.statements.filter(({ day }) => day === view.day);
  const mine = today.filter(({ seat }) => seat === me);
  const say = (claim: Statement["claim"], target: number | null): WerewolfMove => ({
    type: "say",
    claim,
    target,
  });
  const saidEver = (claim: Statement["claim"], target: number) =>
    view.statements.some((s) => s.seat === me && s.claim === claim && s.target === target);
  if (mine.length >= 2) return { type: "ready" };

  if (view.role === "seer") {
    const news = view.sightings.filter(({ target, wolf }) => {
      const claim = wolf ? "seenWolf" : "seenGood";
      return view.players[target]!.alive && !saidEver(claim, target);
    });
    const wolf = news.find((sighting) => sighting.wolf);
    if (wolf) return say("seenWolf", wolf.target);
    // Đã lộ mặt thì nói hết; chưa lộ thì chỉ nói khi bị dồn hoặc ván đã sâu.
    const revealed = view.statements.some((s) => s.seat === me && s.claim === "seenGood");
    const pressed = today.some(({ claim, target }) => claim === "suspect" && target === me);
    if (news[0] && (revealed || pressed || (view.day >= 3 && rng() < 0.5))) {
      return say("seenGood", news[0].target);
    }
  }

  const accuser = today.find(({ claim, target }) => claim === "seenWolf" && target === me);
  if (accuser && !mine.some(({ claim }) => claim === "innocent")) return say("innocent", null);

  if (view.role === "wolf") {
    const accuserOfPack = today.find(
      ({ claim, target }) =>
        claim === "seenWolf" && target !== null && view.players[target]!.role === "wolf",
    );
    const accusing = accuserOfPack?.seat;
    if (level !== "easy" && accusing !== undefined && accusing !== me) {
      const lie = view.players[accusing]!.alive && !saidEver("seenWolf", accusing);
      if (lie && rng() < 0.45) return say("seenWolf", accusing);
    }
  }
  if (view.role === "jester" && mine.length === 0 && rng() < 0.4) {
    return say("seenWolf", pickRandom(others(ctx), rng));
  }

  if (mine.length > 0 && rng() < 0.65) return { type: "ready" };
  if (rng() < 0.15) return { type: "ready" };
  const target =
    view.role === "wolf"
      ? wolfScapegoat(ctx).target
      : best(others(ctx), (seat) => suspicion(ctx)[seat]!);
  if (target === null) return { type: "ready" };
  if (!mine.some((s) => s.target === target)) return say("suspect", target);
  const doubt = suspicion(ctx, view.role === "wolf");
  const friend = best(others(ctx), (seat) => -doubt[seat]!);
  return friend !== null && friend !== target ? say("trust", friend) : { type: "ready" };
}

export function chooseWerewolfMove(
  view: WerewolfView,
  me: number,
  level: BotLevel,
  rng: Rng,
): WerewolfMove {
  const ctx: Context = { view, me, level, rng };
  switch (view.phase) {
    case "night":
      return chooseNight(ctx);
    case "witch":
      return choosePotion(ctx);
    case "discuss":
      return chooseTalk(ctx);
    case "vote":
      return chooseVote(ctx);
    case "hunter": {
      const doubt = suspicion(ctx);
      const target = best(others(ctx), (seat) => doubt[seat]!);
      return { type: "pick", target: target !== null && doubt[target]! > 8 ? target : null };
    }
    default:
      return { type: "ready" };
  }
}
