import type { WeaponId } from "@/games/artillery/weapons";
import { WEAPON_IDS } from "@/games/artillery/weapons";
import type { ArtilleryEngine } from "./engine";

type Finger = { x: number; y: number };

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  target.closest("input, textarea, select, [role=dialog]") !== null;

/**
 * Một ngón (chuột trái) kéo ngược để ngắm khi tới lượt, còn không thì lia máy quay. Hai ngón, chuột
 * phải và con lăn luôn là lia và phóng.
 */
export function listenControls(
  stage: HTMLElement,
  engine: ArtilleryEngine,
  onWeapon: (weapon: WeaponId) => void,
): () => void {
  const fingers = new Map<number, Finger>();
  let start: Finger | null = null;
  let mode: "aim" | "look" | null = null;
  const stop = new AbortController();
  const { signal } = stop;

  const at = (event: { clientX: number; clientY: number }): Finger => {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  stage.addEventListener(
    "pointerdown",
    (event) => {
      if (event.target instanceof Element && event.target.closest("button")) return;
      const spot = at(event);
      fingers.set(event.pointerId, spot);
      stage.setPointerCapture(event.pointerId);
      if (fingers.size > 1 || event.button !== 0 || !engine.canAct) {
        if (mode === "aim") engine.cancel();
        mode = "look";
      } else {
        mode = "aim";
        start = spot;
        engine.aim(spot.x, spot.y, 0, 0);
      }
    },
    { signal },
  );
  stage.addEventListener(
    "pointermove",
    (event) => {
      const old = fingers.get(event.pointerId);
      if (!old) return;
      const spot = at(event);
      if (mode === "aim" && start) {
        engine.aim(start.x, start.y, spot.x - start.x, spot.y - start.y);
      } else if (fingers.size === 1) {
        engine.pan(spot.x - old.x, spot.y - old.y);
      } else {
        const other = [...fingers].find(([id]) => id !== event.pointerId)![1];
        const [before, after] = [old, spot].map(({ x, y }) => Math.hypot(x - other.x, y - other.y));
        engine.pan((spot.x - old.x) / 2, (spot.y - old.y) / 2);
        engine.zoomAt(
          after! / Math.max(1, before!),
          (spot.x + other.x) / 2,
          (spot.y + other.y) / 2,
        );
      }
      fingers.set(event.pointerId, spot);
    },
    { signal },
  );
  const lift = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    if (mode === "aim") {
      if (event.type === "pointerup") engine.release();
      else engine.cancel();
    }
    if (fingers.size === 0) mode = null;
  };
  stage.addEventListener("pointerup", lift, { signal });
  stage.addEventListener("pointercancel", lift, { signal });
  stage.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
  stage.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const { x, y } = at(event);
      engine.zoomAt(Math.exp(-event.deltaY * 0.0014), x, y);
    },
    { signal, passive: false },
  );

  const keys = new Set<string>();
  const hold = () => {
    const has = (...codes: string[]) => (codes.some((code) => keys.has(code)) ? 1 : 0);
    engine.held.walk = has("ArrowRight", "KeyD") - has("ArrowLeft", "KeyA");
    engine.held.tilt = has("ArrowUp", "KeyW") - has("ArrowDown", "KeyS");
  };
  window.addEventListener(
    "keydown",
    (event) => {
      if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      const weapon = WEAPON_IDS[Number(event.code.replace("Digit", "")) - 1];
      if (weapon) return onWeapon(weapon);
      if (event.code === "Escape") return engine.cancel();
      if (event.code !== "Space" && !/^(Arrow|Key[WASD]$)/.test(event.code)) return;
      // Ngoài lượt của mình thì để trang cuộn bình thường.
      if (!engine.canAct) return;
      event.preventDefault();
      if (event.code === "Space") engine.charge(true);
      keys.add(event.code);
      hold();
    },
    { signal },
  );
  window.addEventListener(
    "keyup",
    (event) => {
      if (event.code === "Space" && keys.has("Space")) {
        event.preventDefault();
        engine.charge(false);
      }
      keys.delete(event.code);
      hold();
    },
    { signal },
  );
  window.addEventListener(
    "blur",
    () => {
      keys.clear();
      hold();
      engine.cancel();
    },
    { signal },
  );
  return () => stop.abort();
}
