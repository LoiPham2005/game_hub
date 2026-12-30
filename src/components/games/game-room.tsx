"use client";

import { Check, Link2, LogOut, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { InviteFriends } from "@/components/friends/invite-friends";
import { Button } from "@/components/ui/button";
import { useDialog } from "@/components/ui/dialog";
import { GAME_CATALOG, isCoop, type GameId } from "@/games/catalog";
import type { RoomSnapshot } from "@/games/protocol";
import type { WerewolfView } from "@/games/werewolf/game";
import { deckProblem, rolesOf } from "@/games/werewolf/roles";
import { cn } from "@/lib/cn";
import type { MoveErrorCode } from "@/games/types";
import { GAME_BOARDS } from "./boards";
import type { LiveFeed } from "./boards/types";
import { ChatBox } from "./chat-box";
import { GameThumb } from "./game-art";
import { RulesButton } from "./game-rules";
import { InviteCard, useCopyLink } from "./invite-card";
import { PrankBar } from "./prank-bar";
import { WinConfetti } from "./win-confetti";
import { PrankLayer } from "./prank-layer";
import { RoleSetup } from "./role-setup";
import { SeatList } from "./seat-list";
import { setMuted, useMuted } from "./sound";
import { useGameRoom } from "./use-game-room";

/** Bàn vuông cần thêm chỗ bên cạnh cho biên bản hoặc xúc xắc, bàn bida cần rộng cho bi đủ to. */
const WIDE_BOARDS: ReadonlySet<string> = new Set<GameId>([
  "chess",
  "xiangqi",
  "caro",
  "fishing",
  "archery",
  "blocks",
  "billiards",
  "ludo",
  "loto",
  "baucua",
  "claypot",
  "football",
  "badminton",
  "shootout",
  "tanks",
  "zombie",
  "prophunt",
]);
/** Các game khác tự có màn ăn mừng trên bàn. */
const CONFETTI_GAMES: ReadonlySet<string> = new Set<GameId>([
  "chess",
  "xiangqi",
  "caro",
  "fishing",
  "archery",
  "blocks",
  "billiards",
  "ludo",
  "tienlen",
]);
const MOVE_ERRORS: ReadonlySet<string> = new Set<MoveErrorCode>([
  "notYourTurn",
  "cellTaken",
  "invalidMove",
  "invalidCombo",
  "mustIncludeLowest",
  "cannotBeat",
  "sameGuard",
  "sameSilence",
  "silenced",
  "saidEnough",
  "sheetTaken",
  "tooLate",
]);

export function GameRoom({ roomId }: { roomId: string }) {
  const t = useTranslations("games");
  const router = useRouter();
  const dialog = useDialog();
  const { snapshot, status, chat, pranks, live, notice, send, leave, reconnect } =
    useGameRoom(roomId);

  const ply = snapshot?.game?.ply;
  const onMove = useCallback((move: unknown) => send("move", { ply, move }), [send, ply]);

  if (status === "gone" || status === "replaced" || status === "updated") {
    const replaced = status === "replaced";
    const key = status === "gone" ? "notFound" : status;
    return (
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="text-2xl font-extrabold">{t(`room.${key}Title`)}</h1>
        <p className="mt-2 mb-6 text-muted">{t(`room.${key}`)}</p>
        {replaced ? (
          <Button size="lg" onClick={reconnect}>
            {t("room.takeBack")}
          </Button>
        ) : (
          <Button asChild size="lg">
            <Link href="/">{t("room.backToLobby")}</Link>
          </Button>
        )}
      </main>
    );
  }
  if (!snapshot) {
    return (
      <main className="py-24 text-center" aria-busy="true">
        <div className="spinner mb-4" />
        <p>{t("room.connecting")}</p>
      </main>
    );
  }

  const seat = snapshot.you.seat;
  const playing = snapshot.status === "playing";
  const me = seat === null ? null : snapshot.seats[seat];
  const village =
    snapshot.gameId === "werewolf" ? (snapshot.game?.view as WerewolfView | undefined) : undefined;

  async function exit() {
    if (playing && me && !me.forfeited && !me.out) {
      const message = t("room.confirmLeave");
      const confirmLabel = t("room.leave");
      if (!(await dialog.confirm({ message, confirmLabel, destructive: true }))) return;
    }
    const lobby = `/games/${snapshot!.gameId}` as const;
    await leave();
    router.push(lobby);
  }

  return (
    <main
      className={cn(
        "mx-auto px-3 pt-4 sm:px-6 lg:px-8",
        WIDE_BOARDS.has(snapshot.gameId) ? "max-w-7xl" : "max-w-6xl",
      )}
    >
      <header className="mb-4 flex items-center gap-2">
        <GameThumb gameId={snapshot.gameId} className="mr-1 size-11 max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-extrabold">{t(`names.${snapshot.gameId}`)}</h1>
          <p className="text-sm text-muted" aria-live="polite">
            <StatusLine snapshot={snapshot} />
          </p>
        </div>
        <RulesButton gameId={snapshot.gameId} myRole={village?.role} deck={village?.deck} />
        <CopyLink />
        <SoundToggle />
        <Button variant="outline" onClick={() => void exit()} aria-label={t("room.leave")}>
          <LogOut className="size-4 sm:mr-2" aria-hidden="true" />
          <span className="max-sm:hidden">{t("room.leave")}</span>
        </Button>
      </header>

      {status !== "online" && (
        <p role="status" className="alert alert-warning mb-3">
          {t("room.reconnecting")}
        </p>
      )}
      {snapshot.maintenanceMs !== null && (
        <p role="status" className="alert alert-warning mb-3 text-content">
          {playing
            ? t("room.maintenancePlaying", {
                minutes: Math.max(1, Math.ceil(snapshot.maintenanceMs / 60_000)),
              })
            : t("room.maintenanceIdle")}
        </p>
      )}
      {me?.away && playing && (
        <div className="alert alert-warning mb-3 flex flex-wrap items-center gap-3">
          <span className="flex-1">{t("room.awayYou")}</span>
          <Button size="sm" onClick={() => send("back")}>
            {t("room.back")}
          </Button>
        </div>
      )}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
        aria-live="assertive"
      >
        {notice && (
          <p
            key={notice.id}
            className="rounded-token-md bg-content px-4 py-2.5 font-medium text-canvas"
          >
            {MOVE_ERRORS.has(notice.code)
              ? t(`moveErrors.${notice.code as MoveErrorCode}`)
              : t(`roomErrors.${notice.code as Exclude<typeof notice.code, MoveErrorCode>}`)}
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_1fr]">
        <div className="min-w-0 max-lg:order-2 lg:col-start-1 lg:row-span-3 lg:row-start-1">
          {snapshot.status !== "playing" && <Controls snapshot={snapshot} send={send} />}
          {snapshot.game && <Board snapshot={snapshot} onMove={onMove} live={live} />}
        </div>
        <SeatList snapshot={snapshot} send={send} />
        <PrankBar snapshot={snapshot} send={send} />
        <div className="panel order-4 self-start lg:col-start-2">
          <ChatBox
            messages={chat}
            youId={snapshot.you.playerId}
            onSend={(text) => send("chat", { text })}
          />
        </div>
      </div>
      <PrankLayer pranks={pranks} you={seat} />
      {CONFETTI_GAMES.has(snapshot.gameId) && (
        <WinConfetti
          isWinner={
            snapshot.status === "finished" && seat !== null && snapshot.result?.places[seat] === 1
          }
        />
      )}
    </main>
  );
}

function Board({
  snapshot,
  onMove,
  live,
}: {
  snapshot: RoomSnapshot;
  onMove: (move: unknown) => void;
  live: LiveFeed;
}) {
  const game = snapshot.game!;
  const you = snapshot.you.seat;
  const GameBoard = GAME_BOARDS[snapshot.gameId];
  return (
    <GameBoard
      snapshot={snapshot}
      you={you}
      active={snapshot.status === "playing" && you !== null && game.turnSeat === you}
      onMove={onMove}
      live={live}
      view={game.view}
    />
  );
}

function StatusLine({ snapshot }: { snapshot: RoomSnapshot }) {
  const t = useTranslations("games.room");
  const { game, you, status, seats, spectatorCount } = snapshot;
  const parts: string[] = [];
  if (status === "playing" && game?.turnSeat != null) {
    parts.push(
      game.turnSeat === you.seat
        ? t("yourTurn")
        : t("turnOf", { name: seats[game.turnSeat]?.name ?? "" }),
    );
  }
  if (you.seat === null) parts.push(t("youAreWatching"));
  if (spectatorCount > 0) parts.push(t("spectators", { count: spectatorCount }));
  return (
    parts.join(" · ") ||
    t(status === "finished" ? "finished" : "seated", {
      count: seats.filter(Boolean).length,
      total: seats.length,
    })
  );
}

/** Bảng điều khiển trước và sau ván: kết quả, sẵn sàng, bắt đầu. */
function Controls({
  snapshot,
  send,
}: {
  snapshot: RoomSnapshot;
  send: ReturnType<typeof useGameRoom>["send"];
}) {
  const t = useTranslations("games.room");
  const tNames = useTranslations("games.names");
  const { seats, you, hostId, minPlayers, status, autoStartMs } = snapshot;
  const me = you.seat === null ? null : seats[you.seat];
  const players = seats.filter((seat) => seat !== null);
  const isHost = you.playerId === hostId;
  const deck = String(snapshot.options.roles);
  const enough = players.length >= minPlayers;
  const canStart = autoStartMs === null && snapshot.maintenanceMs === null;
  const canInvite = seats.includes(null) && snapshot.maintenanceMs === null;
  const playerCount = Math.max(minPlayers, players.length);
  const roles = snapshot.gameId === "werewolf" ? rolesOf(deck, playerCount) : null;
  const isBadDeck = roles !== null && deckProblem(roles, playerCount) !== null;
  const allReady = players.every((seat) => seat.ready || seat.playerId === hostId);

  return (
    <section className="panel mb-5 text-center">
      {snapshot.result ? (
        <Result snapshot={snapshot} />
      ) : (
        <h2 className="text-2xl font-extrabold">{t(enough ? "readyTitle" : "waitingTitle")}</h2>
      )}
      {autoStartMs !== null && <Countdown key={autoStartMs} ms={autoStartMs} />}

      {snapshot.gameId === "werewolf" && (
        <div className="mt-4 rounded-token-md border border-line p-3 sm:p-4">
          <RoleSetup
            playerCount={playerCount}
            value={deck}
            {...(isHost &&
              snapshot.mode !== "quick" && {
                onChange: (value: string) => send("options", { roles: value }),
              })}
          />
        </div>
      )}
      <div className="mt-4 flex flex-col items-center gap-2 empty:hidden">
        {me && isHost && canStart && (
          <>
            <Button
              size="lg"
              disabled={!enough || !allReady || isBadDeck}
              onClick={() => send("start")}
            >
              {t(status === "finished" ? "rematch" : "start")}
            </Button>
            {!enough && <p className="text-muted">{t("needPlayers", { count: minPlayers })}</p>}
            {enough && !allReady && <p className="text-muted">{t("waitReady")}</p>}
          </>
        )}
        {me && !isHost && canStart && (
          <>
            <Button
              size="lg"
              variant={me.ready ? "outline" : "default"}
              onClick={() => send("ready", { ready: !me.ready })}
            >
              {t(me.ready ? "unready" : status === "finished" ? "rematch" : "ready")}
            </Button>
            {me.ready && <p className="text-muted">{t("waitHost")}</p>}
          </>
        )}
      </div>
      {me && canInvite && <InviteFriends snapshot={snapshot} />}
      {status === "waiting" && canInvite && <InviteCard gameName={tNames(snapshot.gameId)} />}
    </section>
  );
}

function Result({ snapshot }: { snapshot: RoomSnapshot }) {
  const t = useTranslations("games.result");
  const format = useFormatter();
  const { names, places, reason, ratingDeltas } = snapshot.result!;
  const seat = snapshot.you.seat;
  // Người mới ngồi vào sau ván không phải người vừa đấu.
  const played = seat !== null && snapshot.seats[seat]?.name === names[seat];
  const isDraw = places.every((place) => place === 1);
  const winner = names[places.indexOf(1)] ?? "";
  const place = played ? places[seat]! : null;
  const isParty = GAME_CATALOG[snapshot.gameId].party === true;
  const isTogether = isCoop(snapshot.gameId, snapshot.options);

  const title = isTogether
    ? t(places.includes(1) ? "coopWon" : "coopLost")
    : isDraw
      ? t("draw")
      : place === 1
        ? t("win")
        : isParty
          ? t(place === null ? "ended" : "teamLost")
          : place !== null && places.length > 2
            ? t("place", { place })
            : t("winner", { name: winner });
  const delta = played ? ratingDeltas[seat] : null;

  return (
    <>
      <h2 className="text-3xl font-extrabold">{title}</h2>
      {reason === "forfeit" && place === 1 && <p className="mt-1 text-muted">{t("forfeit")}</p>}
      {delta != null && (
        <p className="mt-1 text-lg font-bold">
          {t("rating", { delta: format.number(delta, { signDisplay: "exceptZero" }) })}
        </p>
      )}
      {isParty && !isDraw && !isTogether && (
        <p className="mt-1 text-muted">
          {t("winners", { names: names.filter((_, index) => places[index] === 1).join(", ") })}
        </p>
      )}
      {!isParty && places.length > 2 && (
        <ol className="mt-2 flex flex-wrap justify-center gap-x-5 text-muted">
          {places
            .map((value, index) => ({ value, index }))
            .sort((a, b) => a.value - b.value)
            .map(({ value, index }) => (
              <li key={index}>
                {value}. {names[index]}
              </li>
            ))}
        </ol>
      )}
    </>
  );
}

function Countdown({ ms }: { ms: number }) {
  const t = useTranslations("games.room");
  const [left, setLeft] = useState(ms);
  useEffect(() => {
    const started = performance.now();
    const timer = setInterval(() => setLeft(Math.max(0, ms - (performance.now() - started))), 250);
    return () => clearInterval(timer);
  }, [ms]);
  return (
    <p className="mt-2 text-lg font-medium tabular-nums">
      {t("autoStart", { seconds: Math.ceil(left / 1000) })}
    </p>
  );
}

function CopyLink() {
  const t = useTranslations("games.room");
  const { copied, copy } = useCopyLink();
  const Icon = copied ? Check : Link2;
  return (
    <Button variant="outline" onClick={() => void copy()} aria-label={t("copyLink")}>
      <Icon className="size-4 sm:mr-2" aria-hidden="true" />
      <span className="max-sm:hidden">{t(copied ? "copied" : "copyLink")}</span>
    </Button>
  );
}

function SoundToggle() {
  const t = useTranslations("games.room");
  const muted = useMuted();
  const Icon = muted ? VolumeX : Volume2;
  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={t(muted ? "unmute" : "mute")}
      onClick={() => setMuted(!muted)}
    >
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );
}
