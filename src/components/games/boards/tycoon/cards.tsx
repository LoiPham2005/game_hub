"use client";

import { Building2, House, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { TILES, lotTile } from "@/games/tycoon/board";
import {
  BAIL,
  HOTEL,
  baseRent,
  buildCost,
  isFever,
  lotsOf,
  sellPrice,
  suggestSale,
  takeoverPrice,
  totalDue,
  type Card,
  type TycoonMove,
  type TycoonView,
} from "@/games/tycoon/logic";
import { GROUP_COLORS, STATION_COLOR, Scenery } from "./tile-art";

export type Money = (amount: number) => string;
type Act = (move: TycoonMove) => void;

/** Giấy chủ quyền của một ô: tranh, bảng tiền thuê, rồi tới các nút. */
export function DeedCard({
  view,
  tile,
  money,
  title,
  note,
  onClose,
  children,
}: {
  view: TycoonView;
  tile: number;
  money: Money;
  title?: string;
  note?: ReactNode;
  onClose?: () => void;
  children?: ReactNode;
}) {
  const t = useTranslations("games.tycoon");
  const info = lotTile(tile)!;
  const { owner, level } = view.lots[tile]!;
  const holder = owner ?? view.turn;
  const fever = isFever(view) ? 2 : 1;
  const color = info.kind === "land" ? GROUP_COLORS[info.group] : STATION_COLOR;
  return (
    <section className="tc-card" style={{ "--deed": color } as CSSProperties}>
      <header>
        <svg viewBox="0 0 64 42" aria-hidden="true">
          <Scenery id={info.id} />
        </svg>
        <div>
          <h3>{title ?? t(`tiles.${info.id}`)}</h3>
          <p>{info.kind === "land" ? t(`groups.${info.group}`) : t("station")}</p>
        </div>
        {onClose && (
          <button type="button" aria-label={t("close")} onClick={onClose}>
            <X className="size-5" aria-hidden="true" />
          </button>
        )}
      </header>
      <div className="tc-card-body">
        {info.kind === "land" ? (
          <ol className="tc-rents" aria-label={t("rents")}>
            {[0, 1, 2, 3, HOTEL].map((step) => (
              <li key={step} data-now={owner !== null && step === level}>
                <span aria-label={t(`levels.${step as 0 | 1 | 2 | 3 | 4}`)}>
                  {step === 0 ? (
                    t("landOnly")
                  ) : step === HOTEL ? (
                    <Building2 aria-hidden="true" />
                  ) : (
                    <>
                      {step}
                      <House aria-hidden="true" />
                    </>
                  )}
                </span>
                <b>{money(baseRent(view, tile, holder, step) * fever)}</b>
              </li>
            ))}
          </ol>
        ) : (
          <p className="tc-hint">{t("stationRent")}</p>
        )}
        {note && <p className="tc-hint">{note}</p>}
        {children && <div className="tc-actions">{children}</div>}
      </div>
    </section>
  );
}

export function BuyCard({ view, money, act }: { view: TycoonView; money: Money; act: Act }) {
  const t = useTranslations("games.tycoon");
  const { position, money: cash } = view.players[view.turn]!;
  const { price } = lotTile(position)!;
  return (
    <DeedCard
      view={view}
      tile={position}
      money={money}
      note={t("left", { amount: money(cash - price) })}
    >
      <Button onClick={() => act({ type: "buy" })}>{t("buy", { amount: money(price) })}</Button>
      <Button variant="outline" onClick={() => act({ type: "skip" })}>
        {t("skip")}
      </Button>
    </DeedCard>
  );
}

export function TakeoverCard({
  view,
  money,
  owner,
  act,
}: {
  view: TycoonView;
  money: Money;
  owner: string;
  act: Act;
}) {
  const t = useTranslations("games.tycoon");
  const { position, money: cash } = view.players[view.turn]!;
  const price = takeoverPrice(view, position);
  return (
    <DeedCard
      view={view}
      tile={position}
      money={money}
      note={t("takeoverNote", { name: owner, amount: money(cash - price) })}
    >
      <Button onClick={() => act({ type: "takeover" })}>
        {t("takeover", { amount: money(price) })}
      </Button>
      <Button variant="outline" onClick={() => act({ type: "skip" })}>
        {t("skip")}
      </Button>
    </DeedCard>
  );
}

/** Xem một ô bất kỳ; ô của mình thì xây luôn ở đây. */
export function InfoCard({
  view,
  tile,
  money,
  owner,
  you,
  canBuild,
  yourMove,
  act,
  onClose,
}: {
  view: TycoonView;
  tile: number;
  money: Money;
  owner: string | null;
  you: number | null;
  canBuild: boolean;
  yourMove: boolean;
  act: Act;
  onClose: () => void;
}) {
  const t = useTranslations("games.tycoon");
  const info = lotTile(tile)!;
  const lot = view.lots[tile]!;
  const mine = you !== null && lot.owner === you;
  const cost = info.kind === "land" ? buildCost(tile) : 0;

  let note = owner ? t("ownedBy", { name: owner }) : t("price", { amount: money(info.price) });
  if (mine && info.kind === "land") {
    if (lot.level === HOTEL) note = t("maxed");
    else if (!yourMove) note = t("buildLater", { amount: money(cost) });
    else if (view.built) note = t("alreadyBuilt");
    else if (!canBuild) note = t("tooPoor", { amount: money(cost) });
    else note = t("buildNote");
  }
  return (
    <DeedCard view={view} tile={tile} money={money} note={note} onClose={onClose}>
      {canBuild && (
        <Button
          onClick={() => {
            act({ type: "build", tile });
            onClose();
          }}
        >
          {t(lot.level === HOTEL - 1 ? "buildHotel" : "build", { amount: money(cost) })}
        </Button>
      )}
    </DeedCard>
  );
}

export function JailCard({ view, money, act }: { view: TycoonView; money: Money; act: Act }) {
  const t = useTranslations("games.tycoon");
  const player = view.players[view.turn]!;
  return (
    <section className="tc-card" style={{ "--deed": "#26323f" } as CSSProperties}>
      <div className="tc-card-body">
        <h3>{t("inJail")}</h3>
        <p className="tc-hint">{t("jailNote")}</p>
        <div className="tc-actions">
          <Button onClick={() => act({ type: "roll" })}>{t("rollDouble")}</Button>
          {player.passes > 0 ? (
            <Button variant="outline" onClick={() => act({ type: "pass" })}>
              {t("usePass")}
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={player.money < BAIL}
              onClick={() => act({ type: "bail" })}
            >
              {t("bail", { amount: money(BAIL) })}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

/** Thiếu tiền trả: chọn đất để bán. Chọn sẵn cách đỡ thiệt nhất nên bấm một nút là xong. */
export function DebtCard({ view, money, act }: { view: TycoonView; money: Money; act: Act }) {
  const t = useTranslations("games.tycoon");
  const seat = view.turn;
  const [chosen, setChosen] = useState(() => suggestSale(view, seat));
  const cash = view.players[seat]!.money;
  const need = totalDue(view) - cash;
  const raised = chosen.reduce((sum, tile) => sum + sellPrice(view, tile), 0);
  return (
    <section className="tc-card" style={{ "--deed": "#b3261e" } as CSSProperties}>
      <div className="tc-card-body">
        <h3>{t("debtTitle", { amount: money(need) })}</h3>
        <p className="tc-hint">{t("debtNote")}</p>
        <ul className="tc-sale">
          {lotsOf(view, seat).map((tile) => {
            const info = TILES[tile]!;
            if (info.kind !== "land" && info.kind !== "station") return null;
            const color = info.kind === "land" ? GROUP_COLORS[info.group] : STATION_COLOR;
            return (
              <li key={tile}>
                <label>
                  <input
                    type="checkbox"
                    checked={chosen.includes(tile)}
                    onChange={() =>
                      setChosen((list) =>
                        list.includes(tile)
                          ? list.filter((other) => other !== tile)
                          : [...list, tile],
                      )
                    }
                  />
                  <i style={{ background: color }} aria-hidden="true" />
                  <span>{t(`tiles.${info.id}`)}</span>
                  <b>+{money(sellPrice(view, tile))}</b>
                </label>
              </li>
            );
          })}
        </ul>
        <div className="tc-actions">
          <Button disabled={raised < need} onClick={() => act({ type: "sell", tiles: chosen })}>
            {raised < need
              ? t("stillShort", { amount: money(need - raised) })
              : t("sell", { amount: money(raised) })}
          </Button>
        </div>
      </div>
    </section>
  );
}

const CARD_ART: Record<Card, string> = {
  lottery: "🎟️",
  tetBonus: "🧧",
  scrap: "♻️",
  redLight: "🚦",
  phone: "📱",
  birthday: "🎂",
  treat: "🍜",
  racing: "🚨",
  pass: "🔑",
  homeForTet: "🏡",
  toHaNoi: "🚄",
  toHoChiMinh: "🛵",
  toStation: "🧳",
  storm: "🌪️",
  backThree: "🔙",
  sponsor: "🏗️",
  flood: "🌊",
  toFestival: "🎊",
};

/** Bao lì xì bật mở, lá bên trong trồi lên. */
export function LuckyCard({ card, name }: { card: Card; name: string }) {
  const t = useTranslations("games.tycoon");
  return (
    <div className="tc-lucky" role="status">
      <div className="tc-lucky-paper">
        <span aria-hidden="true">{CARD_ART[card]}</span>
        <h3>{t(`cards.${card}.title`)}</h3>
        <p>{t(`cards.${card}.text`)}</p>
      </div>
      <div className="tc-envelope">
        <span>{name}</span>
      </div>
    </div>
  );
}
