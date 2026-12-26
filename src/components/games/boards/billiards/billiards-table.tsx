"use client";

import { RotateCcw, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { BilliardsMove, BilliardsView } from "@/games/billiards/game";
import {
  EIGHT,
  KITCHEN_X,
  ballsLeft,
  canPlaceCue,
  legalTargets,
  type LastShot,
} from "@/games/billiards/logic";
import {
  BALL_RADIUS,
  LONG_RAILS,
  POCKETS,
  SHORT_RAIL,
  STEP_MS,
  Simulation,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  type Balls,
  type Impact,
  type Point,
} from "@/games/billiards/physics";
import { playSound } from "../../sound";
import { BoardBanner } from "../board-banner";
import { StylePicker, useBoardStyle } from "../board-style";
import { PlayerBar } from "../player-bar";
import { seatName, type BoardProps } from "../types";
import { useMedia } from "../use-media";
import { BallPainter, colorOf } from "./ball-painter";
import "./billiards.css";

const SKINS = ["green", "blue", "red", "violet", "teal"] as const;
/** Gậy lùi rồi thọc vào bi trước khi bi lăn; khớp `strike` trong billiards.css. */
const STRIKE_MS = 420;

const FRAME = 9;
const GROUP_BALLS = {
  solids: [1, 2, 3, 4, 5, 6, 7],
  stripes: [9, 10, 11, 12, 13, 14, 15],
};
const FINE_TURN = 0.006;
const SPINS = [
  ["draw", -0.9],
  ["center", 0],
  ["follow", 1],
] as const;

/** Chiếu lại cú đánh vừa rồi bằng đúng phép tính của server; `null` khi bàn đã yên. */
function useShotReplay(view: BilliardsView): { frame: Balls | null; seenShot: number | null } {
  const [seen, setSeen] = useState(view.shotCount);
  const [replay, setReplay] = useState<LastShot | null>(null);
  const [frame, setFrame] = useState<Balls | null>(null);
  /** Cú vừa chiếu xong, để báo kết quả đúng lúc bi dừng. */
  const [seenShot, setSeenShot] = useState<number | null>(null);
  if (seen !== view.shotCount) {
    setSeen(view.shotCount);
    setReplay(view.lastShot);
    setFrame(view.lastShot?.before ?? null);
  }

  useEffect(() => {
    if (!replay) return;
    const run = new Simulation(replay.before, replay.shot);
    const started = performance.now() + STRIKE_MS;
    const strike = setTimeout(playSound, STRIKE_MS - 30, "wood", 0.3 + replay.shot.power * 0.7);
    let request = requestAnimationFrame(function draw(now) {
      const due = (now - started) / STEP_MS;
      const loudest: Partial<Record<Impact["kind"], number>> = {};
      let moving = true;
      while (moving && run.steps < due) {
        moving = run.step();
        for (const { kind, speed } of run.impacts) {
          loudest[kind] = Math.max(loudest[kind] ?? 0, speed);
        }
      }
      for (const [kind, speed] of Object.entries(loudest)) {
        if (speed > 6) playSound(kind as Impact["kind"], Math.min(1, 0.15 + speed / 250));
      }
      if (moving) {
        setFrame(run.balls);
        request = requestAnimationFrame(draw);
      } else {
        setReplay(null);
        setFrame(null);
        setSeenShot(seen);
      }
    });
    return () => {
      cancelAnimationFrame(request);
      clearTimeout(strike);
    };
  }, [replay, seen]);

  return { frame, seenShot };
}

const NARROW = "(max-width: 639px)";

function unit([x, y]: Point): Point {
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
}

/** Bi cái đi theo hướng này thì chạm gì trước: bi nào, hoặc băng. */
function castAim(balls: Balls, cue: Point, [dx, dy]: Point) {
  const toRail = (at: number, step: number, size: number) =>
    step > 0 ? (size - BALL_RADIUS - at) / step : step < 0 ? (BALL_RADIUS - at) / step : Infinity;
  let distance = Math.max(
    0,
    Math.min(toRail(cue[0], dx, TABLE_WIDTH), toRail(cue[1], dy, TABLE_HEIGHT)),
  );
  let hit: number | null = null;
  balls.forEach((ball, index) => {
    if (!ball || index === 0) return;
    const [x, y] = [ball[0] - cue[0], ball[1] - cue[1]];
    const along = x * dx + y * dy;
    const aside = x * dy - y * dx;
    const depth = 4 * BALL_RADIUS ** 2 - aside * aside;
    if (along <= 0 || depth <= 0) return;
    const reach = along - Math.sqrt(depth);
    if (reach >= 0 && reach < distance) [distance, hit] = [reach, index];
  });
  const end: Point = [cue[0] + dx * distance, cue[1] + dy * distance];
  return { end, hit: hit as number | null };
}

export function BilliardsTable({
  view,
  snapshot,
  you,
  active,
  onMove,
}: BoardProps<BilliardsView, BilliardsMove>) {
  const t = useTranslations("games.billiards");
  const tDuel = useTranslations("games.duel");
  // Màn hẹp thì dựng đứng bàn cho bi đủ to.
  const upright = useMedia(NARROW);
  const [skin, setSkin] = useBoardStyle("billiards", SKINS);
  const { frame: replaying, seenShot } = useShotReplay(view);
  const [strength, setStrength] = useState(0.6);
  // Bình phương để dễ chỉnh những cú nhẹ.
  const power = strength * strength;
  const [spin, setSpin] = useState<number>(0);
  const [plan, setPlan] = useState<{ shotCount: number; aim: Point; cue: Point } | null>(null);
  const spaceRef = useRef<SVGGElement>(null);
  const dragging = useRef<"cue" | "aim" | null>(null);

  const aiming = active && !replaying;
  const targets = legalTargets(view, view.turn);
  // Mỗi lượt mới: đứng chỗ server đặt, ngắm vào bi hợp lệ gần nhất.
  const { aim, cue } =
    plan?.shotCount === view.shotCount ? plan : defaultPlan(view, view.balls[0]!, targets);
  const balls = replaying ?? (aiming ? view.balls.with(0, cue) : view.balls);

  const update = (next: Partial<{ aim: Point; cue: Point }>) =>
    setPlan({ shotCount: view.shotCount, aim, cue, ...next });
  const turn = (angle: number) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    update({ aim: [aim[0] * cos - aim[1] * sin, aim[0] * sin + aim[1] * cos] });
  };

  function pointAt(event: PointerEvent): Point {
    const matrix = spaceRef.current!.getScreenCTM()!.inverse();
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return [x, y];
  }
  function drag(event: PointerEvent) {
    const [x, y] = pointAt(event);
    if (dragging.current === "cue") {
      if (canPlaceCue(view, x, y)) update({ cue: [x, y] });
    } else if (dragging.current === "aim") {
      const direction: Point = [x - cue[0], y - cue[1]];
      if (Math.hypot(...direction) > BALL_RADIUS) update({ aim: unit(direction) });
    }
  }
  function grab(event: PointerEvent) {
    if (!aiming) return;
    const [x, y] = pointAt(event);
    const nearCue = Math.hypot(x - cue[0], y - cue[1]) < BALL_RADIUS * 3;
    dragging.current = view.placing && nearCue ? "cue" : "aim";
    event.currentTarget.setPointerCapture(event.pointerId);
    drag(event);
  }
  function turnByKey(event: KeyboardEvent) {
    if (!aiming || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    turn((event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 0.1 : FINE_TURN));
  }
  function shoot() {
    onMove({
      dx: aim[0],
      dy: aim[1],
      power,
      spin,
      ...(view.placing ? { cue: { x: cue[0], y: cue[1] } } : {}),
    });
  }

  const top = you === 0 ? 1 : 0;
  const bar = (seat: number) => {
    const group = view.groups?.[seat];
    const left = group ? ballsLeft(balls, group) : [];
    return (
      <PlayerBar
        snapshot={snapshot}
        seat={seat}
        icon={
          <BallIcon
            ball={group === "stripes" ? 9 : group === "solids" ? 1 : 0}
            className="size-7"
          />
        }
      >
        <span>{t(group ?? "open")}</span>
        {group && (
          <span className="flex gap-0.5">
            {(left.length > 0 ? GROUP_BALLS[group] : [EIGHT]).map((ball) => (
              <BallIcon
                key={ball}
                ball={ball}
                className={cn("size-5", left.length > 0 && !left.includes(ball) && "opacity-20")}
              />
            ))}
          </span>
        )}
      </PlayerBar>
    );
  };

  const foul = view.lastShot?.foul;
  const message = replaying
    ? null
    : [
        foul && t(`fouls.${foul}`, { name: seatName(snapshot, view.lastShot!.seat) }),
        snapshot.status === "playing" &&
          (aiming
            ? t(view.placing ? "place" : "aim")
            : t("waiting", { name: seatName(snapshot, view.turn) })),
      ]
        .filter(Boolean)
        .join(". ");

  const potted = view.lastShot?.pocketed.filter((ball) => ball !== 0).length ?? 0;
  const cheer =
    seenShot !== view.shotCount || replaying
      ? null
      : foul
        ? t("cheers.foul")
        : view.shotCount === 1 && potted > 0
          ? t("cheers.break")
          : potted > 1
            ? t("cheers.many", { count: potted })
            : null;

  const width = TABLE_WIDTH + FRAME * 2;
  const height = TABLE_HEIGHT + FRAME * 2;
  return (
    <div className="board-frame billiards" data-upright={upright} data-skin={skin}>
      {bar(top)}
      <div
        className="billiards-stage"
        style={{ aspectRatio: upright ? height / width : width / height }}
      >
        <svg
          viewBox={
            upright
              ? `${-FRAME} ${-FRAME} ${height} ${width}`
              : `${-FRAME} ${-FRAME} ${width} ${height}`
          }
          className="billiards-table"
          role="application"
          aria-label={t("table")}
          tabIndex={aiming ? 0 : -1}
          data-aiming={aiming}
          onPointerDown={grab}
          onPointerMove={drag}
          onPointerUp={() => (dragging.current = null)}
          onPointerCancel={() => (dragging.current = null)}
          onKeyDown={turnByKey}
        >
          <g
            ref={spaceRef}
            transform={upright ? `translate(${TABLE_HEIGHT} 0) rotate(90)` : undefined}
          >
            <Cloth kitchen={aiming && view.placing === "kitchen"} />
            {aiming &&
              view.groups &&
              targets.map((ball) => (
                <circle
                  key={ball}
                  className="target-ring"
                  cx={balls[ball]![0]}
                  cy={balls[ball]![1]}
                  r={BALL_RADIUS * 1.4}
                />
              ))}
            {aiming && (
              <AimGuide balls={balls} cue={cue} aim={aim} targets={targets} power={power} />
            )}
            {replaying && view.lastShot && <CueStrike key={view.shotCount} shot={view.lastShot} />}
            {aiming && view.placing && (
              <circle
                cx={cue[0]}
                cy={cue[1]}
                r={BALL_RADIUS * 1.9}
                className="cue-halo"
                fill="none"
                stroke="#fff"
                strokeWidth="0.6"
                strokeDasharray="2 1.4"
              />
            )}
            {balls.map(
              (ball, index) =>
                ball && (
                  <g
                    key={index}
                    data-ball={index}
                    transform={`translate(${ball[0]} ${ball[1]})${upright ? " rotate(-90)" : ""}`}
                  >
                    <ellipse
                      cx="0.8"
                      cy="1.300"
                      rx={BALL_RADIUS}
                      ry={BALL_RADIUS}
                      fill="#00000055"
                    />
                  </g>
                ),
            )}
          </g>
        </svg>
        <BallLayer balls={balls} upright={upright} />
        {cheer && (
          <BoardBanner key={view.shotCount} tone={foul ? "danger" : "gold"}>
            {cheer}
          </BoardBanner>
        )}
      </div>
      {bar(1 - top)}

      <p className="message min-h-6 text-center text-sm font-medium" aria-live="polite">
        {message}
      </p>
      {snapshot.status === "playing" && you !== null && (
        <fieldset disabled={!aiming} className="shot-controls">
          <label className="power">
            <span>{t("power")}</span>
            <input
              id="shot-power"
              type="range"
              min={0.2}
              max={1}
              step={0.01}
              value={strength}
              onChange={(event) => setStrength(Number(event.target.value))}
            />
            <output className="tabular-nums">{Math.round(strength * 100)}%</output>
          </label>
          <div role="group" aria-label={t("spin")} className="spin">
            {SPINS.map(([key, value]) => (
              <button
                key={key}
                type="button"
                aria-pressed={spin === value}
                onClick={() => setSpin(value)}
              >
                <svg viewBox="-3 -3 6 6" className="size-6" aria-hidden="true">
                  <circle r="2.700" fill="#fffdf6" stroke="#9aa3b5" strokeWidth="0.3" />
                  <circle cy={-value * 1.5} r="0.800" fill="#d8342c" />
                </svg>
                {t(key)}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <Button
              variant="outline"
              size="icon"
              className="max-sm:h-10 max-sm:w-8"
              aria-label={t("turnLeft")}
              onClick={() => turn(-FINE_TURN)}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="max-sm:h-10 max-sm:w-8"
              aria-label={t("turnRight")}
              onClick={() => turn(FINE_TURN)}
            >
              <RotateCw className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <Button size="lg" className="shoot max-sm:px-0" onClick={shoot}>
            {t("shoot")}
          </Button>
        </fieldset>
      )}
      <div className="cloths">
        <StylePicker
          label={tDuel("skin")}
          values={SKINS}
          value={skin}
          nameOf={(value) => t(`cloths.${value}`)}
          onChoose={setSkin}
        />
      </div>
    </div>
  );
}

function defaultPlan(view: BilliardsView, cue: Point, targets: number[]) {
  const nearest = targets
    .map((ball) => view.balls[ball]!)
    .sort(
      (a, b) => Math.hypot(a[0] - cue[0], a[1] - cue[1]) - Math.hypot(b[0] - cue[0], b[1] - cue[1]),
    )[0];
  const aim: Point = nearest ? unit([nearest[0] - cue[0], nearest[1] - cue[1]]) : [1, 0];
  return { aim, cue };
}

/** Đường ngắm: chỗ bi cái chạm, hướng bi mục tiêu văng ra, và gậy ở phía sau. */
function AimGuide({
  balls,
  cue,
  aim,
  targets,
  power,
}: {
  balls: Balls;
  cue: Point;
  aim: Point;
  targets: number[];
  power: number;
}) {
  const { end, hit } = castAim(balls, cue, aim);
  const wrong = hit !== null && !targets.includes(hit);
  const color = wrong ? "#ff9b8f" : "#fff";
  const target = hit === null ? null : balls[hit]!;
  const line = target && unit([target[0] - end[0], target[1] - end[1]]);
  const back = BALL_RADIUS + 1.5 + power * 18;
  return (
    <g fill="none" stroke={color} strokeWidth="0.55" strokeLinecap="round" pointerEvents="none">
      <path d={`M${cue.join(" ")}L${end.join(" ")}`} strokeDasharray="2.4 1.8" />
      <circle cx={end[0]} cy={end[1]} r={BALL_RADIUS} fill={wrong ? "#ff9b8f55" : "#ffffff30"} />
      {target && line && !wrong && (
        <path
          d={`M${target.join(" ")}L${target[0] + line[0] * 24} ${target[1] + line[1] * 24}`}
          strokeWidth="0.8"
        />
      )}
      <CueStick from={cue} aim={aim} gap={back} />
    </g>
  );
}

/** Cây cơ nằm sau bi cái, đầu cơ cách tâm bi một khoảng `gap`. */
function CueStick({ from, aim, gap }: { from: Point; aim: Point; gap: number }) {
  const at = (distance: number) =>
    `${from[0] - aim[0] * (gap + distance)} ${from[1] - aim[1] * (gap + distance)}`;
  return (
    <g fill="none" strokeLinecap="round">
      <path d={`M${at(2)}L${at(78)}`} transform="translate(1 2)" stroke="#0004" strokeWidth="2" />
      <path d={`M${at(40)}L${at(78)}`} stroke="#3a1d10" strokeWidth="2.400" />
      <path d={`M${at(42)}L${at(56)}`} stroke="#a3282a" strokeWidth="2.400" strokeLinecap="butt" />
      <path d={`M${at(1.5)}L${at(40)}`} stroke="#e9c48a" strokeWidth="1.700" />
      <path d={`M${at(3)}L${at(40)}`} stroke="#fff6" strokeWidth="0.500" />
      <path d={`M${at(0)}L${at(1.5)}`} stroke="#3d8bd4" strokeWidth="1.600" strokeLinecap="butt" />
    </g>
  );
}

/** Cú thọc cơ của người vừa đánh. */
function CueStrike({ shot: { before, shot } }: { shot: LastShot }) {
  const aim = unit([shot.dx, shot.dy]);
  const pull = 4 + shot.power * 18;
  return (
    <g
      className="cue-strike"
      style={{ "--pull": `${-aim[0] * pull}px ${-aim[1] * pull}px` } as CSSProperties}
      pointerEvents="none"
    >
      <CueStick from={before[0]!} aim={aim} gap={BALL_RADIUS} />
    </g>
  );
}

/** Lớp bi vẽ bằng canvas nằm chồng lên mặt bàn SVG. */
function BallLayer({ balls, upright }: { balls: Balls; upright: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<BallPainter | null>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    painter.current = new BallPainter(canvas.current!);
    const observer = new ResizeObserver(([entry]) => setSize(entry!.contentRect.width));
    observer.observe(canvas.current!);
    return () => {
      observer.disconnect();
      painter.current?.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    painter.current!.update(balls, upright, upright ? TABLE_HEIGHT : TABLE_WIDTH, FRAME);
  }, [balls, upright, size]);
  return <canvas ref={canvas} className="ball-layer" aria-hidden="true" />;
}

function Cloth({ kitchen }: { kitchen: boolean }) {
  const rails = [
    ...LONG_RAILS.flatMap(([from, to]) => [
      `M${from} 0H${to}L${to + 2.5} -4H${from - 2.5}Z`,
      `M${from} ${TABLE_HEIGHT}H${to}L${to + 2.5} ${TABLE_HEIGHT + 4}H${from - 2.5}Z`,
    ]),
    `M0 ${SHORT_RAIL[0]}V${SHORT_RAIL[1]}L-4 ${SHORT_RAIL[1] + 2.5}V${SHORT_RAIL[0] - 2.5}Z`,
    `M${TABLE_WIDTH} ${SHORT_RAIL[0]}V${SHORT_RAIL[1]}l4 2.500V${SHORT_RAIL[0] - 2.5}Z`,
  ];
  return (
    <>
      <defs>
        <linearGradient id="table-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a0673a" />
          <stop offset="0.080" stopColor="#7a4622" />
          <stop offset="0.920" stopColor="#5a3015" />
          <stop offset="1" stopColor="#3a1d0b" />
        </linearGradient>
        <radialGradient id="table-light">
          <stop offset="0" stopColor="#fff" stopOpacity="0.200" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.320" />
        </radialGradient>
      </defs>
      <rect
        x={-FRAME}
        y={-FRAME}
        width={TABLE_WIDTH + FRAME * 2}
        height={TABLE_HEIGHT + FRAME * 2}
        rx="8"
        fill="url(#table-wood)"
      />
      <rect
        x={-FRAME + 0.6}
        y={-FRAME + 0.6}
        width={TABLE_WIDTH + FRAME * 2 - 1.2}
        height={TABLE_HEIGHT + FRAME * 2 - 1.2}
        rx="7.500"
        fill="none"
        stroke="#ffffff2e"
        strokeWidth="0.6"
      />
      <rect
        className="felt"
        x="-4"
        y="-4"
        width={TABLE_WIDTH + 8}
        height={TABLE_HEIGHT + 8}
        rx="2"
      />
      <rect
        x="-4"
        y="-4"
        width={TABLE_WIDTH + 8}
        height={TABLE_HEIGHT + 8}
        rx="2"
        fill="url(#table-light)"
      />
      {kitchen && <rect width={KITCHEN_X} height={TABLE_HEIGHT} fill="#fff" opacity="0.12" />}
      <path d={`M${KITCHEN_X} 0V${TABLE_HEIGHT}`} stroke="#ffffff40" strokeWidth="0.4" />
      <circle cx="150" cy="50" r="0.8" fill="#ffffff60" />
      {POCKETS.map(({ x, y, radius }) => (
        <circle
          key={`${x}-${y}`}
          cx={x + (x === 0 ? -1.5 : x === TABLE_WIDTH ? 1.5 : 0)}
          cy={y + (y < 50 ? -1.5 : 1.5)}
          r={radius + 0.9}
          fill="#0b0807"
          stroke="#2b1a10"
          strokeWidth="1.200"
        />
      ))}
      <path d={rails.join("")} className="rails" />
      {[25, 50, 75, 125, 150, 175].flatMap((x) =>
        [-6.5, TABLE_HEIGHT + 6.5].map((y) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r="0.8" fill="#f0d9a8" />
        )),
      )}
      {[25, 50, 75].flatMap((y) =>
        [-6.5, TABLE_WIDTH + 6.5].map((x) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r="0.8" fill="#f0d9a8" />
        )),
      )}
    </>
  );
}

function Ball({ ball }: { ball: number }) {
  const color = colorOf(ball);
  const striped = ball > EIGHT;
  return (
    <>
      <circle
        r={BALL_RADIUS}
        fill={striped ? "#fffdf6" : color}
        stroke="#00000055"
        strokeWidth="0.2"
      />
      {striped && (
        <path
          d="M-2.180 -1.750A2.800 2.800 0 0 0 -2.180 1.750H2.180A2.800 2.800 0 0 0 2.180 -1.750Z"
          fill={color}
        />
      )}
      {ball > 0 && (
        <>
          <circle r="1.450" fill="#fffdf6" />
          <text
            y="0.720"
            textAnchor="middle"
            fontSize={ball > 9 ? 1.75 : 2.1}
            fontWeight="800"
            fill="#1b1b20"
          >
            {ball}
          </text>
        </>
      )}
    </>
  );
}

function BallIcon({ ball, className }: { ball: number; className: string }) {
  return (
    <svg viewBox="-3 -3 6 6" className={`flex-none ${className}`} aria-hidden="true">
      <Ball ball={ball} />
    </svg>
  );
}
