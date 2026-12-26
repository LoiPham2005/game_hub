"use client";

import type { Room } from "@colyseus/sdk";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type CLIENT_MESSAGES,
  CLOSE_REPLACED,
  SERVER_MESSAGES,
  type ChatMessage,
  type PrankEvent,
  type RoomErrorCode,
  type RoomSnapshot,
} from "@/games/protocol";
import type { LudoView } from "@/games/ludo/game";
import type { MoveErrorCode } from "@/games/types";
import type { LiveFeed } from "./boards/types";
import { requestApi } from "./request-api";
import { playSound } from "./sound";

function createLiveFeed(): LiveFeed {
  let latest: unknown = null;
  const listeners = new Set<() => void>();
  return {
    latest: () => latest,
    push: (view) => {
      latest = view;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type ConnectionStatus = "connecting" | "online" | "reconnecting" | "replaced" | "gone";
export type RoomNotice = { id: number; code: RoomErrorCode | MoveErrorCode };

const RETRY_DELAYS_MS = [500, 1_000, 2_000, 3_000, 5_000, 5_000, 8_000, 8_000, 10_000];

function playSnapshotSound(previous: RoomSnapshot | null, next: RoomSnapshot): void {
  if (!previous?.game || !next.game) return;
  const seat = next.you.seat;
  if (next.status === "finished" && previous.status === "playing") {
    playSound(seat === null || next.result?.places[seat] === 1 ? "win" : "lose");
    return;
  }
  if (previous.game.ply === next.game.ply) return;
  // Bida phát tiếng theo từng va chạm, Ma Sói theo từng cảnh, bom theo khung hình, Cờ Tỷ Phú theo
  // từng việc được chiếu: bàn chơi tự lo.
  if (["billiards", "werewolf", "bomber", "tycoon", "racing", "artillery"].includes(next.gameId))
    return;
  if (next.gameId === "ludo") {
    const before = previous.game.view as LudoView;
    const after = next.game.view as LudoView;
    if (after.roll && after.roll.count !== before.roll?.count) return playSound("roll");
    if (after.lastStep?.kicked) return playSound("kick");
  }
  const myTurn = seat !== null && next.game.turnSeat === seat;
  playSound(myTurn && previous.game.turnSeat !== seat ? "turn" : "place");
}

/**
 * Kết nối tới một phòng và giữ kết nối đó. Danh tính nằm trong vé nên nối lại chỉ là vào phòng
 * lần nữa: server nhận ra và trả đúng ghế.
 */
export function useGameRoom(roomId: string) {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [pranks, setPranks] = useState<PrankEvent[]>([]);
  const [live] = useState(createLiveFeed);
  const [notice, setNotice] = useState<RoomNotice | null>(null);
  const [attempt, setAttempt] = useState(0);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    let active = true;
    let retries = 0;
    let noticeId = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest: RoomSnapshot | null = null;

    const retry = () => {
      if (!active) return;
      const delay = RETRY_DELAYS_MS[retries++];
      if (delay === undefined) return setStatus("gone");
      setStatus(latest ? "reconnecting" : "connecting");
      timer = setTimeout(() => void connect(), delay);
    };

    const connect = async () => {
      try {
        const [{ Client }, { ticket, serverUrl }] = await Promise.all([
          import("@colyseus/sdk"),
          requestApi<{ ticket: string; serverUrl: string }>("/games/ticket", {}),
        ]);
        if (!active) return;
        const room: Room = await new Client(serverUrl).joinById(roomId, { ticket });
        room.reconnection.enabled = false;
        if (!active) return void room.leave(false);

        roomRef.current = room;
        room.onMessage(SERVER_MESSAGES.room, (next: RoomSnapshot) => {
          if (!active) return;
          retries = 0;
          playSnapshotSound(latest, next);
          latest = next;
          if (next.game) live.push(next.game.view);
          setSnapshot(next);
          setStatus("online");
        });
        room.onMessage(SERVER_MESSAGES.frame, (view: unknown) => live.push(view));
        room.onMessage(SERVER_MESSAGES.chat, (message: ChatMessage) =>
          // Vào lại phòng thì server gửi lại lịch sử, lọc theo id để không bị lặp.
          setChat((list) =>
            list.some(({ id }) => id === message.id) ? list : [...list, message].slice(-60),
          ),
        );
        room.onMessage(SERVER_MESSAGES.prank, (prank: PrankEvent) =>
          setPranks((list) => [...list, prank].slice(-12)),
        );
        room.onMessage(SERVER_MESSAGES.error, ({ code }: { code: RoomNotice["code"] }) =>
          setNotice({ id: ++noticeId, code }),
        );
        room.onLeave((code) => {
          if (!active) return;
          roomRef.current = null;
          if (code === CLOSE_REPLACED) setStatus("replaced");
          else retry();
        });
      } catch (error) {
        // Phòng không tồn tại thì thử lại vô ích; lỗi khác (mạng, server khởi động lại) thì thử.
        if (active && /not found|is locked/i.test((error as Error).message)) setStatus("gone");
        else retry();
      }
    };

    // Hoãn một nhịp: StrictMode chạy effect hai lần, mà hai yêu cầu xin vé song song lúc chưa có
    // cookie sẽ sinh ra HAI khách — người giữ ghế không phải người đang ngồi trước màn hình.
    timer = setTimeout(() => void connect(), 0);
    return () => {
      active = false;
      clearTimeout(timer);
      // Chỉ ngắt kết nối, KHÔNG rời phòng: server giữ ghế để người chơi quay lại.
      void roomRef.current?.leave(false);
      roomRef.current = null;
    };
  }, [roomId, attempt, live]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3_000);
    return () => clearTimeout(timer);
  }, [notice]);

  const send = useCallback((type: keyof typeof CLIENT_MESSAGES, payload: unknown = {}) => {
    roomRef.current?.send(type, payload);
  }, []);

  const leave = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    room?.removeAllListeners();
    await room?.leave(true);
  }, []);

  const reconnect = useCallback(() => {
    setStatus("connecting");
    setAttempt((value) => value + 1);
  }, []);

  return { snapshot, status, chat, pranks, live, notice, send, leave, reconnect };
}
