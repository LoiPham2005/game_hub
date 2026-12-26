import type { CSSProperties } from "react";

/** Vị trí chấm trong lưới 3 × 3, đánh số từ 1. */
const PIPS: Record<number, number[]> = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};
/** Góc xoay để mặt số này quay ra trước. */
const FACING: Record<number, [number, number]> = {
  1: [0, 0],
  2: [0, -90],
  3: [-90, 0],
  4: [90, 0],
  5: [0, 90],
  6: [0, 180],
};

function Die({ value, spins, tilt }: { value: number; spins: number; tilt: number }) {
  const [x, y] = FACING[value]!;
  return (
    <span className="tc-die">
      <span
        className="tc-cube"
        style={
          {
            "--rx": `${x + spins * 720}deg`,
            "--ry": `${y + spins * 360 * tilt}deg`,
          } as CSSProperties
        }
      >
        {[1, 2, 3, 4, 5, 6].map((face) => (
          <span key={face} className="tc-face" data-face={face}>
            {PIPS[face]!.map((cell) => (
              <i
                key={cell}
                style={{ gridArea: `${Math.ceil(cell / 3)} / ${((cell - 1) % 3) + 1}` }}
              />
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}

/** `rolls` tăng sau mỗi lần đổ: số vòng xoay cộng dồn nên hai lần ra cùng số vẫn thấy lăn. */
export function Dice({ dice, rolls }: { dice: [number, number]; rolls: number }) {
  return (
    <span className="tc-dice" key="dice">
      <Die value={dice[0]} spins={rolls} tilt={1} />
      <Die value={dice[1]} spins={rolls} tilt={-1} />
    </span>
  );
}
