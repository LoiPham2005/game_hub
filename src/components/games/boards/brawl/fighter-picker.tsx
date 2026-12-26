"use client";

import { useTranslations } from "next-intl";
import { FIGHTERS, type FighterId } from "@/games/brawl/moves";
import { FighterCanvas } from "./fighter-canvas";

type Props = {
  seconds: number;
  /** Người mình đã chọn; `undefined` là khán giả. */
  mine: FighterId | null | undefined;
  onPick: (fighter: FighterId) => void;
};

export function FighterPicker({ seconds, mine, onPick }: Props) {
  const t = useTranslations("games.brawl");
  const isOpen = mine === null;
  return (
    <div className="bw-picker">
      <p className="bw-pick-title">
        {t(isOpen ? "pickTitle" : "pickWait")} <b role="timer">{seconds}</b>
      </p>
      <div className="bw-cards">
        {FIGHTERS.map((id) => (
          <button
            key={id}
            type="button"
            className="bw-card"
            data-fighter={id}
            data-picked={mine === id}
            disabled={!isOpen}
            onClick={() => onPick(id)}
          >
            <FighterCanvas id={id} part="body" className="bw-figure" />
            <strong>{t(`fighters.${id}.name`)}</strong>
            <span className="bw-trait">{t(`fighters.${id}.trait`)}</span>
            <span className="bw-skill">{t(`fighters.${id}.skill`)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
