import { describe, expect, it } from "vitest";
import { fishing } from "./fishing/game";
import { band, create, tick, fishAt } from "./fishing/logic";
import { seededRng } from "./rng";

describe("fishing", () => {
  it("keeps bite times private and penalizes a premature hook", () => {
    const rng = seededRng(71);
    let s = create(2, 90, false, rng);
    s.frame.time = 0;
    s = tick(fishing.applyMove(s, 0, { cast: 3 }, rng), rng);
    for (const seat of [0, 1, null]) expect(fishing.viewFor(s, seat)).not.toHaveProperty("bites");
    for (let j = 0; j < 6; j++) s = tick(s, rng);
    s = tick(fishing.applyMove(s, 0, { pull: true }, rng), rng);
    expect(s.frame.players[0]!.phase).toBe("lost");
  });
  it("locks in a rare fish at cast time, rewards a streak and rests its lane", () => {
    const rng = seededRng(6);
    let s = create(2, 90, true, rng);
    s.frame.time = 399;
    const cast = s.frame.gold;
    expect(fishAt(s.frame, cast)).toBe(5);
    s = tick(fishing.applyMove(s, 0, { cast }, rng), rng);
    expect(fishAt(s.frame, cast)).toBe(cast);
    while (s.frame.time < s.bites[0]!) s = tick(s, rng);
    expect(s.frame.players[0]!.phase).toBe("bite");
    s = tick(fishing.applyMove(s, 0, { pull: true }, rng), rng);
    for (let j = 0; j < 130 && s.frame.players[0]!.phase === "reel"; j++) {
      const p = s.frame.players[0]!,
        pull = p.tension < band(p, s.frame.time, true).center;
      s = tick(fishing.applyMove(s, 0, { pull, calm: true }, rng), rng);
    }
    const p = s.frame.players[0]!;
    expect(p).toMatchObject({ fish: 5, count: 1, streak: 1, phase: "caught" });
    expect(p.score).toBeGreaterThan(240);
    expect(p.cool).toBeGreaterThan(s.frame.time);
    for (let j = 0; j < 24; j++) s = tick(s, rng);
    expect(tick(fishing.applyMove(s, 0, { cast }, rng), rng).frame.players[0]!.phase).toBe("ready");
  });
  it("loses the fish when tension stays too high", () => {
    const rng = seededRng(9);
    let s = create(2, 90, false, rng);
    s.frame.time = 0;
    s.frame.players[0]!.phase = "reel";
    for (let j = 0; j < 38; j++) s = tick(fishing.applyMove(s, 0, { pull: true }, rng), rng);
    expect(s.frame.players[0]!.phase).toBe("lost");
  });
});
