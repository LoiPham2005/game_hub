import { matchMaker, type Room } from "@colyseus/core";
import { CLOSE_UPDATED, ROOM_NAME } from "@/games/protocol";
import { logger } from "@/lib/logger";

/**
 * Chế độ sắp bảo trì. Deploy lại là thay container, mà ván nằm trong RAM, nên trước khi thoát thì
 * ngừng mở ván mới và chờ các ván đang chơi xong. Quá hạn mới cắt ngang.
 */
const CHECK_EVERY_MS = 250;

/** Phần của phòng chơi mà ở đây cần; `GameRoom` import file này nên không import ngược lại. */
export interface DrainableRoom extends Room {
  /** Đang có ván, đang lưu kết quả, hoặc người chơi đang xem kết quả. */
  isBusy(): boolean;
  /** Gửi lại trạng thái để người trong phòng thấy thông báo. */
  announceDrain(): void;
}

let endsAt: number | null = null;

export const isDraining = (): boolean => endsAt !== null;

/** Còn bao lâu thì cắt ngang; `null` khi không bảo trì. */
export const drainMsLeft = (): number | null =>
  endsAt === null ? null : Math.max(0, endsAt - Date.now());

async function gameRooms(): Promise<DrainableRoom[]> {
  const listed = await matchMaker.query({ name: ROOM_NAME });
  return listed.flatMap(({ roomId }) => {
    const room = matchMaker.getLocalRoomById(roomId) as unknown as DrainableRoom | undefined;
    return room ? [room] : [];
  });
}

/** Xong khi không còn ván nào hoặc hết hạn; lúc đó mọi phòng đã đóng. */
export async function drain(limitMs: number): Promise<void> {
  if (isDraining()) return;
  // Không bao giờ trả về `null`: xong đây là tiến trình thoát, mở lại một nhịp là có phòng chết oan.
  endsAt = Date.now() + limitMs;
  const rooms = await gameRooms();
  logger.info("Sắp bảo trì: ngừng mở ván mới, chờ ván đang chơi xong", {
    playing: rooms.filter((room) => room.isBusy()).length,
    limitMs,
  });
  for (const room of rooms) room.announceDrain();

  let busy = rooms.filter((room) => room.isBusy());
  while (busy.length > 0 && Date.now() < endsAt) {
    await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
    busy = (await gameRooms()).filter((room) => room.isBusy());
  }
  if (busy.length > 0) logger.warn("Hết hạn chờ, cắt ngang ván đang chơi", { cut: busy.length });
  // Mã đóng riêng để trình duyệt báo "vừa cập nhật" thay vì cố nối lại vào phòng không còn.
  await Promise.all((await gameRooms()).map((room) => room.disconnect(CLOSE_UPDATED)));
}
