import { describe, it, expect } from "vitest";
import { seededRng } from "./rng";
import { create, END, PREP, enqueue, tick, view, step, cells, walls } from "./prophunt/logic";
import { prophunt } from "./prophunt/game";
import { think } from "./prophunt/bot";

function duel() {
  const s = create(2, 0, seededRng(7));
  s.time = PREP;
  s.players[0]!.at = 81;
  return s;
}
describe("prop hunt", () => {
  it("blinds seekers and spectators, then gives them indistinguishable props", () => {
    const s = duel();
    s.time = 0;
    for (const seat of [1, null]) {
      expect(view(s, seat).board).toEqual([]);
      expect(view(s, seat).allies).toEqual([]);
    }
    expect(tick(enqueue(s, 1, { dir: 1 })).players[1]!.at).toBe(82);
    s.time = PREP;
    const i = s.objects.findIndex(Boolean);
    const other = structuredClone(s);
    other.objects[81] = s.players[0]!.form;
    other.players[0]!.at = i;
    other.players[0]!.form = s.objects[i]!;
    other.objects[i] = 0;
    for (const seat of [1, null]) expect(view(s, seat)).toEqual(view(other, seat));
  });
  it("offers connected spawns with no overlaps for twelve seats", () => {
    const s = create(12, 0, seededRng(3));
    expect(new Set(s.players.map((p) => p.at)).size).toBe(12);
    for (const i of cells.filter((i) => i !== 82 && !walls.includes(i) && !s.objects[i]))
      expect(step(82, i, (b) => !!s.objects[b])).not.toBe(82);
  });
  it("blocks invalid moves, respects form cooldown and rotates roles", () => {
    expect(prophunt.moveSchema.safeParse({ dir: 2 }).success).toBe(false);
    expect(prophunt.moveSchema.safeParse({ target: 165 }).success).toBe(false);
    const s = duel(),
      next = tick(enqueue(s, 0, { action: "main" }));
    expect(next.players[0]!.form).not.toBe(s.players[0]!.form);
    expect(tick(enqueue(next, 0, { action: "main" })).players[0]!.form).toBe(next.players[0]!.form);
    expect(create(2, 1, seededRng(2)).players[0]!.hunter).toBe(true);
  });
  it("a decoy protects the hider, stays behind, then expires", () => {
    let s = duel();
    s.objects[80] = 0;
    s = tick(enqueue(enqueue(s, 0, { action: "skill" }), 1, { action: "main" }));
    expect(s.places).toBeNull();
    expect(view(s, 1).board[81]).toBe(0);
    s = tick(enqueue(s, 0, { dir: -1 }));
    expect(view(s, 1).board[81]).toBe(s.players[0]!.form);
    expect(view(s, null).board[80]).toBe(0);
    for (let i = 0; i < 70; i++) s = tick(s);
    expect(view(s, 1).board[81]).toBe(0);
    expect(view(s, 1).board[80]).toBeTruthy();
  });
  it("detects, catches and freezes final scores during celebration", () => {
    let s = tick(enqueue(duel(), 1, { action: "skill" }));
    expect(s.signals[0]?.kind).toBe("hot");
    s = tick(enqueue(s, 1, { action: "main" }));
    expect(s.places).toEqual([2, 1]);
    const timeout = duel();
    timeout.time = END - 1;
    const won = tick(timeout);
    expect(won.places).toEqual([1, 2]);
    expect(tick(enqueue(won, 1, { action: "main" })).places).toEqual([1, 2]);
  });
  it("hard hunters win more seeded duels than easy hunters", () => {
    function wins(level: "easy" | "hard") {
      let total = 0;
      for (let seed = 0; seed < 12; seed++) {
        const rng = seededRng(seed);
        let s = create(2, 0, rng);
        while (!s.places) {
          for (const i of [0, 1])
            s = enqueue(s, i, think(view(s, i), i === 0 ? "medium" : level, rng));
          s = tick(s);
        }
        if (s.places[1] === 1) total++;
      }
      return total;
    }
    expect(wins("hard")).toBeGreaterThan(wins("easy"));
  });
});
