"use client";

import { Check, Minus, Plus, SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DECK_PRESETS,
  ROLES,
  balanceOf,
  campOf,
  deckProblem,
  formatDeck,
  isWolf,
  parseDeck,
  rolesOf,
  type Role,
} from "@/games/werewolf/roles";
import { cn } from "@/lib/cn";
import { WideDialog } from "./wide-dialog";
import { RoleArt } from "./werewolf-art";

type Props = {
  playerCount: number;
  value: string;
  /** Không có là chỉ được xem, không được đổi. */
  onChange?: (value: string) => void;
};

/** Vai chia theo phe, đúng thứ tự người chơi cần cân nhắc. */
export const ROLE_GROUPS = [
  { camp: "wolves", roles: ROLES.filter((role) => campOf(role) === "wolves") },
  { camp: "village", roles: ROLES.filter((role) => campOf(role) === "village") },
  {
    camp: "solo",
    roles: ROLES.filter((role) => !["wolves", "village"].includes(campOf(role))),
  },
] as const;

/** Chọn bộ vai của một ván Ma Sói, dùng ở sảnh và trong phòng chờ. */
export function RoleSetup({ playerCount, value, onChange }: Props) {
  const t = useTranslations("games.werewolf");
  const [open, setOpen] = useState(false);
  const roles = rolesOf(value, playerCount);
  const isCustom = typeof parseDeck(value) !== "string";
  const villagers = playerCount - (roles?.length ?? 0);

  return (
    <fieldset className="min-w-0 text-left">
      <legend className="mb-2 text-sm font-semibold">
        {t("setup.title", { count: playerCount })}
      </legend>
      {onChange && (
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-token-md bg-elevated p-1 sm:grid-cols-4">
          {DECK_PRESETS.map((preset) => (
            <label
              key={preset}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-token-sm px-2 text-center leading-tight font-semibold text-muted transition-colors hover:text-content has-checked:bg-surface has-checked:text-brand has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
            >
              <input
                type="radio"
                name="deck"
                className="sr-only"
                checked={value === preset}
                onChange={() => onChange(preset)}
              />
              {t(`setup.presets.${preset}`)}
            </label>
          ))}
        </div>
      )}
      {roles ? (
        <ul className="flex flex-wrap gap-1.5 text-sm">
          {[...new Set(roles)].map((role) => (
            <RoleChip
              key={role}
              role={role}
              count={roles.filter((other) => other === role).length}
            />
          ))}
          {villagers > 0 && <RoleChip role="villager" count={villagers} />}
        </ul>
      ) : (
        <p className="text-muted">{t("setup.randomAbout")}</p>
      )}
      {roles && <Balance roles={roles} playerCount={playerCount} />}
      {onChange && (
        <Button
          type="button"
          variant={isCustom ? "default" : "outline"}
          className="mt-3"
          onClick={() => setOpen(true)}
        >
          <SlidersHorizontal className="mr-2 size-4" aria-hidden="true" />
          {t(isCustom ? "setup.edit" : "setup.customize")}
        </Button>
      )}
      {open && onChange && (
        <WideDialog
          title={t("setup.title", { count: playerCount })}
          closeLabel={t("setup.close")}
          onClose={() => setOpen(false)}
          footer={
            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <Balance roles={roles ?? []} playerCount={playerCount} />
              </div>
              <Button size="lg" onClick={() => setOpen(false)}>
                {t("setup.done")}
              </Button>
            </div>
          }
        >
          <RolePicker playerCount={playerCount} value={value} onChange={onChange} />
        </WideDialog>
      )}
    </fieldset>
  );
}

export function RoleChip({ role, count }: { role: Role; count: number }) {
  const t = useTranslations("games.werewolf");
  return (
    <li
      className="flex items-center gap-1.5 rounded-token-md bg-elevated py-1 pr-2.5 pl-1"
      title={t(`roles.${role}.about`)}
    >
      <RoleArt role={role} className="size-7 rounded-token-sm" />
      {t("roleCount", { count, role: t(`roles.${role}.name`) })}
    </li>
  );
}

