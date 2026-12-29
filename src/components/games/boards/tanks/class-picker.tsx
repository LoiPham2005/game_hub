"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { SPECS, TANK_KINDS, type TankKind } from "@/games/tanks/tank";
import { TankIcon } from "./icons";

const most = (of: (kind: TankKind) => number) => Math.max(...TANK_KINDS.map(of));
const STATS = [
  ["speed", (kind) => SPECS[kind].speed / most((each) => SPECS[each].speed)],
  ["armor", (kind) => SPECS[kind].health / most((each) => SPECS[each].health)],
  ["power", (kind) => SPECS[kind].damage / most((each) => SPECS[each].damage)],
] as const satisfies readonly (readonly [string, (kind: TankKind) => number])[];

/** Chọn xe trước trận: bấm thẻ hoặc phím 1, 2, 3. Chưa hết giờ thì đổi ý được. */
export function ClassPicker({
  picked,
  seconds,
  onPick,
}: {
  picked: TankKind | null;
  seconds: number;
  onPick: (kind: TankKind) => void;
}) {
  const t = useTranslations("games.tanks");
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const kind = TANK_KINDS[Number(event.key) - 1];
      const isTyping = (event.target as HTMLElement).closest?.("input, textarea, dialog");
      if (kind && !isTyping && !event.repeat) onPick(kind);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [onPick]);

  return (
    <div className="tk-pick">
      <h2>{t("pick.title")}</h2>
      <p>
        {t("pick.seconds", { seconds })}
        {picked && ` · ${t("pick.waiting")}`}
      </p>
      <ul>
        {TANK_KINDS.map((kind, index) => (
          <li key={kind}>
            <button
              type="button"
              data-kind={kind}
              aria-pressed={picked === kind}
              onClick={() => onPick(kind)}
            >
              <kbd>{picked === kind ? <Check aria-hidden="true" /> : index + 1}</kbd>
              <TankIcon kind={kind} />
              <strong>{t(`tanks.${kind}.name`)}</strong>
              <small>{t(`tanks.${kind}.about`)}</small>
              <dl>
                {STATS.map(([stat, part]) => (
                  <div key={stat}>
                    <dt>{t(`pick.${stat}`)}</dt>
                    <dd>
                      <meter value={part(kind)} aria-label={t(`pick.${stat}`)} />
                      <i style={{ width: `${Math.round(part(kind) * 100)}%` }} />
                    </dd>
                  </div>
                ))}
              </dl>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
