import type { TankKind } from "@/games/tanks/tank";

/** Dáng nhìn ngang của ba loại xe, tô theo màu chữ. */
export function TankIcon({ kind }: { kind: TankKind }) {
  return (
    <svg viewBox="0 0 64 36" fill="currentColor" aria-hidden="true">
      {kind === "scout" && (
        <path d="M10 24l5-7h9l3-6h13l3 4h19v3H44l-1 2 9 4zM8 26h46a4 4 0 0 1-4 6H12a4 4 0 0 1-4-6zM18 11L15 1h1.6L20 11z" />
      )}
      {kind === "ranger" && (
        <path d="M8 22v-5h10l3-9h20l3 4h18v4H45l-1 3h10l4 5v0H8zM6 24h52a5 5 0 0 1-5 9H11a5 5 0 0 1-5-9zM26 8V5h9v3z" />
      )}
      {kind === "heavy" && (
        <path d="M6 21v-7h9V7l6-4h20l5 4h17v8H47l-1 4h10l3 2zM4 23h56a6 6 0 0 1-6 11H10A6 6 0 0 1 4 23zM24 3V0h10v3z" />
      )}
    </svg>
  );
}
