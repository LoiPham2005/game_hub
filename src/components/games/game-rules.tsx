"use client";

import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { GameId } from "@/games/catalog";
import type { Role } from "@/games/werewolf/roles";
import { ROLE_GROUPS } from "./role-setup";
import { RoleArt } from "./werewolf-art";
import { WideDialog } from "./wide-dialog";

type RoleInfo = {
  /** Vai mình đang giữ trong Ma Sói. */
  myRole?: Role | null | undefined;
  /** Các vai có trong ván; chưa vào ván thì kể hết. */
  deck?: Role[] | null | undefined;
};

/** Luật chơi của một game, dùng ở sảnh và trong phòng. */
export function GameRules({ gameId, myRole = null, deck = null }: { gameId: GameId } & RoleInfo) {
  const t = useTranslations("games");
  // Kiểu của `t.raw` chỉ nhận khoá lá; ở đây cần cả nhóm để số dòng luật mỗi game tuỳ ý.
  const rules = Object.values(
    t.raw(`rules.${gameId}` as "rules.caro.1") as unknown as Record<string, string>,
  );
  return (
    <>
      {/* Đang giữ vai thì cái cần đọc nhất là vai của mình. */}
      {myRole && <RoleGuide myRole={myRole} deck={deck} />}
      {myRole && <h3 className="mt-6 mb-2 text-lg font-bold">{t("lobby.rules")}</h3>}
      <ul className="list-disc space-y-2 pl-5 marker:text-muted">
        {rules.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {gameId === "werewolf" && !myRole && (
        <div className="mt-6">
          <RoleGuide myRole={null} deck={deck} />
        </div>
      )}
    </>
  );
}

function RoleGuide({ myRole, deck }: { myRole: Role | null; deck: Role[] | null }) {
  const t = useTranslations("games.werewolf");
  return (
    <>
      <h3 className="mb-2 text-lg font-bold">{t("roleGuide")}</h3>
      {/* Vai của mình lên đầu, mở ra là thấy ngay. */}
      {myRole && (
        <ul className="mb-4">
          <RoleEntry role={myRole} isMine />
        </ul>
      )}
      {ROLE_GROUPS.map(({ camp, roles }) => {
        const shown = roles.filter((role) => role !== myRole && (!deck || deck.includes(role)));
        return shown.length === 0 ? null : (
          <section key={camp} className="mb-4">
            <h4 className="mb-1 font-bold text-muted">{t(`camps.${camp}`)}</h4>
            <ul className="grid gap-1">
              {shown.map((role) => (
                <RoleEntry key={role} role={role} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function RoleEntry({ role, isMine = false }: { role: Role; isMine?: boolean }) {
  const t = useTranslations("games.werewolf");
  const name = t(`roles.${role}.name`);
  return (
    <li
      className={`flex items-start gap-3 rounded-token-md p-2.5 ${isMine ? "bg-elevated outline-2 outline-brand" : ""}`}
    >
      <RoleArt role={role} className="size-14 rounded-token-md" />
      <div className="min-w-0 flex-1">
        <p className="font-bold">{isMine ? t("youAre", { role: name }) : name}</p>
        <p>{t(`roles.${role}.about`)}</p>
        <p className="mt-0.5 text-sm text-muted">{t(`roles.${role}.how`)}</p>
      </div>
    </li>
  );
}

/** Nút mở luật chơi ngay trong phòng, khỏi phải rời ván ra sảnh để đọc. */
export function RulesButton({
  gameId,
  myRole,
  deck,
  children,
  ...button
}: { gameId: GameId; children?: ReactNode } & RoleInfo & ButtonProps) {
  const t = useTranslations("games");
  const [open, setOpen] = useState(false);
  const title = t("rulesTitle", { game: t(`names.${gameId}`) });
  return (
    <>
      <Button
        variant="outline"
        aria-label={children ? undefined : t("lobby.rules")}
        onClick={() => setOpen(true)}
        {...button}
      >
        {children ?? (
          <>
            <BookOpen className="size-4 sm:mr-2" aria-hidden="true" />
            <span className="max-sm:hidden">{t("lobby.rules")}</span>
          </>
        )}
      </Button>
      {open && (
        <WideDialog title={title} closeLabel={t("closeRules")} onClose={() => setOpen(false)}>
          <GameRules gameId={gameId} myRole={myRole} deck={deck} />
        </WideDialog>
      )}
    </>
  );
}
