import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { closeBotPool } from "./bot-pool";
import { createGameServer } from "./create-server";

/**
 * Entrypoint thứ hai của dự án: giữ các ván đang chơi trong RAM. Web (Next.js) và tiến trình
 * này dùng chung `src/games`, `src/services` và database, chỉ khác cách khởi động.
 */
const server = createGameServer();
server.onShutdown(closeBotPool);

server.listen(env.GAME_SERVER_PORT).then(
  () => logger.info("Game server đã chạy", { port: env.GAME_SERVER_PORT }),
  (error: unknown) => {
    logger.error("Game server không khởi động được", error);
    process.exit(1);
  },
);
