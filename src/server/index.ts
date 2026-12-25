import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { closeBotPool } from "./bot-pool";
import { startGameServer } from "./create-server";

/**
 * Entrypoint thứ hai của dự án: giữ các ván đang chơi trong RAM. Web (Next.js) và tiến trình
 * này dùng chung `src/games`, `src/services` và database, chỉ khác cách khởi động.
 */
startGameServer(env.GAME_SERVER_PORT).then(
  (server) => {
    server.onShutdown(closeBotPool);
    logger.info("Game server đã chạy", { port: env.GAME_SERVER_PORT });
  },
  (error: unknown) => {
    logger.error("Game server không khởi động được", error);
    process.exit(1);
  },
);
