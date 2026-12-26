import type { BotLevel, Rng } from "../types";
import { TILES, groupTiles } from "./board";
import {
  BAIL,
  baseRent,
  buildCost,
  buildableLots,
  lotsOf,
  rentOf,
  sellPrice,
  suggestSale,
  takeoverPrice,
  totalDue,
  type TycoonMove,
  type TycoonView,
} from "./logic";

/** Khả năng đổ ra tổng 2..12 bằng hai xúc xắc, tính theo phần 36. */
const ODDS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
/** Mức vừa đi ẩu như mức dễ với tỉ lệ này. */
const SLIP_RATE = 0.6;

/** Tiền thuê trung bình phải trả ở lần đổ tới. */
function danger(state: TycoonView, seat: number): number {
  let expected = 0;
  for (let sum = 2; sum <= 12; sum++) {
    const tile = (state.players[seat]!.position + sum) % TILES.length;
    const { owner } = state.lots[tile]!;
    if (owner !== null && owner !== seat) expected += (rentOf(state, tile) * ODDS[sum]!) / 36;
  }
  return expected;
}

const pick = <T>(items: readonly T[], rng: Rng): T => items[Math.floor(rng() * items.length)]!;

/** Mức dễ: thích thì mua, thích thì xây. */
function chooseCarelessly(state: TycoonView, seat: number, rng: Rng): TycoonMove {
  const player = state.players[seat]!;
  switch (state.phase) {
    case "debt":
      return { type: "sell", tiles: sellInOrder(state, seat) };
    case "buy":
      return { type: rng() < 0.65 ? "buy" : "skip" };
    case "takeover":
      return {
        type:
          player.money > takeoverPrice(state, player.position) + 300 && rng() < 0.15
            ? "takeover"
            : "skip",
      };
    case "roll": {
      const options = buildableLots(state);
      if (options.length > 0 && rng() < 0.45) return { type: "build", tile: pick(options, rng) };
      if (player.jail > 0 && player.passes > 0) return { type: "pass" };
      return { type: "roll" };
    }
  }
}

/** Tính toán: giữ tiền phòng thân, xây chỗ tăng tiền thuê nhiều nhất, chỉ mua lại khi đủ bộ màu. */
function chooseCarefully(state: TycoonView, seat: number): TycoonMove {
  const player = state.players[seat]!;
  switch (state.phase) {
    case "debt":
      return { type: "sell", tiles: suggestSale(state, seat) };
    case "buy":
      return { type: "buy" };
    case "takeover": {
      const left = player.money - takeoverPrice(state, player.position);
      const mates = groupTiles(player.position).filter((tile) => tile !== player.position);
      const completes = mates.length > 0 && mates.every((tile) => state.lots[tile]!.owner === seat);
      return { type: completes && left >= danger(state, seat) ? "takeover" : "skip" };
    }
    case "roll": {
      const keep = 50 + danger(state, seat);
      let best: number | null = null;
      let bestGain = 0;
      for (const tile of buildableLots(state)) {
        if (player.money - buildCost(tile) < keep) continue;
        const { level } = state.lots[tile]!;
        const gain = baseRent(state, tile, seat, level + 1) - baseRent(state, tile, seat, level);
        if (gain <= bestGain) continue;
        bestGain = gain;
        best = tile;
      }
      if (best !== null) return { type: "build", tile: best };
      if (player.jail === 0) return { type: "roll" };
      // Bàn đầy đất của người khác thì ngồi tù lại an toàn.
      if (danger(state, seat) > 40) return { type: "roll" };
      if (player.passes > 0) return { type: "pass" };
      return { type: player.money > BAIL * 4 ? "bail" : "roll" };
    }
  }
}

export function chooseTycoonMove(
  state: TycoonView,
  seat: number,
  level: BotLevel,
  rng: Rng,
): TycoonMove {
  const careless = level === "easy" || (level === "medium" && rng() < SLIP_RATE);
  return careless ? chooseCarelessly(state, seat, rng) : chooseCarefully(state, seat);
}

/** Bán từ ô đầu bàn trở đi cho tới khi đủ tiền, không tính toán. */
function sellInOrder(state: TycoonView, seat: number): number[] {
  const tiles: number[] = [];
  let left = totalDue(state) - state.players[seat]!.money;
  for (const tile of lotsOf(state, seat)) {
    if (left <= 0) break;
    tiles.push(tile);
    left -= sellPrice(state, tile);
  }
  return tiles;
}
