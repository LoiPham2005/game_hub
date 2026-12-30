import { describe, it, expect } from "vitest";
import { createRoomSchema } from "@/schemas/game.schema";
import { isCoop } from "./catalog";
import { seededRng } from "./rng";
import { think } from "./zombie/bot";
import { zombie } from "./zombie/game";
import {
  create,
  distance,
  enqueue,
  MAX_WAVE,
  PREP,
  tick,
  view,
  type Enemy,
  type State,
  type Move,
} from "./zombie/logic";

const enemy = (x: number, z: number): Enemy => ({
  x,
  z,
  id: 1,
  kind: "walker",
  hp: 52,
  max: 52,
  aim: 0,
  attack: 0,
  special: 0,
});
const advance = (s: State, action?: Move["action"]) =>
  tick(enqueue(s, 0, { x: 0, z: 0, action }), seededRng(1));
describe("zombie survival", () => {
  it("accepts a lone survivor without changing other games' minimums", () => {
    const input = { gameId: "zombie", capacity: 1, mode: "solo" };
    expect(createRoomSchema.safeParse(input).success).toBe(true);
    expect(createRoomSchema.safeParse({ ...input, gameId: "caro" }).success).toBe(false);
    expect(isCoop("zombie", {})).toBe(true);
    expect(zombie.moveSchema.safeParse({ x: 3, z: 0 }).success).toBe(false);
    expect(zombie.optionsSchema.safeParse({ waves: 15 }).success).toBe(false);
  });
  it("limits diagonal speed and keeps queued actions on movement updates", () => {
    const s = create(1, 5);
    const a = tick(
      enqueue(enqueue(s, 0, { x: 0, z: 0, action: "switch" }), 0, { x: 1, z: 1 }),
      seededRng(2),
    );
    expect(distance(s.players[0]!, a.players[0]!)).toBeCloseTo(0.43);
    expect(a.players[0]!.gun).toBe(1);
    expect(view(a)).not.toHaveProperty("inputs");
  });
  it("fires a cone in front and a rail through a line, never behind", () => {
    const s = create(1, 5);
    s.foes = [enemy(0, 2), enemy(1.4, 3), enemy(0, 10), enemy(0, -3)];
    s.players[0]!.gun = 1;
    expect(advance(s).players[0]!.kills).toBe(2);
    s.players[0]!.gun = 2;
    const next = advance(s);
    expect(next.players[0]!.kills).toBe(2);
    expect(next.foes.every((e) => e.z < 0 || e.x > 1)).toBe(true);
  });
  it("shares credits, applies upgrades only when paid and caps level", () => {
    const s = create(2, 5);
    s.foes = [enemy(1, 2), enemy(2, 2), enemy(2, 1)];
    const a = advance(s, "grenade");
    expect(a.players.map((p) => p.cash)).toEqual([6, 6]);
    expect(advance(a, "upgrade").players[0]!.level).toBe(1);
    a.players[0]!.cash = 30;
    expect(advance(a, "upgrade").players[0]).toMatchObject({ cash: 0, level: 2 });
    a.players[0]!.level = 5;
    a.players[0]!.cash = 1000;
    expect(advance(a, "upgrade").players[0]!.level).toBe(5);
  });
  it("barricades stop bites, take damage and respect recharge", () => {
    const s = create(1, 5);
    s.foes = [enemy(0, 0.8)];
    const a = advance(s, "wall");
    expect(a.players[0]!.hp).toBe(100);
    expect(a.walls[0]!.hp).toBeLessThan(120);
    expect(advance(a, "wall").walls).toHaveLength(1);
    expect(advance(s).players[0]!.hp).toBeLessThan(100);
  });
  it("requires an uninterrupted rescue and heals from a kit", () => {
    let s = create(2, 5);
    s.players[1]!.hp = 0;
    s.players[1]!.z = 1;
    for (let n = 0; n < 14; n++) s = advance(s);
    expect(s.players[1]!.hp).toBe(0);
    s.players[1]!.z = -4;
    s = advance(s);
    expect(s.players[1]!.rescue).toBe(0);
    s.players[1]!.z = 1;
    for (let n = 0; n < 15; n++) s = advance(s);
    expect(s.players[1]!.hp).toBe(55);
    s.kits = [{ x: 0, z: 1 }];
    expect(advance(s).players[1]!.hp).toBe(90);
  });
  it("spawns a boss on five and ten and warns before the slam", () => {
    for (const wave of [5, 10]) {
      const s = create(1, 10);
      s.wave = wave - 1;
      s.remaining = 0;
      let a = advance(s);
      expect(a.wave).toBe(wave);
      for (let n = 0; n < PREP; n++) a = advance(a);
      const boss = a.foes[0]!;
      expect(boss.kind).toBe("boss");
      boss.special = 0;
      a = advance(a);
      expect(a.zones[0]?.due).toBe(a.time + 15);
      expect(a.players[0]!.hp).toBe(100);
    }
  });
  it("ends for everyone on extraction, timeout or team wipe", () => {
    const s = create(3, 5);
    s.wave = 5;
    s.remaining = 0;
    expect(advance(s).places).toEqual([1, 1, 1]);
    s.time = s.start + MAX_WAVE;
    expect(advance(s).places).toEqual([2, 2, 2]);
    s.time = 0;
    s.players.forEach((p) => (p.hp = 0));
    expect(advance(s).places).toEqual([2, 2, 2]);
  });
  it("keeps ten waves winnable with a solo survivor", () => {
    const outcomes = Array.from({ length: 6 }, (_, seed) => {
      const rng = seededRng(seed);
      let s = create(1, 10);
      while (!s.places) s = tick(enqueue(s, 0, think(s, 0, "hard")), rng);
      return s.places[0];
    });
    expect(outcomes).toContain(1);
  });
  it("hard squads survive more seeded runs than easy squads", () => {
    function wins(level: "easy" | "hard") {
      let total = 0;
      for (let seed = 0; seed < 8; seed++) {
        let s = create(3, 5);
        const rng = seededRng(seed);
        while (!s.places) {
          for (const i of zombie.realtime!.idleSeats(s)) s = enqueue(s, i, think(s, i, level));
          s = tick(s, rng);
        }
        if (s.places[0] === 1) total++;
      }
      return total;
    }
    expect(wins("hard")).toBeGreaterThan(wins("easy"));
  });
});
