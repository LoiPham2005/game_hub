import { spawn } from "node:child_process";

// Chạy cùng lúc các script pnpm nêu trong tham số (web + game server); một bên chết thì tắt hết.
const children = process.argv
  .slice(2)
  .map((script) => spawn("pnpm", ["run", script], { stdio: "inherit" }));
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  process.exitCode = code;
}
for (const child of children) child.on("exit", (code) => stop(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));
