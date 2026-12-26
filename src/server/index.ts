import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { closeBotPool } from "./bot-pool";
import { startGameServer } from "./create-server";
import { drain, isDraining } from "./drain";

/**
 * Entrypoint thứ hai của dự án: giữ các ván đang chơi trong RAM. Web (Next.js) và tiến trình
 * này dùng chung `src/games`, `src/services` và database, chỉ khác cách khởi động.
 */
startGameServer(env.GAME_SERVER_PORT).then(
  (server) => {
    server.onShutdown(closeBotPool);

    // Docker gửi SIGTERM khi thay container: chờ ván đang chơi xong rồi mới thoát. Gửi thêm lần nữa,
    // hoặc SIGINT (Ctrl+C), là thoát ngay. Lúc dev thì `tsx watch` khởi động lại liên tục, khỏi chờ.
    process.on("SIGTERM", () => {
      if (isDraining() || env.NODE_ENV !== "production") return void server.gracefullyShutdown();
      drain(env.GAME_DRAIN_MINUTES * 60_000)
        .catch((error: unknown) => logger.error("Chờ ván đang chơi bị lỗi", error))
        .finally(() => void server.gracefullyShutdown());
    });
    process.on("SIGINT", () => void server.gracefullyShutdown());
    process.on("uncaughtException", (error) => {
      logger.error("Game server gặp lỗi không bắt được", error);
      void server.gracefullyShutdown(true, error);
    });

    logger.info("Game server đã chạy", { port: env.GAME_SERVER_PORT });
  },
  (error: unknown) => {
    logger.error("Game server không khởi động được", error);
    process.exit(1);
  },
);
