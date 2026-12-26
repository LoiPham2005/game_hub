import { randomInt } from "../rng";
import type { BotLevel, Rng } from "../types";
import type { WerewolfView } from "./game";
import { claimedRoles, type Statement, type WerewolfMove } from "./logic";
import { campOf, isWolf } from "./roles";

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

/** Phe mình, tính cả cặp đôi: không bao giờ hại những người này. */
function alliesOf({ view, me }: Pick<Context, "view" | "me">): Set<number> {
  const allies = new Set(
    view.notes.flatMap((note) => (note.type === "lover" ? [note.target] : [])),
  );
  if (view.role !== null && campOf(view.role) === "wolves") {
    view.players.forEach(({ role }, seat) => {
      if (isWolf(role) && seat !== me) allies.add(seat);
    });
  }
  return allies;
}

/** Người từng tự nhận tiên tri (nói đã soi ai đó). */
function seerClaimants(statements: Statement[]): number[] {
  const reports = statements.filter(({ claim }) => claim === "seenWolf" || claim === "seenGood");
  return [...new Set(reports.map(({ seat }) => seat))];
}

/** Mức nghi từng người là sói. `asOutsider`: bỏ qua điều riêng mình biết, để sói đoán dân nghĩ gì. */
function suspicion({ view, me }: Context, asOutsider = false): number[] {
  const { players, statements, voteHistory, day, deck } = view;
  const own = asOutsider ? "villager" : view.role;
  const notes = asOutsider ? [] : view.notes;
  // Chỉ vai của người chết là ai cũng biết; vai đồng bọn thì sói phải giả vờ không biết.
  const roleOf = (seat: number) =>
    asOutsider && players[seat]!.alive ? null : players[seat]!.role;
  const wolfish = (seat: number) => {
    const role = roleOf(seat);
    return role === null ? null : isWolf(role);
  };
  const claimants = seerClaimants(statements);
  const score = players.map((_, seat) => hunch(me, seat, view));

  for (const note of notes) {
    if (note.type === "seen") {
      // Ván có Sói Ẩn thì soi ra "không phải sói" cũng chưa chắc.
      score[note.target]! += note.wolf ? 200 : deck.includes("shadow") ? -45 : -90;
    } else if (note.type === "glimpsed") {
      const [a, b] = note.targets;
      for (const [seat, other] of [
        [a, b],
        [b, a],
      ] as const) {
        const cleared = wolfish(other);
        score[seat]! += cleared === null ? 32 : cleared ? -10 : 200;
      }
    } else if (note.type === "compared") {
      const [a, b] = note.targets;
      for (const [seat, other] of [
        [a, b],
        [b, a],
      ] as const) {
        const known = wolfish(other);
        if (known === null) score[seat]! += note.same ? -4 : 14;
        else score[seat]! += known === note.same ? 90 : -40;
      }
    }
  }

  for (const { seat, claim, target, day: said } of statements) {
    if (target === null) continue;
    if (claim === "seenWolf" || claim === "seenGood") {
      const role = roleOf(seat);
      if (target === seat) continue;
      const trust =
        own === "seer" ? 0 : role ? (role === "seer" ? 2 : -0.4) : claimants.length > 1 ? 0.5 : 1;
      if (target === me && !asOutsider) {
        if (claim === "seenWolf" && !isWolf(own)) score[seat]! += 70;
      } else {
        score[target]! += trust * (claim === "seenWolf" ? 55 : -30);
      }
    } else if (wolfish(target)) {
      score[seat]! += claim === "trust" ? 10 : -8;
    } else if (said === day && seat !== me) {
      score[target]! += claim === "suspect" ? 2 : -2;
      if (target === me && claim === "suspect") score[seat]! += 4;
    }
  }
  // Mình là tiên tri thật thì ai khác nhận tiên tri là nói dối.
  if (own === "seer") for (const seat of claimants) if (seat !== me) score[seat]! += 60;

  // Hai người cùng nhận một vai chỉ có một, hoặc nhận vai của người đã chết: có kẻ nói dối.
  const claims = claimedRoles(statements);
  for (const [seat, role] of claims) {
    if (role === "villager" || roleOf(seat)) continue;
    const isTaken = players.some((player, other) => other !== seat && player.role === role);
    if (role === own && seat !== me) score[seat]! += 70;
    else if (isTaken && role !== "wolf") score[seat]! += 60;
    else if ([...claims].some(([other, claimed]) => other !== seat && claimed === role)) {
      score[seat]! += 16;
    } else score[seat]! -= 7;
  }

  for (const { votes } of voteHistory) {
    votes.forEach((vote, seat) => {
      if (typeof vote !== "number") return;
      const role = roleOf(vote);
      if (isWolf(role)) score[seat]! -= 12;
      else if (role && role !== "jester") score[seat]! += 6;
    });
  }
  players.forEach(({ alive, role }, seat) => {
    if (!role || (asOutsider && alive && role !== "mayor" && seat !== view.pardoned)) return;
    // Trưởng làng và hoàng tử lộ mặt rồi, nhưng vẫn có thể đã bị biến thành sói.
    const isPublic = alive && (role === "mayor" || seat === view.pardoned);
    if (isPublic && !isWolf(role)) score[seat]! -= 60;
    else score[seat] = isWolf(role) ? 200 : -200;
  });
  for (const ally of asOutsider ? [] : alliesOf({ view, me })) score[ally] = -150;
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

/** Hai người khác nhau theo điểm giảm dần. */
function bestTwo(seats: number[], score: (seat: number) => number): number[] {
  const values = new Map(seats.map((seat) => [seat, score(seat)]));
  return seats.toSorted((a, b) => values.get(b)! - values.get(a)!).slice(0, 2);
}

function chooseNight(ctx: Context): WerewolfMove {
  const { view, me, level, rng } = ctx;
  const seats = others(ctx);
  const claimants = seerClaimants(view.statements);
  const isEasy = level === "easy";
  const pick = (target: number | null): WerewolfMove => ({ type: "pick", target });
  const allies = alliesOf(ctx);
  const foes = seats.filter((seat) => !allies.has(seat));

  if (isWolf(view.role)) {
    // Phép biến người chỉ có một lần: để dành thì dễ chết phí.
    const infect = view.canInfect && rng() < (isEasy ? 0.3 : 0.55);
    const bite = (target: number | null): WerewolfMove =>
      infect && target !== null ? { type: "pick", target, infect } : pick(target);
    // Đồng bọn đã chọn thì theo, để không chia phiếu.
    const agreed = view.wolfPicks?.find((target) => target !== null);
    if (agreed != null && !allies.has(agreed)) return bite(agreed);
    if (isEasy) return bite(pickRandom(foes, rng));
    const doubt = suspicion(ctx, true);
    const claims = claimedRoles(view.statements);
    // Cắn người nhận tiên tri trước, rồi tới người ít bị nghi (để dành người bị nghi cho làng treo).
    return bite(
      best(
        foes,
        (seat) =>
          (claimants.includes(seat) ? 60 : 0) +
          (seat === view.mayor ? 22 : 0) +
          (claims.has(seat) ? 8 : 0) -
          doubt[seat]! +
          rng() * 18,
      ),
    );
  }

  const doubt = isEasy ? seats.concat(me).map(() => 0) : suspicion(ctx);
  const suspect = (seat: number) => (isEasy ? rng() : doubt[seat]! + rng() * 6);
  switch (view.role) {
    case "seer": {
      const seen = new Set(
        view.notes.flatMap((note) => (note.type === "seen" ? [note.target] : [])),
      );
      const unseen = seats.filter((seat) => !seen.has(seat));
      return pick(best(unseen.length > 0 ? unseen : seats, suspect));
    }
    case "detective": {
      if (seats.length < 2) return pick(null);
      // So người đáng nghi nhất với người đáng tin nhất thì kết quả mới nói lên điều gì.
      const [top] = bestTwo(seats, suspect);
      const [low] = bestTwo(
        seats.filter((seat) => seat !== top),
        (seat) => -suspect(seat),
      );
      return { type: "pair", targets: [top!, low!] };
    }
    case "cupid":
      return { type: "pair", targets: bestTwo([...seats, me], () => rng()) };
    case "piper": {
      const free = seats.filter((seat) => !view.charmed.includes(seat));
      return free.length === 0 ? pick(null) : { type: "pair", targets: bestTwo(free, () => rng()) };
    }
    case "girl":
      return rng() < (isEasy ? 0.7 : 0.5) ? { type: "peek" } : pick(null);
    case "priest": {
      const target = best(foes, suspect);
      const isSure = target !== null && doubt[target]! >= (level === "hard" ? 60 : CERTAIN);
      return pick(isSure || (isEasy && rng() < 0.15) ? target : null);
    }
    case "killer":
      // Bớt người nhận vai mạnh trước, rồi tới người ít bị nghi.
      return pick(
        best(foes, (seat) => (claimants.includes(seat) ? 40 : 0) - doubt[seat]! + rng() * 20),
      );
    case "silencer":
      return pick(
        best(
          foes.filter((seat) => seat !== view.barred),
          suspect,
        ),
      );
    default: {
      const allowed = [...seats, me].filter((seat) => seat !== view.barred);
      if (isEasy) return pick(pickRandom(allowed, rng));
      return pick(
        best(
          allowed,
          (seat) =>
            (claimants.includes(seat) ? 45 : 0) +
            (seat === view.mayor ? 15 : 0) -
            Math.max(-40, doubt[seat]!) +
            rng() * 25,
        ),
      );
    }
  }
}

function choosePotion(ctx: Context): WerewolfMove {
  const { view, me, level, rng } = ctx;
  const { victim, heal, poison, doomed } = view.witch!;
  const doubt = suspicion(ctx);
  const worth =
    victim === me ||
    (victim !== null && alliesOf(ctx).has(victim)) ||
    (victim !== null && seerClaimants(view.statements).includes(victim));
  const save =
    heal &&
    !doomed &&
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
  const allies = alliesOf(ctx);
  const prey = others(ctx).filter((seat) => !allies.has(seat));
  return { target: best(prey, (seat) => doubt[seat]!), doubt };
}

function chooseVote(ctx: Context): WerewolfMove {
  const { view, level, rng } = ctx;
  const seats = others(ctx);
  const vote = (target: number | null): WerewolfMove => ({ type: "vote", target });
  const allies = alliesOf(ctx);
  const foes = seats.filter((seat) => !allies.has(seat));
  if (level === "easy" && rng() < 0.4) return vote(pickRandom(foes, rng));
  const crowd = (seat: number) => view.votes.filter((ballot) => ballot === seat).length * 4;

  if (campOf(view.role!) === "wolves") {
    const { doubt } = wolfScapegoat(ctx);
    const doomed = best(seats, (seat) => doubt[seat]! + crowd(seat))!;
    // Đồng bọn đã lộ hẳn thì bỏ phiếu theo làng cho khỏi bị nghi lây.
    const abandon = level === "hard" && doubt[doomed]! + crowd(doomed) > 55;
    const pool = abandon ? seats : foes;
    return vote(best(pool, (seat) => doubt[seat]! + crowd(seat)));
  }
  if (view.role === "jester") return vote(pickRandom(foes, rng));
  const doubt = suspicion(ctx);
  const target = best(foes, (seat) => doubt[seat]! + crowd(seat));
  if (target === null) return vote(null);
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
  if (mine.length >= 2 || view.muted === me) return { type: "ready" };
  const isEvil = campOf(view.role!) === "wolves";

  if (view.role === "seer") {
    const news = view.notes.flatMap((note) => {
      if (note.type !== "seen" || !view.players[note.target]!.alive) return [];
      return saidEver(note.wolf ? "seenWolf" : "seenGood", note.target) ? [] : [note];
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
  const heat = today.filter(({ claim, target }) => claim === "suspect" && target === me).length;
  // Bị dồn thì khai vai: dân nói thật, phe khác mượn một vai trong ván.
  const hasClaimed = claimedRoles(view.statements).has(me);
  if ((accuser || heat >= 2) && !hasClaimed && level !== "easy" && rng() < 0.6) {
    const isHonest = campOf(view.role!) === "village";
    const covers = view.deck.filter((role) => campOf(role) === "village" && role !== "mayor");
    const role = isHonest ? view.role! : (covers[randomInt(rng, covers.length)] ?? "villager");
    return { type: "say", claim: "role", target: null, role };
  }
  if (accuser && !mine.some(({ claim }) => claim === "innocent")) return say("innocent", null);

  if (isEvil) {
    const accuserOfPack = today.find(
      ({ claim, target }) =>
        claim === "seenWolf" && target !== null && isWolf(view.players[target]!.role),
    );
    const accusing = accuserOfPack?.seat;
    if (level !== "easy" && accusing !== undefined && accusing !== me) {
      const lie = view.players[accusing]!.alive && !saidEver("seenWolf", accusing);
      if (lie && rng() < 0.45) return say("seenWolf", accusing);
    }
  }
  if (view.role === "jester" && mine.length === 0 && rng() < 0.12) {
    return say("seenWolf", pickRandom(others(ctx), rng));
  }

  if (mine.length > 0 && rng() < 0.65) return { type: "ready" };
  if (rng() < 0.15) return { type: "ready" };
  const target = isEvil
    ? wolfScapegoat(ctx).target
    : best(others(ctx), (seat) => suspicion(ctx)[seat]!);
  if (target === null) return { type: "ready" };
  if (!mine.some((s) => s.target === target)) return say("suspect", target);
  const doubt = suspicion(ctx, isEvil);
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
      const allies = alliesOf(ctx);
      const target = best(
        others(ctx).filter((seat) => !allies.has(seat)),
        (seat) => doubt[seat]!,
      );
      return { type: "pick", target: target !== null && doubt[target]! > 8 ? target : null };
    }
    default:
      return { type: "ready" };
  }
}