/** Ván nghiêng về phe nào, và vì sao chưa bắt đầu được. */
function Balance({ roles, playerCount }: { roles: Role[]; playerCount: number }) {
  const t = useTranslations("games.werewolf.setup");
  const problem = deckProblem(roles, playerCount);
  if (problem) {
    return (
      <p role="alert" className="mt-3 text-sm font-semibold text-danger">
        {t(`problems.${problem}`)}
      </p>
    );
  }
  const villagers = Array<Role>(playerCount - roles.length).fill("villager");
  // Máy tự đấu cho thấy quãng 1–2 điểm là hai bên ngang nhau.
  const lean = Math.max(-8, Math.min(8, balanceOf([...roles, ...villagers]) - 1.5));
  const side = Math.abs(lean) <= 3.5 ? "even" : lean > 0 ? "village" : "wolves";
  return (
    <div className="mt-3 text-sm">
      <div className="relative h-2 rounded-full bg-linear-to-r from-[#b32638] via-[#d9b44a] to-[#3f8f4f]">
        <span
          className="absolute top-1/2 size-4 -translate-1/2 rounded-full border-3 border-surface bg-content transition-[left]"
          style={{ left: `${50 + lean * 6}%` }}
        />
      </div>
      <p className="mt-1.5 text-muted">{t(`balance.${side}`)}</p>
    </div>
  );
}

function RolePicker({ playerCount, value, onChange }: Required<Props>) {
  const t = useTranslations("games.werewolf");
  const roles = rolesOf(value, playerCount) ?? rolesOf("balanced", playerCount)!;
  const [focus, setFocus] = useState<Role>("wolf");
  const wolfCount = roles.filter((role) => role === "wolf").length;
  const villagers = playerCount - roles.length;

  const change = (next: Role[]) => {
    // Chuỗi rỗng không phải một bộ vai: giữ lại ít nhất một vai.
    if (next.length > 0) onChange(formatDeck(next));
  };
  const toggle = (role: Role) => {
    setFocus(role);
    change(roles.includes(role) ? roles.filter((other) => other !== role) : [...roles, role]);
  };
  const setWolves = (count: number) => {
    setFocus("wolf");
    change([...roles.filter((role) => role !== "wolf"), ...Array<Role>(count).fill("wolf")]);
  };

  return (
    <>
      <p className="mb-3">{t("setup.about", { chosen: roles.length, count: playerCount })}</p>
      <p
        className="sticky top-0 z-10 mb-4 flex items-center gap-3 rounded-token-md bg-elevated p-2.5 text-sm"
        aria-live="polite"
      >
        <RoleArt role={focus} className="size-12 rounded-token-md" />
        <span>
          <strong className="block text-base">{t(`roles.${focus}.name`)}</strong>
          {t(`roles.${focus}.about`)}
        </span>
      </p>
      {ROLE_GROUPS.map(({ camp, roles: group }) => (
        <section key={camp} className="mb-4">
          <h3 className="mb-2 font-bold">{t(`camps.${camp}`)}</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {group.map((role) => {
              if (role === "wolf" || role === "villager") {
                return (
                  <Counter
                    key={role}
                    role={role}
                    count={role === "wolf" ? wolfCount : Math.max(0, villagers)}
                    onChange={role === "wolf" ? setWolves : undefined}
                  />
                );
              }
              const isOn = roles.includes(role);
              return (
                <button
                  key={role}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() => toggle(role)}
                  className={tile(isOn)}
                >
                  <RoleArt role={role} className="aspect-square h-auto w-full rounded-token-sm" />
                  {isOn && (
                    <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-brand text-on-brand">
                      <Check className="size-4" aria-hidden="true" />
                    </span>
                  )}
                  <span className="block pt-1.5 leading-tight">{t(`roles.${role}.name`)}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

const tile = (isOn: boolean) =>
  cn(
    "relative flex cursor-pointer flex-col items-center justify-start rounded-token-md border-2 p-1.5 pb-2 text-center text-sm font-semibold transition-[filter,border-color]",
    isOn ? "border-brand bg-surface" : "border-transparent text-muted grayscale hover:grayscale-50",
  );

/** Sói thường chọn được nhiều con; dân làng tự lấp chỗ trống. */
function Counter({
  role,
  count,
  onChange,
}: {
  role: Role;
  count: number;
  onChange: ((count: number) => void) | undefined;
}) {
  const t = useTranslations("games.werewolf");
  const name = t(`roles.${role}.name`);
  return (
    <div className={cn(tile(count > 0), "cursor-default")}>
      <RoleArt role={role} className="aspect-square h-auto w-full rounded-token-sm" />
      <span className="absolute top-2 right-2 grid h-6 min-w-6 place-items-center rounded-full bg-content px-1.5 text-canvas tabular-nums">
        {count}
      </span>
      {onChange && isWolf(role) ? (
        <span className="flex w-full items-center justify-between pt-1">
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            aria-label={t("setup.fewer", { role: name })}
            disabled={count === 0}
            onClick={() => onChange(count - 1)}
          >
            <Minus className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            aria-label={t("setup.more", { role: name })}
            disabled={count >= 5}
            onClick={() => onChange(count + 1)}
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </span>
      ) : null}
      <span className="block pt-1.5 leading-tight">{name}</span>
    </div>
  );
}
