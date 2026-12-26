import { describe, expect, it } from "vitest";
import { endOf } from "@/components/games/boards/artillery/playback";
import { artillery } from "./artillery/game";
import {
  CALM_ROUNDS,
  createArtilleryState,
  placesOf,
  playShot,
  type ArtilleryMove,
  type ArtilleryState,
} from "./artillery/logic";
import { MAP_IDS, WIDTH, type MapId } from "./artillery/maps";
import { MAX_WALK, walk } from "./artillery/physics";
import { Terrain } from "./artillery/terrain";
import { BLASTS, FULL_RAGE, METEORS, WEAPON_IDS } from "./artillery/weapons";
import { seededRng } from "./rng";
import type { BotLevel } from "./types";

const FLAT = 600;
/** Sân phẳng lì, hai người đứng cách nhau 600. */
function flat(changes: Partial<ArtilleryState> = {}): ArtilleryState {
  const state = createArtilleryState(2, "terrace", 0, seededRng(1));
  const columns = WIDTH / 10 + 1;
  const [a, b] = state.players;
  return {
    ...state,
    layers: [{ from: 0, top: Array(columns).fill(FLAT), bottom: Array(columns).fill(1000) }],
    players: [
      { ...a!, x: 600, y: FLAT, rage: 0 },
      { ...b!, x: 1200, y: FLAT, rage: 0 },
    ],
    wind: 0,
    ...changes,
  };
}
const shoot = (state: ArtilleryState, move: Partial<ArtilleryMove>, seed = 3) =>
  playShot(
    state,
    { x: state.players[state.turn]!.x, angle: 45, power: 56, weapon: "shell", ...move },
    seededRng(seed),
  );
/** Lực vừa đủ để viên đạn 45 độ rơi trúng người đứng cách 600. */
const onTarget = 54.6;

describe("terrain", () => {
  it("digs round holes and finds the ground below them", () => {
    const terrain = new Terrain(flat().layers, [[900, FLAT, 40]]);
    expect(terrain.solid(900, FLAT + 30)).toBe(false);
    expect(terrain.solid(900, FLAT + 50)).toBe(true);
    expect(terrain.groundBelow(900, 0)).toBe(FLAT + 40);
    expect(terrain.groundBelow(700, 0)).toBe(FLAT);
    expect(terrain.groundBelow(-5, 0)).toBeNull();
    expect(terrain.normalAt(700, FLAT)[1]).toBeLessThan(-0.9);
  });

  it.each(MAP_IDS)("puts everyone on dry ground on the %s map", (map) => {
    for (let seed = 0; seed < 60; seed++) {
      const { players, layers, waterline } = createArtilleryState(4, map, 0, seededRng(seed));
      const terrain = new Terrain(layers, []);
      for (const { x, y } of players) {
        expect(terrain.solid(x, y + 1)).toBe(true);
        expect(terrain.solid(x, y - 30)).toBe(false);
        expect(y).toBeLessThan(waterline - 60);
      }
      const xs = players.map(({ x }) => x).sort((a, b) => a - b);
      xs.slice(1).forEach((x, index) => expect(x - xs[index]!).toBeGreaterThan(150));
    }
  });
});

describe("walking", () => {
  const terrain = new Terrain(flat().layers, []);
  const from = { x: 600, y: FLAT };

  it("stops at the step limit, at other fighters and at walls", () => {
    expect(walk(terrain, from, 1500, []).at(-2)).toBe(600 + MAX_WALK);
    expect(walk(terrain, from, 1500, [{ x: 700, y: FLAT }]).at(-2)).toBeLessThan(700 - 30);
    const pit = new Terrain(flat().layers, [[680, FLAT, 60]]);
    // Xuống hố thì được, leo ngược vách hố thì không.
    const stuck = walk(pit, from, 1500, []).at(-2)!;
    expect(stuck).toBeGreaterThan(680);
    expect(stuck).toBeLessThan(740);
  });

  it("lands on the same spot when the client sends that spot back", () => {
    for (let seed = 0; seed < 40; seed++) {
      const state = createArtilleryState(2, "moon", 0, seededRng(seed));
      const land = new Terrain(state.layers, []);
      const me = state.players[0]!;
      const local = walk(land, me, me.x + 97.3, [state.players[1]!]);
      const sent = walk(land, me, local.at(-2)!, [state.players[1]!]);
      expect(sent).toEqual(local);
    }
  });
});

