"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { Avatar } from "@/components/avatar";
import type { RoomSnapshot } from "@/games/protocol";
import { FESTIVAL, LOTS, TILES, lotTile, tileOf, LAND_IDS } from "@/games/tycoon/board";
import { HOTEL, SALARY, rentOf, type Party, type TycoonView } from "@/games/tycoon/logic";
import { STEP_MS } from "@/games/tycoon/timeline";
import { playSound } from "../../sound";
import { seatColor } from "../types";
import {
  BAND,
  BOARD,
  CON_DAO,
  CORNER,
  ISLETS,
  PARACEL,
  PHU_QUOC,
  PINS,
  SPRATLY,
  VIETNAM,
  isCorner,
  sideOf,
  tileBox,
  tileCenter,
  tokenPoint,
} from "./geometry";
import type { Playback } from "./playback";
import { GROUP_COLORS, Hotel, House, STATION_COLOR, Scenery, SpecialArt } from "./tile-art";

const seatStyle = (seat: number | null) =>
  (seat === null ? {} : { "--seat": seatColor(seat) }) as CSSProperties;

type SceneProps = {
  view: TycoonView;
  snapshot: RoomSnapshot;
  playback: Playback;
  money: (amount: number) => string;
  /** Ô đang mở thẻ xem. */
  focus: number | null;
  /** Ô người đang chơi xây được ngay. */
  buildable: number[];
  onPick: (tile: number) => void;
};

export function BoardScene(props: SceneProps) {
  const { view, snapshot, playback, money, focus, buildable, onPick } = props;
  const t = useTranslations("games.tycoon");
  const { scene, event, key } = playback;
  const live: TycoonView = { ...view, lots: scene.lots };

  return (
    <svg viewBox={`0 0 ${BOARD} ${BOARD}`} className="tc-svg" role="group" aria-label={t("board")}>
      <defs>
        <clipPath id="tc-frame">
          <rect width={BOARD} height={BOARD} rx="26" />
        </clipPath>
      </defs>
      <g clipPath="url(#tc-frame)">
        <rect width={BOARD} height={BOARD} fill="#0e5c6e" />
        <VietnamMap scene={scene} />
        {TILES.map((tile, index) =>
          tile.kind === "land" || tile.kind === "station" ? (
            <LotCell
              key={index}
              index={index}
              view={live}
              money={money}
              label={t(`tiles.${tile.id}`)}
              ownerName={ownerName(snapshot, scene.lots[index]!.owner)}
              focused={focus === index}
              buildable={buildable.includes(index)}
              onPick={onPick}
            />
          ) : (
            <SpecialCell
              key={index}
              index={index}
              label={t(`tiles.${tile.kind}`)}
              note={
                tile.kind === "festival"
                  ? money(scene.pot)
                  : tile.kind === "tax"
                    ? "10%"
                    : tile.kind === "start"
                      ? `+${SALARY}`
                      : null
              }
            />
          ),
        )}
      </g>

      {event && <TileFlash key={`flash-${key}`} event={event} />}
      {view.players.map((_, seat) => (
        <Token key={seat} seat={seat} snapshot={snapshot} playback={playback} />
      ))}
      {event?.type === "pay" && (
        <Coins key={`coins-${key}`} from={event.from} to={event.to} scene={scene} />
      )}
      {(event?.type === "buy" || event?.type === "takeover") && (
        <Coins
          key={`coins-${key}`}
          from={event.seat}
          to={event.type === "takeover" ? event.from : "bank"}
          scene={scene}
        />
      )}
    </svg>
  );
}

const ownerName = (snapshot: RoomSnapshot, owner: number | null): string | null =>
  owner === null ? null : (snapshot.seats[owner]?.name ?? "—");

