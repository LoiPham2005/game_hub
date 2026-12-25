"use client";

import type { Room } from "@colyseus/sdk";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { requestApi } from "@/components/games/request-api";
import {
  PRESENCE_MESSAGES,
  PRESENCE_ROOM_ID,
  type FriendsChanged,
  type Presence,
  type RoomInvite,
} from "@/games/protocol";
import { SocialToasts, type SocialToast } from "./social-toasts";

export type Person = { userId: string; name: string };
type FriendList = {
  friends: (Person & Presence)[];
  incoming: Person[];
  outgoing: Person[];
};
export type Relation = "friend" | "incoming" | "outgoing" | "none";

type Social = {
  list: FriendList | null;
  refresh: () => Promise<void>;
  /** Xin kết bạn, hoặc đồng ý nếu người kia đã xin trước. */
  add: (person: Person) => Promise<void>;
  /** Huỷ kết bạn, từ chối hoặc rút lời mời. */
  remove: (userId: string) => Promise<void>;
  /** `true` khi lời mời đã tới máy bạn. */
  invite: (userId: string, roomId: string) => Promise<boolean>;
};

/** `null` = chưa đăng nhập: khách không có bạn bè. */
const SocialContext = createContext<Social | null>(null);
export const useSocial = () => useContext(SocialContext);

export function relationOf(list: FriendList, userId: string): Relation {
  const has = (people: Person[]) => people.some((person) => person.userId === userId);
  if (has(list.friends)) return "friend";
  if (has(list.incoming)) return "incoming";
  return has(list.outgoing) ? "outgoing" : "none";
}

const RETRY_MAX_MS = 30_000;
const TOAST_MS = { invite: 60_000, request: 20_000, message: 5_000 } as const;

/** Giữ một kết nối tới game server trên mọi trang: báo mình đang online và nhận lời mời. */
export function SocialProvider({
  userId,
  children,
}: {
  userId: string | null;
  children: ReactNode;
}) {
  // `key`: đổi tài khoản thì bỏ sạch danh sách và lời mời của tài khoản cũ.
  return userId ? <Connected key={userId}>{children}</Connected> : children;
}

function Connected({ children }: { children: ReactNode }) {
  const t = useTranslations("games.friends");
  const [list, setList] = useState<FriendList | null>(null);
  const [toasts, setToasts] = useState<SocialToast[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (toast: SocialToast) => {
      clearTimeout(timers.current.get(toast.id));
      timers.current.set(
        toast.id,
        setTimeout(() => dismiss(toast.id), TOAST_MS[toast.kind]),
      );
      // Cùng một người mời lại thì thay cái cũ, không xếp chồng.
      setToasts((current) => [...current.filter(({ id }) => id !== toast.id), toast].slice(-3));
    },
    [dismiss],
  );
  const showError = useCallback(
    (error: unknown) =>
      show({
        kind: "message",
        id: "error",
        text: error instanceof Error ? error.message : t("failed"),
      }),
    [show, t],
  );

  const refresh = useCallback(async () => {
    try {
      setList(await requestApi<FriendList>("/friends"));
    } catch {
      // Mất mạng thoáng qua: giữ danh sách cũ, lần sau tải lại.
    }
  }, []);

  useEffect(() => {
    let active = true;
    let retries = 0;
    let room: Room | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const retry = () => {
      if (active)
        timer = setTimeout(() => void connect(), Math.min(1_000 * 2 ** retries++, RETRY_MAX_MS));
    };
    const connect = async () => {
      try {
        const [{ Client }, { ticket, serverUrl }] = await Promise.all([
          import("@colyseus/sdk"),
          requestApi<{ ticket: string; serverUrl: string }>("/games/ticket", {}),
        ]);
        if (!active) return;
        const joined: Room = await new Client(serverUrl).joinById(PRESENCE_ROOM_ID, { ticket });
        joined.reconnection.enabled = false;
        if (!active) return void joined.leave();
        room = joined;
        if (retries > 0) void refresh();
        retries = 0;
        room.onMessage(PRESENCE_MESSAGES.friends, ({ request }: FriendsChanged) => {
          void refresh();
          if (request) show({ kind: "request", id: `request:${request.userId}`, person: request });
        });
        room.onMessage(PRESENCE_MESSAGES.invite, (invite: RoomInvite) =>
          show({ kind: "invite", id: `invite:${invite.from.userId}`, invite }),
        );
        room.onLeave(retry);
      } catch {
        retry();
      }
    };

    // Hoãn một nhịp để StrictMode không mở hai kết nối. Danh sách tải riêng, không đợi game server.
    timer = setTimeout(() => {
      void refresh();
      void connect();
    }, 0);
    const pending = timers.current;
    return () => {
      active = false;
      clearTimeout(timer);
      for (const pendingTimer of pending.values()) clearTimeout(pendingTimer);
      void room?.leave();
    };
  }, [refresh, show]);

  const social = useMemo<Social>(() => {
    const change = async (action: () => Promise<unknown>) => {
      try {
        await action();
        return true;
      } catch (error) {
        showError(error);
        return false;
      }
    };
    return {
      list,
      refresh,
      add: async ({ userId, name }) => {
        await change(async () => {
          const { status } = await requestApi<{ status: "pending" | "accepted" }>("/friends", {
            userId,
          });
          dismiss(`request:${userId}`);
          if (status === "accepted") {
            show({ kind: "message", id: `added:${userId}`, text: t("added", { name }) });
          }
        });
        await refresh();
      },
      remove: async (userId) => {
        await change(() => requestApi(`/friends/${userId}`, undefined, "DELETE"));
        dismiss(`request:${userId}`);
        await refresh();
      },
      invite: (userId, roomId) => change(() => requestApi(`/friends/${userId}/invite`, { roomId })),
    };
  }, [list, refresh, dismiss, show, showError, t]);

  return (
    <SocialContext value={social}>
      {children}
      <SocialToasts
        toasts={toasts}
        dismiss={dismiss}
        accept={(person) => void social.add(person)}
      />
    </SocialContext>
  );
}
