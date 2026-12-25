"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AVATAR_IDS, type AvatarId } from "@/lib/avatars";
import { PLAYER_NAME_MAX } from "@/lib/player-name";
import { saveProfileAction, type ProfileFormState } from "./actions";

export function ProfileForm({ initial }: { initial: { fullName: string; avatar: AvatarId } }) {
  const t = useTranslations("account.profile");
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(initial);
  const [result, setResult] = useState<ProfileFormState | null>(null);
  const [isPending, startTransition] = useTransition();
  const changed = form.fullName.trim() !== saved.fullName || form.avatar !== saved.avatar;
  const succeeded = result !== null && !result.error && !result.fieldErrors;

  function change(next: Partial<typeof form>) {
    setForm({ ...form, ...next });
    setResult(null);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const next = { ...form, fullName: form.fullName.trim() };
    startTransition(async () => {
      const state = await saveProfileAction(next);
      setResult(state);
      if (!state.error && !state.fieldErrors) {
        setSaved(next);
        setForm(next);
      }
    });
  }

  return (
    <form onSubmit={submit} className="panel">
      <div className="flex items-center gap-4 sm:gap-6">
        <Avatar id={form.avatar} className="size-20 sm:size-28" />
        <div className="min-w-0 flex-1">
          <label htmlFor="full-name" className="mb-1 block text-sm font-semibold">
            {t("name")}
          </label>
          <Input
            id="full-name"
            value={form.fullName}
            minLength={2}
            maxLength={PLAYER_NAME_MAX}
            required
            autoComplete="nickname"
            className="text-base"
            onChange={(event) => change({ fullName: event.target.value })}
            hint={t("nameHint")}
            error={result?.fieldErrors?.fullName?.[0]}
          />
        </div>
      </div>

      <fieldset className="mt-6">
        <legend className="mb-3 text-sm font-semibold">{t("avatar")}</legend>
        <div className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6">
          {AVATAR_IDS.map((id) => (
            <label
              key={id}
              className="group flex cursor-pointer flex-col items-center gap-1.5 text-sm text-muted has-checked:font-semibold has-checked:text-content"
            >
              <input
                type="radio"
                name="avatar"
                value={id}
                checked={form.avatar === id}
                onChange={() => change({ avatar: id })}
                className="peer sr-only"
              />
              <span className="relative rounded-full outline-3 outline-offset-3 outline-transparent transition-[outline-color] group-hover:outline-line peer-checked:outline-brand peer-focus-visible:outline-content">
                <Avatar id={id} className="size-16" />
                {form.avatar === id && (
                  <span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border-2 border-surface bg-brand text-on-brand">
                    <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </span>
              {t(`characters.${id}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-6 flex items-center gap-4">
        <Button type="submit" size="lg" disabled={isPending || !changed}>
          {t(isPending ? "saving" : "save")}
        </Button>
        <p role="status" className={result?.error ? "text-danger" : "text-muted"}>
          {result?.error ?? (succeeded && t("saved"))}
        </p>
      </div>
    </form>
  );
}