describe("shooting", () => {
  it("hurts, digs, pushes and passes the turn", () => {
    const next = shoot(flat(), { power: onTarget });
    const [me, foe] = next.players;
    expect(foe!.hp).toBeLessThan(100);
    expect(foe!.hp).toBeGreaterThanOrEqual(100 - Math.round(BLASTS.shell.damage * 1.2));
    expect(me).toMatchObject({ hp: 100, angle: 45, dealt: 100 - foe!.hp });
    expect(foe!.rage).toBeGreaterThan(me!.rage);
    expect(foe!.x).not.toBe(1200);
    expect(next.craters).toHaveLength(1);
    expect(next).toMatchObject({ turn: 1, seq: 1, round: 1, turnCount: 1 });
    expect(shoot(next, { angle: 90 }).round).toBe(2);
  });

  it("lets the wind carry the shell", () => {
    const landing = (wind: number) => shoot(flat({ wind }), { angle: 70 }).craters[0]![0];
    expect(landing(7)).toBeGreaterThan(landing(0) + 40);
    expect(landing(-7)).toBeLessThan(landing(0) - 40);
  });

  it("spends special ammo and refuses it when there is none", () => {
    const state = flat();
    expect(shoot(state, { weapon: "triple" }).players[0]!.ammo.triple).toBe(1);
    expect(shoot(state, { weapon: "triple" }).show!.shells).toHaveLength(3);
    state.players[0]!.ammo.drill = 0;
    expect(() => shoot(state, { weapon: "drill" })).toThrow("invalidMove");
    expect(() => shoot(state, { weapon: "storm" })).toThrow("invalidMove");
  });

  it("calls the meteor storm with a full rage bar and empties it", () => {
    const state = flat();
    state.players[0]!.rage = FULL_RAGE;
    const next = shoot(state, { weapon: "storm", power: onTarget });
    expect(next.show!.shells.filter(({ kind }) => kind === "meteor")).toHaveLength(METEORS);
    expect(next.players[0]!.rage).toBeLessThan(FULL_RAGE);
    expect(next.players[1]!.hp).toBeLessThan(100);
  });

  it("drills under the surface and bounces off it", () => {
    const drill = shoot(flat(), { weapon: "drill", angle: 80, power: 60 });
    expect(drill.craters[0]![1]).toBeGreaterThan(FLAT + 50);
    const bounce = shoot(flat(), { weapon: "bouncer", angle: 70, power: 40 });
    expect(bounce.show!.events.filter(({ type }) => type === "bounce")).toHaveLength(3);
  });

  it("flies the shooter to where the kite lands without hurting anyone", () => {
    const next = shoot(flat(), { weapon: "kite", angle: 45, power: 40 });
    expect(next.players[0]!.x).toBeGreaterThan(800);
    expect(next.players[0]!.y).toBe(FLAT);
    expect(next.players.map(({ hp }) => hp)).toEqual([100, 100]);
    expect(next.craters).toHaveLength(0);
  });

  it("opens a crate that is walked over", () => {
    const state = flat({ crates: [{ id: 9, kind: "heal", x: 660, y: FLAT }] });
    state.players[0]!.hp = 50;
    const next = shoot(state, { x: 700, power: onTarget });
    expect(next.players[0]).toMatchObject({ x: 700, hp: 75 });
    expect(next.crates.some(({ id }) => id === 9)).toBe(false);
  });

  it("drowns whoever loses the ground they stand on", () => {
    const state = flat();
    // Khối đất mỏng dưới chân người thứ hai: một phát là thủng.
    state.layers = [
      { from: 0, top: Array(90).fill(FLAT), bottom: Array(90).fill(1000) },
      { from: 117, top: Array(7).fill(FLAT), bottom: Array(7).fill(FLAT + 12) },
    ];
    const next = shoot(state, { weapon: "drill", power: onTarget });
    expect(next.show!.events).toContainEqual(
      expect.objectContaining({ type: "out", how: "water" }),
    );
    expect(next.finished).toBe(true);
    expect(artillery.result(next)).toEqual({ places: [1, 2] });
  });
});

