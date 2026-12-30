import { flight, type Frame, type Move, type Point } from "@/games/archery/logic";
import { animate, keyboard, type Field, type Size } from "../contest";
import { ink } from "../paint";
import { range, scale } from "./range";

function bow(c: CanvasRenderingContext2D, { w, h }: Size, f: Frame, i: number, aim: Point) {
  const p = f.players[i]!,
    a = flight(f, p, f.time),
    { power } = a;
  const { oval, path, rect, fade } = ink(c);
  const unit = scale(w, h, f.distance),
    x = w * 0.5 + aim.x * unit,
    y = h * 0.5 - aim.y * unit;
  const k = Math.min(w / 510, h / 455, 1.6);
  c.save();
  c.translate(x * 0.25 + w * 0.375 - 154 * k, y * 0.16 + h * 0.42 + 80 * k);
  c.scale(k, k);
  c.rotate(-0.22);
  c.lineJoin = "round";
  c.lineCap = "round";
  path("M-450 191L-12 -13L24 49L-330 361Z", fade(0, 160, "#204e69", "#14263d"), "#111931", 6);
  path("M-156 51L-55 4L-19 64L-132 153Z", fade(0, 100, "#995539", "#542e32"), "#f8bb57", 7);
  path("M-104 38L-79 55L-84 96L-115 67Z", "#ffc253");
  path("M-105 51L-89 58L-94 80L-107 65Z", "#17cbcb");
  c.save();
  c.scale(1 - power * 0.24, 1 - power * 0.035);
  const nx = 86 + power * 55;
  path("M80 -301L" + nx + " 220L75 282", "", "#281d30", 4);
  path("M80 -301L" + nx + " 220L75 282", "", "#fff1c4", 1.5);
  for (const sign of [1, -1]) {
    c.save();
    c.scale(1, sign);
    const limb = "M0 0Q-44 -92 0 -150Q75 -249 79 -303";
    path(limb, "", "#3a222a", 25);
    path(limb, "", "#df8739", 18);
    path(limb, "", "#542e35", 10);
    path(limb, "", "#fbb94a", 3);
    path(
      "M-8 -26Q-64 -90 14 -176L7 -133L20 -137Q-26 -92 11 -46Z",
      fade(-175, 140, "#0b3851", "#19a4aa", "#0c3043"),
      "#ffc55b",
      5,
    );
    path("M-20 -66L-13 -123L-4 -87Z", "#8ffff4");
    path("M65 -271L79 -327L92 -300L81 -266Z", "#ffc96b", "#623424", 3);
    c.restore();
  }
  c.restore();
  path("M-57 22Q-64 -19 -26 -26L19 -24Q40 -12 20 45L-30 65Z", "#7a432e", "#452730", 4);
  for (let j = 0; j < 4; j++)
    rect(
      -16 + j * 2,
      -18 + 15 * j,
      48 - j * 3,
      14,
      8,
      fade(-18 + 15 * j, 15, "#e49153", "#814028"),
    );
  c.rotate(0.22);
  c.save();
  c.translate(7, -36);
  c.rotate(1.09 - power * 0.063);
  path("M0 0L600 -20L600 20Z", "#562827", "#301c26", 3);
  path("M0 0L600 -8L600 1Z", "#fdc867");
  path("M-26 0L16 -10L10 7Z", "#dbeaf9", "#22283b", 2);
  c.restore();
  c.restore();
  if (p.draw >= 0) {
    const px = x + a.dx * unit,
      py = y - a.dy * unit;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(px, py);
    c.strokeStyle = "#ffffffa6";
    c.lineWidth = 1.5;
    c.setLineDash([3, 4]);
    c.stroke();
    c.setLineDash([]);
    oval(px, py, 5, 5, "#062937");
    oval(px, py, 3, 3, "#62ffee");
    rect(w * 0.27, h - 21, w * 0.46, 10, 6, "#172537da");
    rect(w * 0.27, h - 21, w * 0.46 * power, 10, 6, power === 1 ? "#6bffd4" : "#ffcf52");
  }
  c.save();
  c.translate(x, y);
  for (let j = 0; j < 4; j++) {
    c.rotate(Math.PI / 2);
    path("M0 6V17", "", "#112431", 4);
    path("M0 6V17", "", "white", 1.6);
  }
  oval(0, 0, 2, 2, "white");
  c.restore();
}
export function mount({ get, send, canvas, seat, active }: Field<Frame, Move>) {
  let world: ReturnType<typeof range> | undefined;
  try {
    world = range(canvas, get().wild);
  } catch {
    canvas.parentElement!.dataset.broken = "true";
  }
  let round = get().round,
    aim = { x: 0, y: 0.38 },
    pointer: number | null = null,
    origin = { x: 0, y: 0 },
    start = { ...aim },
    lastTick = 0,
    at = 0;
  const held = new Set<string>();
  const constrain = (x: number, y: number) => ({
    x: Math.max(-2, Math.min(2, x)),
    y: Math.max(-1.8, Math.min(2, y)),
  });
  let lastDraw = 0;
  const stop = animate(canvas, (c, s) => {
    const f = get();
    if (round !== f.round) {
      round = f.round;
      aim = { x: 0, y: 0.38 };
      pointer = null;
      held.clear();
    }
    if (lastTick !== f.time) {
      lastTick = f.time;
      at = s.now;
    }
    const speed = Math.min(0.055, (s.now - lastDraw) * 1.18);
    lastDraw = s.now;
    if (held.size)
      aim = constrain(
        aim.x + speed * (Number(held.has("ArrowRight")) - Number(held.has("ArrowLeft"))),
        aim.y + speed * (Number(held.has("ArrowUp")) - Number(held.has("ArrowDown"))),
      );
    world?.render(f, seat, s, f.time + Math.min(1, (s.now - at) * 20));
    if (!f.players[seat]!.shot && active && !f.places) bow(c, s, f, seat, aim);
  });
  const action = (action: Move["action"]) => {
    if (round === get().round) send({ ...aim, round, action });
  };
  const move = (e: PointerEvent) => {
    if (!active || (pointer !== e.pointerId && e.pointerType !== "mouse")) return;
    const b = canvas.getBoundingClientRect(),
      unit = scale(b.width, b.height, get().distance);
    aim =
      e.pointerType === "mouse"
        ? constrain(
            (e.clientX - b.left - b.width / 2) / unit,
            (b.top + b.height / 2 - e.clientY) / unit,
          )
        : constrain(
            start.x + ((e.clientX - origin.x) / unit) * 0.78,
            start.y - ((e.clientY - origin.y) / unit) * 0.78,
          );
  };
  const down = (e: PointerEvent) => {
    if (
      !active ||
      pointer !== null ||
      e.button !== 0 ||
      get().time < 0 ||
      get().players[seat]!.shot
    )
      return;
    canvas.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    origin = { x: e.clientX, y: e.clientY };
    start = { ...aim };
    move(e);
    action("draw");
  };
  const up = (e: PointerEvent) => {
    if (pointer === e.pointerId) {
      move(e);
      pointer = null;
      action("release");
    }
  };
  const cancel = () => {
    held.clear();
    pointer = null;
    if (get().players[seat]?.draw !== -1) action("cancel");
  };
  const keys = keyboard(
    active,
    ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Escape", "KeyE"],
    (k, d) => {
      if (k === "Space") action(d ? "draw" : "release");
      else if (k === "Escape") cancel();
      else if (k === "KeyE") {
        if (d) action("focus");
      } else if (d) held.add(k);
      else held.delete(k);
    },
  );
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  window.addEventListener("blur", cancel);
  return () => {
    stop();
    world?.dispose();
    keys();
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", cancel);
    window.removeEventListener("blur", cancel);
  };
}
