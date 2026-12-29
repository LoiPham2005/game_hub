import type { Weapon } from "@/games/shootout/guns";

/** Bóng dáng từng khẩu, nòng quay sang phải, cho bảng tin và ô súng đang cầm. */
const SHAPES: Record<Weapon, string> = {
  rifle: "M2 9h9V6h13V4h5v2h6v2h13v3H35v2H25l-2 6h-5l1-6h-4l-2 5H8l2-6-8 1Z",
  smg: "M4 7h6V5h20v2h8v3h-8v2h-4v8h-5v-8h-5l-2 6H9l2-7H4Z",
  shotgun: "M2 9l11-3h12V5h23v3H33v3H20l-4 1-3 4H8l1-4-7 2Z",
  sniper: "M2 10l9-3h5V3h11v3h5V5h16v2H33v3h-8v5h-4v-5l-5 1-2 5H9l1-5-8 1Z",
  rocket: "M2 6h6l2 2h26V5l5 0 7 5-7 5h-5v-3H24v6h-5v-6h-6v5H8v-5H2Z",
  grenade: "M20 6h3V3h8l4 6-2 1-3-4h-3v2a7 7 0 1 1-7 0Z",
  barrel: "M17 3h16v3h-1v3h1v3h-1v3h1v3H17v-3h1v-3h-1V9h1V6h-1Z",
};

export function WeaponIcon({ weapon, className }: { weapon: Weapon; className?: string }) {
  return (
    <svg viewBox="0 0 50 22" className={className} aria-hidden="true">
      <path d={SHAPES[weapon]} fill="currentColor" />
    </svg>
  );
}
