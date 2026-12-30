import { describe, expect, it } from "vitest";
import { blocks } from "./blocks/game";
import { bag, create, spawn, tick, HEIGHT, EMPTY } from "./blocks/logic";
import { seededRng } from "./rng";

describe("gem duel", () => {
  it.each(bag)("commits to a landing for starting shape %s", (kind) => {
    const rng = seededRng(54);
    for (const level of ["easy", "medium", "hard"] as const) {
      let s = create(false, rng);
      s.frame.time = 0;
      Object.assign(s.frame.players[1]!, spawn(kind));
      for (let j = 0; j < 80 && s.frame.players[1]!.index === 1; j++) {
        const move = blocks.chooseMove({ state: s, seat: 1, level, rng });
        s = tick(blocks.applyMove(s, 1, move, rng), rng);
      }
      expect(s.frame.players[1]!.index).toBe(2);
    }
  });
  it("deals equal bags, conceals future pieces and permits a single swap per drop", () => {
    const rng = seededRng(8);
    let s = create(false, rng);
    s.frame.time = 0;
    const first = s.frame.players[0]!;
    expect(first).toEqual(s.frame.players[1]);
    for (const seat of [0, 1, null]) expect(blocks.viewFor(s, seat)).not.toHaveProperty("stock");
    for (let j = 0; j < 2; j++) s = tick(blocks.applyMove(s, 0, { action: "hold" }, rng), rng);
    expect(s.frame.players[0]).toMatchObject({
      held: first.kind,
      kind: first.next[0],
      swapped: true,
    });
  });
  it("cancels simultaneous attacks before sending any rubble", () => {
    const rng = seededRng(55);
    let s = create(true, rng);
    s.frame.time = 0;
    for (const p of s.frame.players) {
      Object.assign(p, spawn("4"));
      p.rows.splice(-2, 2, "111..1111", "111..1111");
    }
    s = tick({ ...s, inputs: [[{ action: "drop" }], [{ action: "drop" }]] }, rng);
    for (const p of s.frame.players) {
      expect(p).toMatchObject({ pending: 0, lines: 2, score: 405, energy: 4, combo: 1 });
      expect(p.rows).toEqual(Array(HEIGHT).fill(EMPTY));
    }
  });
  it("allows a shield before a two-drop deadline, then pushes rubble up", () => {
    const rng = seededRng(50);
    let s = create(false, rng);
    s.frame.time = 0;
    Object.assign(s.frame.players[0]!, { energy: 3, pending: 5, grace: 2 });
    for (const action of ["guard", "drop"] as const)
      s = tick(blocks.applyMove(s, 0, { action }, rng), rng);
    expect(s.frame.players[0]).toMatchObject({ energy: 0, pending: 2, grace: 1 });
    s = tick(blocks.applyMove(s, 0, { action: "drop" }, rng), rng);
    expect(s.frame.players[0]!.rows.at(-1)).toMatch(/^#*\.#*$/);
    expect(s.frame.players[0]!.pending).toBe(0);
  });
  it("caps queued movement and ranks top-out below a lower score", () => {
    const rng = seededRng(50);
    let s = create(false, rng);
    s.frame.time = 0;
    for (let j = 0; j < 20; j++) s = blocks.applyMove(s, 0, { action: "drop" }, rng);
    expect(s.inputs[0]).toHaveLength(4);
    for (let j = 0; j < 20 && !s.frame.places; j++)
      s = tick(blocks.applyMove(s, 0, { action: "drop" }, rng), rng);
    expect(s.frame.places).toEqual([2, 1]);
  });
});