describe("the end of a game", () => {
  it("raises the water after the calm rounds until someone wins", () => {
    let state = flat({ round: CALM_ROUNDS });
    state.players[1]!.x = 1700;
    const level = state.waterline;
    // Không ai chịu bắn trúng ai.
    for (let turn = 0; turn < 60 && !state.finished; turn++) {
      state = shoot(state, { angle: state.turn === 0 ? 170 : 10, power: 100 }, turn);
    }
    expect(state.waterline).toBeLessThan(level);
    expect(state.finished).toBe(true);
  });

  it("ranks by how long everyone lasted and ties those who fell together", () => {
    const player = flat().players[0]!;
    const fallen = (outAt: number) => ({ ...player, hp: 0, outAt });
    expect(placesOf({ players: [fallen(4), player, fallen(9), fallen(4)] })).toEqual([3, 1, 2, 3]);
  });
});

/** Trình duyệt chỉ có `show` để diễn lại, nên chiếu xong phải khớp hẳn với state. */
describe("replay", () => {
  it.each(MAP_IDS)("ends exactly where the server ended on the %s map", (map: MapId) => {
    const rng = seededRng(11);
    for (let game = 0; game < 3; game++) {
      let state = createArtilleryState(3, map, 0, rng);
      while (!state.finished) {
        const move = artillery.chooseMove({ state, seat: state.turn, level: "medium", rng });
        const usable = WEAPON_IDS[Math.floor(rng() * 5)]!;
        if (usable !== "shell" && usable !== "storm") {
          if (state.players[state.turn]!.ammo[usable] > 0) move.weapon = usable;
        }
        const next = playShot(state, move, rng);
        const { events, bodies, shells, ms } = next.show!;
        const seen = state.players.map(({ x, y, hp }) => ({ x, y, hp, at: 0 }));
        const craters = [...state.craters];
        expect(events.map(({ at }) => at)).toEqual(
          events.map(({ at }) => at).sort((a, b) => a - b),
        );
        for (const body of bodies) {
          const [x, y] = body.points.slice(-2) as [number, number];
          Object.assign(seen[body.seat]!, { x, y, at: endOf(body) });
        }
        for (const event of events) {
          if (event.type === "blast") {
            craters.push([event.x, event.y, BLASTS[event.kind].crater]);
            for (const { seat, hp } of event.hits) seen[seat]!.hp = hp;
          } else if (event.type === "crate") seen[event.seat]!.hp = event.hp;
          else if (event.type === "out") seen[event.seat]!.hp = 0;
          else if (event.type === "teleport" && event.at >= seen[event.seat]!.at) {
            Object.assign(seen[event.seat]!, { x: event.x, y: event.y });
          }
        }
        expect(craters).toEqual(next.craters);
        next.players.forEach(({ x, y, hp }, seat) => {
          expect(seen[seat]!.hp).toBe(hp);
          if (hp === 0) return;
          expect(Math.abs(seen[seat]!.x - x)).toBeLessThan(1.5);
          expect(Math.abs(seen[seat]!.y - y)).toBeLessThan(1.5);
        });
        for (const track of [...shells, ...bodies]) expect(endOf(track)).toBeLessThanOrEqual(ms);
        state = next;
      }
    }
  });
});

describe("bots", () => {
  it("aim better at higher levels", () => {
    const hitRate = (level: BotLevel) => {
      const rng = seededRng(21);
      let hits = 0;
      for (let round = 0; round < 60; round++) {
        const state = createArtilleryState(2, "terrace", 0, rng);
        const move = artillery.chooseMove({ state, seat: 0, level, rng });
        hits += playShot(state, move, rng).players[1]!.hp < 100 ? 1 : 0;
      }
      return hits / 60;
    };
    const [easy, medium, hard] = [hitRate("easy"), hitRate("medium"), hitRate("hard")];
    expect(easy).toBeLessThan(medium);
    expect(medium).toBeLessThan(hard);
    expect(hard).toBeGreaterThan(0.5);
  });
});
