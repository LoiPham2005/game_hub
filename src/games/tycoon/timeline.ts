import type { Lot, TycoonEvent, TycoonView } from "./logic";

/** Thời gian chiếu từng việc. Server chờ đúng quãng này mới tính giờ lượt sau. */
export const STEP_MS = 190;

const DURATION: Record<Exclude<TycoonEvent["type"], "move">, number> = {
  roll: 1300,
  pay: 900,
  buy: 750,
  takeover: 1300,
  build: 850,
  damage: 1300,
  set: 1500,
  card: 2800,
  jail: 1200,
  stay: 900,
  freed: 900,
  sell: 800,
  bankrupt: 2000,
  fever: 2400,
};

export const eventMs = (event: TycoonEvent): number =>
  event.type === "move" ? event.path.length * STEP_MS + 120 : DURATION[event.type];

export const eventsMs = (events: readonly TycoonEvent[]): number =>
  events.reduce((sum, event) => sum + eventMs(event), 0);

/** Phần của bàn cờ đổi dần theo từng việc được chiếu. */
export type Scene = {
  positions: number[];
  jailed: boolean[];
  out: boolean[];
  money: number[];
  pot: number;
  lots: Lot[];
};

export const sceneOf = (view: TycoonView): Scene => ({
  positions: view.players.map((player) => player.position),
  jailed: view.players.map((player) => player.jail > 0),
  out: view.players.map((player) => player.out !== null),
  money: view.players.map((player) => player.money),
  pot: view.pot,
  lots: view.lots,
});

const withAt = <T>(list: T[], index: number, value: T): T[] =>
  list.map((item, i) => (i === index ? value : item));

/** Khung cảnh sau khi một việc xảy ra. */
export function replay(scene: Scene, event: TycoonEvent, jail: number): Scene {
  const next: Scene = { ...scene, money: event.money, pot: event.pot };
  const setLot = (tile: number, patch: Partial<Lot>) => {
    next.lots = withAt(next.lots, tile, { ...next.lots[tile]!, ...patch });
  };
  switch (event.type) {
    case "move":
      next.positions = withAt(scene.positions, event.seat, event.path.at(-1)!);
      break;
    case "jail":
      next.positions = withAt(scene.positions, event.seat, jail);
      next.jailed = withAt(scene.jailed, event.seat, true);
      break;
    case "freed":
      next.jailed = withAt(scene.jailed, event.seat, false);
      break;
    case "buy":
    case "takeover":
      setLot(event.tile, { owner: event.seat });
      break;
    case "build":
    case "damage":
      setLot(event.tile, { level: event.level });
      break;
    case "sell":
      for (const tile of event.tiles) setLot(tile, { owner: null, level: 0 });
      break;
    case "bankrupt":
      next.out = withAt(scene.out, event.seat, true);
      next.jailed = withAt(scene.jailed, event.seat, false);
      break;
  }
  return next;
}
