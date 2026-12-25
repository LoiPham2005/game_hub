"use client";

import { BookOpen, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { GameId } from "@/games/catalog";
import { ROLES, type Role } from "@/games/werewolf/logic";
import { RoleArt } from "./werewolf-art";

/** Luật chơi của một game, dùng ở sảnh và trong phòng. `myRole`: vai mình đang giữ trong Ma Sói. */
export function GameRules({ gameId, myRole = null }: { gameId: GameId; myRole?: Role | null }) {
  const t = useTranslations("games");
  // Kiểu của `t.raw` chỉ nhận khoá lá; ở đây cần cả nhóm để số dòng luật mỗi game tuỳ ý.
  const rules = Object.values(
    t.raw(`rules.${gameId}` as "rules.caro.1") as unknown as Record<string, string>,
  );
  return (
    <>
      {/* Đang giữ vai thì cái cần đọc nhất là vai của mình. */}
      {myRole && <RoleGuide myRole={myRole} />}
      {myRole && <h3 className="mt-6 mb-2 text-lg font-bold">{t("lobby.rules")}</h3>}
      <ul className="list-disc space-y-2 pl-5 marker:text-muted">
        {rules.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {gameId === "werewolf" && !myRole && (
        <div className="mt-6">
          <RoleGuide myRole={null} />
        </div>
      )}
    </>
  );
}

function RoleGuide({ myRole }: { myRole: Role | null }) {
  const t = useTranslations("games.werewolf");
  // Vai của mình lên đầu, mở ra là thấy ngay.
  const roles = [...ROLES].sort((a, b) => Number(b === myRole) - Number(a === myRole));
  return (
    <>
      <h3 className="mb-2 text-lg font-bold">{t("roleGuide")}</h3>
      <ul className="grid gap-2">
        {roles.map((role) => (
          <li
            key={role}
            className={`flex items-start gap-3 rounded-token-md p-2.5 ${role === myRole ? "bg-elevated outline-2 outline-brand" : ""}`}
          >
            <RoleArt role={role} className="size-14 rounded-token-md" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                {role === myRole
                  ? t("youAre", { role: t(`roles.${role}.name`) })
                  : t(`roles.${role}.name`)}
              </p>
              <p>{t(`roles.${role}.about`)}</p>
              <p className="mt-0.5 text-sm text-muted">{t(`roles.${role}.how`)}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Nút mở luật chơi ngay trong phòng, khỏi phải rời ván ra sảnh để đọc. */
export function RulesButton({
  gameId,
  myRole,
  children,
  ...button
}: { gameId: GameId; myRole?: Role | null; children?: ReactNode } & ButtonProps) {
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
        <dialog
          ref={(element) => {
            if (element && !element.open) element.showModal();
          }}
          aria-label={title}
          className="app-dialog app-dialog-wide"
          onClose={() => setOpen(false)}
          onClick={(event) => {
            // Khung bên trong phủ kín hộp thoại, nên bấm trúng chính nó tức là bấm ra nền.
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div className="flex max-h-[85dvh] flex-col text-left">
            <div className="flex items-center gap-3 border-b border-line py-3 pr-3 pl-5">
              <h2 className="flex-1 text-xl font-extrabold">{title}</h2>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t("closeRules")}
                onClick={() => setOpen(false)}
              >
                <X className="size-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="overflow-y-auto p-5">
              <GameRules gameId={gameId} myRole={myRole} />
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