/** Bản đồ giữa bàn: mỗi tỉnh một ghim, ai mua thì đổi sang màu người đó. */
function VietnamMap({ scene }: { scene: Playback["scene"] }) {
  const inner = BOARD - CORNER * 2;
  return (
    <g>
      <rect x={CORNER} y={CORNER} width={inner} height={inner} fill="#74cad3" />
      <g fill="none" stroke="#a5e0e4" strokeWidth="5" strokeLinecap="round">
        {[
          [520, 262],
          [640, 306],
          [746, 236],
          [566, 640],
          [704, 740],
          [474, 706],
          [234, 520],
          [198, 640],
          [250, 742],
          [762, 640],
        ].map(([x, y]) => (
          <path key={`${x}${y}`} d={`M${x} ${y}q9 -11 18 0t18 0t18 0`} />
        ))}
      </g>
      <path
        d={VIETNAM}
        transform="translate(5 8)"
        fill="#2b93a3"
        stroke="#2b93a3"
        strokeWidth="9"
      />
      <path
        d={VIETNAM}
        fill="#8fcb6b"
        stroke="#f6ecc6"
        strokeWidth="7"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
      {[PARACEL, SPRATLY].map(([x, y]) => (
        <g key={y} transform={`translate(${x} ${y})`} fill="#8fcb6b" stroke="#f6ecc6">
          {ISLETS.map(([dx, dy, r]) => (
            <circle key={dx} cx={dx} cy={dy} r={r + 1} strokeWidth="2.5" />
          ))}
        </g>
      ))}
      <g className="tc-sea-name">
        <text x={PARACEL[0]} y={PARACEL[1] + 30}>
          Hoàng Sa
        </text>
        <text x={SPRATLY[0]} y={SPRATLY[1] + 30}>
          Trường Sa
        </text>
      </g>
      {[PHU_QUOC, CON_DAO].map(([x, y]) => (
        <circle key={y} cx={x} cy={y} r="6" fill="#8fcb6b" stroke="#f6ecc6" strokeWidth="2.5" />
      ))}
      {LAND_IDS.map((id) => {
        const [x, y] = PINS[id];
        const tile = tileOf(id);
        const { owner, level } = scene.lots[tile]!;
        const info = lotTile(tile)!;
        const color = info.kind === "land" ? GROUP_COLORS[info.group] : "#fff";
        return (
          <g key={id} transform={`translate(${x} ${y})`} style={seatStyle(owner)}>
            {owner === null ? (
              <circle r="7.500" fill="#fffaf0" stroke={color} strokeWidth="5" />
            ) : (
              <g className="tc-pin">
                <path
                  d="M0 0C-13 -16 -17 -20 -17 -29A17 17 0 0 1 17 -29C17 -20 13 -16 0 0Z"
                  fill="var(--seat)"
                  stroke="#fff"
                  strokeWidth="3.500"
                />
                {level === 0 ? (
                  <circle cy="-28" r="6" fill="#fff" />
                ) : (
                  <text className="tc-pin-level" y="-20">
                    {level === HOTEL ? "★" : level}
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Tên dài thì xuống dòng ở ô đứng, hoặc nhỏ chữ lại ở ô nằm. */
function TileName({
  label,
  x,
  y,
  width,
  wrap,
}: {
  label: string;
  x: number;
  y: number;
  width: number;
  wrap: boolean;
}) {
  const cut = label.indexOf(" ");
  const lines = wrap && cut > 0 ? [label.slice(0, cut), label.slice(cut + 1)] : [label];
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.min(25, width / (longest * 0.62));
  const top = wrap ? y - ((lines.length - 1) * 24) / 2 : y;
  return (
    <text className="tc-name" fontSize={size}>
      {lines.map((line, index) => (
        <tspan key={line} x={x} y={top + index * 24}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

function LotCell({
  index,
  view,
  money,
  label,
  ownerName,
  focused,
  buildable,
  onPick,
}: {
  index: number;
  view: TycoonView;
  money: (amount: number) => string;
  label: string;
  ownerName: string | null;
  focused: boolean;
  buildable: boolean;
  onPick: (tile: number) => void;
}) {
  const t = useTranslations("games.tycoon");
  const tile = lotTile(index)!;
  const { owner, level } = view.lots[index]!;
  const { x, y, w, h } = tileBox(index);
  const side = sideOf(index);
  const color = tile.kind === "land" ? GROUP_COLORS[tile.group] : STATION_COLOR;
  const upright = side % 2 === 0;
  const band = [
    { x: 0, y: 0, width: w, height: BAND },
    { x: w - BAND, y: 0, width: BAND, height: h },
    { x: 0, y: h - BAND, width: w, height: BAND },
    { x: 0, y: 0, width: BAND, height: h },
  ][side]!;
  // Phần còn lại sau dải màu.
  const left = side === 3 ? BAND : 0;
  const top = side === 0 ? BAND : 0;
  const width = upright ? w : w - BAND;
  const middle = left + width / 2;
  const price = owner === null ? tile.price : rentOf(view, index);
  const scale = upright ? 1.18 : 1;

  return (
    <g
      transform={`translate(${x} ${y})`}
      className="tc-lot"
      style={seatStyle(owner)}
      data-owned={owner !== null}
      data-focus={focused}
      role="button"
      tabIndex={0}
      aria-label={[
        label,
        ownerName ? t("ownedBy", { name: ownerName }) : t("price", { amount: money(tile.price) }),
      ].join(", ")}
      onClick={() => onPick(index)}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onPick(index);
      }}
    >
      <rect className="tc-paper" x="1.500" y="1.500" width={w - 3} height={h - 3} rx="5" />
      <rect {...band} fill={color} />
      <g transform={`translate(${middle - 32 * scale} ${top + 5}) scale(${scale})`}>
        <Scenery id={tile.id} />
      </g>
      <TileName
        label={label}
        x={middle}
        y={top + (upright ? 90 : 73)}
        width={width - 8}
        wrap={upright}
      />
      <g transform={`translate(${middle} ${top + (upright ? 125 : 93)})`}>
        <rect
          className="tc-plate"
          x={-width / 2 + 10}
          y="-13"
          width={width - 20}
          height="26"
          rx="13"
        />
        <text className="tc-price" y="8">
          {money(price)}
        </text>
      </g>
      <Buildings level={level} side={side} w={w} h={h} />
      {buildable && (
        <g
          transform={`translate(${upright ? w / 2 : side === 1 ? w - 15 : 15} ${upright ? (side === 0 ? 15 : h - 15) : h / 2})`}
        >
          <g className="tc-can-build">
            <circle r="17" fill="#fff" stroke="#17202b" strokeWidth="3" />
            <path d="M-8 0H8M0 -8V8" stroke="#17202b" strokeWidth="5" strokeLinecap="round" />
          </g>
        </g>
      )}
      <rect className="tc-edge" x="3" y="3" width={w - 6} height={h - 6} rx="5" />
    </g>
  );
}

/** Nhà mọc trên dải màu, luôn đứng thẳng dù ô nằm ở cạnh nào. */
function Buildings({ level, side, w, h }: { level: number; side: number; w: number; h: number }) {
  if (level === 0) return null;
  const upright = side % 2 === 0;
  const baseX = side === 1 ? w - BAND / 2 : BAND / 2;
  if (level === HOTEL) {
    const [x, y] = upright ? [w / 2, side === 0 ? 27 : h - 3] : [baseX, h / 2 + 22];
    return (
      <g transform={`translate(${x} ${y}) scale(${upright ? 1 : 0.86})`}>
        <g key="hotel" className="tc-building">
          <Hotel />
        </g>
      </g>
    );
  }
  return Array.from({ length: level }, (_, index) => {
    const spread = (index - (level - 1) / 2) * 32;
    const [x, y] = upright
      ? [w / 2 + spread, side === 0 ? 26 : h - 4]
      : [baseX, h / 2 + 12 + spread];
    return (
      <g key={index} transform={`translate(${x} ${y})`}>
        <g className="tc-building">
          <House />
        </g>
      </g>
    );
  });
}

const CORNER_COLORS: Record<string, [string, string]> = {
  start: ["#d3382b", "#fff"],
  jail: ["#c9d1db", "#26323f"],
  festival: ["#f7b733", "#5a1c0c"],
  goToJail: ["#2f5fb3", "#fff"],
  chance: ["#ffe1dc", "#8c1d17"],
  tax: ["#dfe5ec", "#26323f"],
};

function SpecialCell({
  index,
  label,
  note,
}: {
  index: number;
  label: string;
  note: string | null;
}) {
  const { x, y, w, h } = tileBox(index);
  const { kind } = TILES[index]!;
  const [color, ink] = CORNER_COLORS[kind]!;
  const corner = isCorner(index);
  const upright = sideOf(index) % 2 === 0;
  const size = corner ? 1.45 : upright ? 1.2 : 0.86;
  const artTop = corner ? 14 : upright ? 16 : 6;
  const textY = corner ? 134 : upright ? (note ? 118 : 128) : note ? 78 : 92;
  if (kind === "land" || kind === "station") return null;
  return (
    <g transform={`translate(${x} ${y})`} style={{ color: ink }}>
      <rect x="1.500" y="1.500" width={w - 3} height={h - 3} rx="5" fill={color} />
      <g transform={`translate(${w / 2 - 32 * size} ${artTop}) scale(${size})`}>
        <SpecialArt kind={kind} />
      </g>
      <text className="tc-special" x={w / 2} y={textY} fontSize={corner ? 25 : 22}>
        {label}
      </text>
      {note && (
        <text className="tc-note" x={w / 2} y={textY + (corner ? 25 : 23)}>
          {note}
        </text>
      )}
    </g>
  );
}

/** Quân cờ: ảnh đại diện trên đế màu, nhảy từng ô theo đường đi. */
function Token({
  seat,
  snapshot,
  playback: { scene, event, key },
}: {
  seat: number;
  snapshot: RoomSnapshot;
  playback: Playback;
}) {
  const ref = useRef<SVGGElement>(null);
  const position = scene.positions[seat]!;
  const sharing = scene.positions.flatMap((other, index) =>
    other === position && !scene.out[index] ? [index] : [],
  );
  const [x, y] = tokenPoint(position, sharing.indexOf(seat), sharing.length);
  const path = event?.type === "move" && event.seat === seat ? event.path : null;
  const previous = useRef<[number, number]>([x, y]);

  useEffect(() => {
    const [startX, startY] = previous.current;
    previous.current = [x, y];
    const element = ref.current;
    if (!path || !element) return;
    const stops = [[startX, startY], ...path.map((tile) => tokenPoint(tile, 0, 1))];
    stops[stops.length - 1] = [x, y];
    const steps = path.length;
    const frames: Keyframe[] = stops.flatMap(([px, py], index) => {
      const here = { transform: `translate(${px}px, ${py}px)`, offset: index / steps };
      if (index === steps) return [here];
      const [nx, ny] = stops[index + 1]!;
      const hop = `translate(${(px! + nx!) / 2}px, ${(py! + ny!) / 2 - 34}px)`;
      return [here, { transform: hop, offset: (index + 0.5) / steps }];
    });
    const animation = element.animate(frames, { duration: steps * STEP_MS, easing: "linear" });
    const ticks = path.map((_, index) =>
      setTimeout(() => playSound("step", 0.7), (index + 1) * STEP_MS),
    );
    return () => {
      animation.cancel();
      ticks.forEach(clearTimeout);
    };
    // Mỗi lần chiếu chạy đúng một lượt; toạ độ đổi vì người khác ghé vào thì để CSS lo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    previous.current = [x, y];
  }, [x, y]);

  const player = snapshot.seats[seat];
  if (!player) return null;
  return (
    <g
      ref={ref}
      className="tc-token"
      data-out={scene.out[seat]}
      data-moving={path !== null}
      style={{ ...seatStyle(seat), transform: `translate(${x}px, ${y}px)` }}
      aria-hidden="true"
    >
      <ellipse cy="28" rx="25" ry="8" fill="#00000045" />
      <path d="M-23 22Q0 36 23 22L15 6H-15Z" fill="var(--seat)" stroke="#fff" strokeWidth="3" />
      <circle cy="-6" r="27" fill="var(--seat)" stroke="#fff" strokeWidth="3.500" />
      <foreignObject x="-22" y="-28" width="44" height="44">
        <Avatar id={player.avatar} className="size-full" />
      </foreignObject>
      {scene.jailed[seat] && (
        <path
          className="tc-bars"
          d="M-26 -36V30M-9 -36V30M9 -36V30M26 -36V30M-31 -36H31M-31 30H31"
          stroke="#26323f"
          strokeWidth="6"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

function partyPoint(party: Party, scene: Playback["scene"]): [number, number] {
  if (party === "bank") return [BOARD / 2, BOARD / 2];
  return tileCenter(party === "pot" ? FESTIVAL : scene.positions[party]!);
}

/** Đồng tiền bay từ người trả sang người nhận. */
function Coins({ from, to, scene }: { from: Party; to: Party; scene: Playback["scene"] }) {
  const [x, y] = partyPoint(from, scene);
  const [toX, toY] = partyPoint(to, scene);
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => (
        <g
          key={index}
          className="tc-coin"
          style={
            {
              "--dx": `${toX - x}px`,
              "--dy": `${toY - y}px`,
              "--sway": `${((index % 4) - 1.5) * 34}px`,
              animationDelay: `${index * 45}ms`,
            } as CSSProperties
          }
        >
          <circle r="15" fill="#ffd34d" stroke="#b9770e" strokeWidth="3.500" />
          <path d="M-5 -5H5V5H-5Z" fill="none" stroke="#b9770e" strokeWidth="3" />
        </g>
      ))}
    </g>
  );
}

/** Ô vừa đổi chủ, vừa xây hay vừa bị bão thì loé viền một lần. */
function TileFlash({ event }: { event: NonNullable<Playback["event"]> }) {
  const tiles =
    event.type === "set"
      ? LOTS.filter((index) => {
          const tile = TILES[index]!;
          return tile.kind === "land" && tile.group === event.group;
        })
      : event.type === "buy" ||
          event.type === "takeover" ||
          event.type === "build" ||
          event.type === "damage"
        ? [event.tile]
        : event.type === "sell"
          ? event.tiles
          : event.type === "pay" && event.tile !== null
            ? [event.tile]
            : [];
  const bad = event.type === "damage" || event.type === "sell" || event.type === "pay";
  return tiles.map((index) => {
    const { x, y, w, h } = tileBox(index);
    return (
      <rect
        key={index}
        className="tc-flash"
        x={x + 3}
        y={y + 3}
        width={w - 6}
        height={h - 6}
        rx="6"
        stroke={bad ? "#e2352b" : "#ffd34d"}
      />
    );
  });
}
