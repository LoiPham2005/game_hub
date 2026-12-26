import type { CSSProperties } from "react";

type Spot = readonly [x: number, y: number];
const PIPS: Record<number, readonly Spot[]> = {
  1: [[2, 2]],
  2: [
    [1, 1],
    [3, 3],
  ],
  3: [
    [1, 1],
    [2, 2],
    [3, 3],
  ],
  4: [
    [1, 1],
    [1, 3],
    [3, 1],
    [3, 3],
  ],
  5: [
    [1, 1],
    [1, 3],
    [2, 2],
    [3, 1],
    [3, 3],
  ],
  6: [
    [1, 1],
    [1, 2],
    [1, 3],
    [3, 1],
    [3, 2],
    [3, 3],
  ],
};
/** Góc đặt từng mặt trên khối; xoay cả khối ngược lại thì mặt đó quay ra trước. */
const FACES: Record<number, Spot> = {
  1: [0, 0],
  2: [0, -90],
  3: [90, 0],
  4: [-90, 0],
  5: [0, 90],
  6: [0, 180],
};

/** Xúc xắc khối thật, mỗi lần đổ lăn thêm vài vòng rồi dừng đúng mặt. */
export function Die({ value, count }: { value: number; count: number }) {
  const [x, y] = FACES[value]!;
  return (
    <span className="die" role="img" aria-label={String(value)}>
      <span className="die-hop" key={count}>
        <span
          className="die-cube"
          style={
            {
              "--from-x": `${-x - 700}deg`,
              "--from-y": `${-y + 560}deg`,
              transform: `rotateX(${-x}deg) rotateY(${-y}deg)`,
            } as CSSProperties
          }
        >
          {Object.entries(FACES).map(([face, [fx, fy]]) => (
            <svg
              key={face}
              viewBox="0 0 4 4"
              style={{
                transform: `rotateY(${fy}deg) rotateX(${fx}deg) translateZ(calc(var(--side) / 2))`,
              }}
            >
              {PIPS[Number(face)]!.map(([cx, cy]) => (
                <circle
                  key={`${cx}${cy}`}
                  cx={cx}
                  cy={cy}
                  r={face === "1" ? 0.62 : 0.4}
                  fill={face === "1" || face === "4" ? "#d3302a" : "#1f2430"}
                />
              ))}
            </svg>
          ))}
        </span>
      </span>
    </span>
  );
}
