"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestApi } from "./request-api";

export function GuestName({ initialName }: { initialName: string }) {
  const t = useTranslations("games.guest");
  const [name, setName] = useState(initialName);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | { error: string }>("idle");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setStatus("saving");
    try {
      const { player } = await requestApi<{ player: { name: string } }>("/games/ticket", {
        guestName: name,
      });
      setName(player.name);
      setStatus("saved");
    } catch (error) {
      setStatus({ error: (error as Error).message });
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="panel">
      <label htmlFor="guest-name" className="mb-1 block text-sm font-semibold">
        {t("label")}
      </label>
      <div className="flex items-start gap-2">
        <Input
          id="guest-name"
          value={name}
          minLength={2}
          maxLength={24}
          required
          autoComplete="nickname"
          className="text-base"
          onChange={(event) => {
            setName(event.target.value);
            setStatus("idle");
          }}
          error={typeof status === "object" ? status.error : undefined}
        />
        <Button type="submit" variant="outline" className="h-11" disabled={status === "saving"}>
          {t(status === "saved" ? "saved" : "save")}
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted">{t("loginHint")}</p>
    </form>
  );
}
