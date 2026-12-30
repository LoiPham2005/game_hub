import { IllegalMoveError } from "./types";

export type Match<F, M> = { frame: F; inputs: M[][] };
export type Contest = { time: number; players: { score: number }[]; places: number[] | null };
export function rank(players: { score: number }[]) {
  return players.map((p) => 1 + players.filter((q) => q.score > p.score).length);
}
export function start<F extends Contest, M>(frame: F): Match<F, M> {
  return { frame, inputs: frame.players.map(() => []) };
}
// Một nhịp chỉ dùng một lệnh, kể cả khi nhận dồn cả chuỗi phím.
export function enqueue<F extends Contest, M, S extends Match<F, M>>(s: S, seat: number, m: M): S {
  const queue = s.inputs[seat];
  if (!queue) throw new IllegalMoveError("invalidMove");
  if (s.frame.places || s.frame.time < 0 || queue.length >= 4) return s;
  return { ...s, inputs: s.inputs.map((q, i) => (i === seat ? [...q, m] : q)) };
}
export function advance<F extends Contest, M>(s: Match<F, M>, frame: F): Match<F, M> {
  return { frame, inputs: s.inputs.map((q) => (q.length ? q.slice(1) : q)) };
}
export function idle<F extends Contest, M>(s: Match<F, M>) {
  return s.frame.time < 0 || s.frame.places
    ? []
    : s.inputs.flatMap((q, i) => (q.length ? [] : [i]));
}
export function result({ frame }: { frame: Contest }) {
  return frame.places ? { places: frame.places } : null;
}
export function hurry<S extends { frame: Contest }>(s: S): S {
  return { ...s, frame: { ...s.frame, places: s.frame.places ?? rank(s.frame.players) } };
}
