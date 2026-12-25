import { build } from "esbuild";

/**
 * Gom game server thành hai file chạy được không cần node_modules: image Docker nhỏ, và nội
 * dung giống nhau giữa hai lần build khi code game không đổi — nhờ đó deploy chỉ sửa web thì
 * container game không bị thay, ván đang chơi không mất.
 */
const shared = {
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  tsconfig: "tsconfig.scripts.json",
  // Gói tuỳ chọn, có thì dùng: `pg` và `ws` tự lùi về bản JS thuần khi thiếu.
  external: ["pg-native", "bufferutil", "utf-8-validate"],
  // Vài thư viện CommonJS trong gói vẫn gọi `require()` lúc chạy.
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
  logLevel: "warning",
};

await build({
  ...shared,
  entryPoints: ["src/server/index.ts", "src/server/bot-worker.ts"],
  outdir: "dist/game-server",
});

// Seed chạy trong image web: argon2 là gói nhị phân, dùng bản có sẵn trong node_modules của image đó.
await build({
  ...shared,
  entryPoints: ["prisma/seed.ts"],
  outdir: "dist/seed",
  external: [...shared.external, "@node-rs/argon2"],
});
console.log("build-game-server: dist/game-server, dist/seed");
