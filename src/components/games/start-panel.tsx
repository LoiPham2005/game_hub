"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GAME_CATALOG, type GameId } from "@/games/catalog";
import type { RoomMode, RoomVisibility } from "@/games/protocol";
import { BOT_LEVELS, type BotLevel } from "@/games/types";
import { requestApi } from "./request-api";
import { RoleSetup } from "./role-setup";

export function StartPanel({ gameId }: { gameId: GameId }) {
  const t = useTranslations("games");
  const router = useRouter();
  const game = GAME_CATALOG[gameId];

  const [level, setLevel] = useState<BotLevel>("medium");
  const [capacity, setCapacity] = useState(game.defaultPlayers ?? game.maxPlayers);
  const [visibility, setVisibility] = useState<RoomVisibility>("public");
  const [options, setOptions] = useState<Record<string, string | number>>(() =>
    Object.fromEntries(game.options.map((option) => [option.key, option.defaultValue])),
  );
  const [pending, setPending] = useState<RoomMode | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open(mode: RoomMode) {
    setPending(mode);
    setError(null);
    try {
      // Ghép nhanh dùng chung một kiểu bàn cho dễ gặp nhau, nên bỏ qua số người và tuỳ chọn.
      const body =
        mode === "quick"
          ? {
              gameId,
              mode,
              options: Object.fromEntries(game.options.map((o) => [o.key, o.defaultValue])),
            }
          : { gameId, mode, capacity, visibility, botLevel: level, options };
      const { roomId } = await requestApi<{ roomId: string }>("/games/rooms", body);
      router.push(`/rooms/${roomId}`);
    } catch (cause) {
      setError((cause as Error).message || t("lobby.failed"));
      setPending(null);
    }
  }

  const capacities = Array.from(
    { length: game.maxPlayers - game.minPlayers + 1 },
    (_, i) => game.minPlayers + i,
  );
  // Nhãn nằm ở `options.<key>` trong games.json, nên game mới chỉ cần thêm bản dịch.
  const optionLabel = (key: string, value: string | number) =>
    t(`options.${key}.${value}` as "options.rule.label");

  return (
    <div className="panel grid gap-5">
      {capacities.length > 1 && (
        <Choice
          name="capacity"
          label={t("lobby.capacity")}
          value={capacity}
          onChange={setCapacity}
          items={capacities.map((value) => ({ value, label: String(value) }))}
        />
      )}
      {game.options.map((option) =>
        option.key === "roles" ? (
          <RoleSetup
            key={option.key}
            playerCount={capacity}
            value={String(options.roles)}
            onChange={(roles) => setOptions({ ...options, roles })}
          />
        ) : (
          <Choice
            key={option.key}
            name={option.key}
            label={optionLabel(option.key, "label")}
            value={options[option.key]!}
            onChange={(value) => setOptions({ ...options, [option.key]: value })}
            items={option.values.map((value) => ({ value, label: optionLabel(option.key, value) }))}
          />
        ),
      )}
      <Choice
        name="level"
        label={t("lobby.level")}
        value={level}
        onChange={setLevel}
        items={BOT_LEVELS.map((value) => ({ value, label: t(`levels.${value}`) }))}
      />
      <Choice
        name="visibility"
        label={t("lobby.visibility")}
        value={visibility}
        onChange={setVisibility}
        items={(["public", "private"] as const).map((value) => ({
          value,
          label: t(`lobby.${value}`),
        }))}
      />

      <div className="grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
        {(["solo", "quick", "custom"] as const).map((mode) => {
          const key = mode === "custom" ? "create" : mode;
          return (
            <div key={mode}>
              <Button
                size="lg"
                className="w-full px-3"
                variant={mode === "solo" ? "default" : "outline"}
                disabled={pending !== null}
                onClick={() => void open(mode)}
              >
                {t(`lobby.${key}`)}
              </Button>
              <p className="mt-1.5 text-sm text-muted">{t(`lobby.${key}Hint`)}</p>
            </div>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="alert alert-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Choice<T extends string | number>({
  name,
  label,
  value,
  onChange,
  items,
}: {
  name: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  items: { value: T; label: string }[];
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-token-md bg-elevated p-1">
        {items.map((item) => (
          <label
            key={item.value}
            className="flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-token-sm px-3 text-center leading-tight font-semibold text-muted transition-colors hover:text-content has-checked:bg-surface has-checked:text-brand has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={item.value === value}
              onChange={() => onChange(item.value)}
            />
            {item.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
