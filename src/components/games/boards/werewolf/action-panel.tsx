"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { WerewolfMove, WerewolfView } from "@/games/werewolf/game";
import { MAX_STATEMENTS, type Claim } from "@/games/werewolf/logic";
import { RoleArt } from "../../werewolf-art";

type Props = {
  view: WerewolfView;
  you: number | null;
  /** Người đang được chọn trên bàn. */
  target: number | null;
  nameOf: (seat: number) => string;
  onMove: (move: WerewolfMove) => void;
};

/** Dưới sân làng: mình là ai, lúc này làm gì, và các nút để làm. */
export function ActionPanel(props: Props) {
  const { view } = props;
  const t = useTranslations("games.werewolf");
  return (
    <section className="panel grid gap-3 !p-3 sm:!p-4">
      <div className="flex items-start gap-3">
        {view.role && <RoleArt role={view.role} className="size-14 rounded-token-md" />}
        <div className="min-w-0 flex-1">
          {view.role && (
            <h2 className="font-extrabold">
              {t("youAre", { role: t(`roles.${view.role}.name`) })}
            </h2>
          )}
          {view.role && <p className="text-sm text-muted">{t(`roles.${view.role}.about`)}</p>}
          <p className="mt-1 font-medium" aria-live="polite">
            <Hint {...props} />
          </p>
        </div>
      </div>
      <Actions {...props} />
    </section>
  );
}

function Hint({ view, you, target, nameOf }: Props) {
  const t = useTranslations("games.werewolf.hints");
  const { phase, role, hasActed, canAct } = view;
  if (phase === "over") return t("over");
  if (you === null) return t("watching");
  if (phase === "hunter") {
    return canAct ? t("hunter") : t("hunterWait", { name: nameOf(view.hunter!) });
  }
  if (phase === "dawn" || phase === "verdict" || phase === "shot") return t(phase);
  if (!view.players[you]!.alive) return t("dead");
  if (phase === "roles") return t("roles");
  if (phase === "witch") {
    if (!canAct) return t("asleep");
    if (hasActed) return t("done");
    const { victim, heal } = view.witch!;
    if (victim !== null) return t("witchVictim", { name: nameOf(victim) });
    return t(heal ? "witchCalm" : "witchNoHeal");
  }
  if (phase === "night") {
    if (!canAct) return t("asleep");
    const seen = view.sightings.at(-1);
    if (role === "seer" && hasActed && seen) {
      return (
        <strong className={seen.wolf ? "text-danger" : "text-success"}>
          {t(seen.wolf ? "seenWolf" : "seenGood", { name: nameOf(seen.target) })}
        </strong>
      );
    }
    if (role === "wolf") return t(hasActed ? "wolfDone" : "wolf");
    if (role === "seer") return t("seer");
    return t(hasActed ? "done" : "guard");
  }
  if (phase === "vote") return t(hasActed ? "voted" : "vote");
  if (hasActed) return t("readyWait");
  return target === null ? t("discuss") : t("discussTarget", { name: nameOf(target) });
}

function Actions(props: Props) {
  const { view, target, nameOf, onMove } = props;
  const t = useTranslations("games.werewolf.actions");
  const { phase, role, canAct, hasActed } = view;
  if (!canAct) return null;
  const name = target === null ? "" : nameOf(target);

  /** Nút chính cần chọn người trước; chưa chọn thì nút nói rõ phải làm gì. */
  const aim = (label: string, move: WerewolfMove) => (
    <Button size="lg" className="flex-1" disabled={target === null} onClick={() => onMove(move)}>
      {target === null ? t("chooseFirst") : label}
    </Button>
  );
  const skip = (label: string, move: WerewolfMove) => (
    <Button size="lg" variant="outline" onClick={() => onMove(move)}>
      {label}
    </Button>
  );

  if (phase === "roles") {
    return (
      <Button size="lg" disabled={hasActed} onClick={() => onMove({ type: "ready" })}>
        {t(hasActed ? "waiting" : "understood")}
      </Button>
    );
  }
  if (phase === "night") {
    if (role === "seer") {
      return hasActed ? null : <Row>{aim(t("see", { name }), { type: "pick", target })}</Row>;
    }
    const isWolf = role === "wolf";
    return (
      <Row>
        {aim(t(isWolf ? "bite" : "protect", { name }), { type: "pick", target })}
        {!hasActed && skip(t(isWolf ? "noBite" : "noProtect"), { type: "pick", target: null })}
      </Row>
    );
  }
  if (phase === "witch") return hasActed ? null : <Potions key={view.phaseId} {...props} />;
  if (phase === "hunter") {
    return (
      <Row>
        {aim(t("shoot", { name }), { type: "pick", target })}
        {skip(t("noShoot"), { type: "pick", target: null })}
      </Row>
    );
  }
  if (phase === "vote") {
    return (
      <Row>
        {aim(t("vote", { name }), { type: "vote", target })}
        {skip(t("abstain"), { type: "vote", target: null })}
      </Row>
    );
  }
  return <Discussion {...props} />;
}

const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap gap-2">{children}</div>
);

function Potions({ view, target, nameOf, onMove }: Props) {
  const t = useTranslations("games.werewolf.actions");
  const [heal, setHeal] = useState(false);
  const potions = view.witch!;
  const poison = potions.poison ? target : null;
  return (
    <>
      {potions.heal && potions.victim !== null && (
        <Button
          variant={heal ? "default" : "outline"}
          aria-pressed={heal}
          onClick={() => setHeal(!heal)}
        >
          {t(heal ? "healOn" : "heal", { name: nameOf(potions.victim) })}
        </Button>
      )}
      <p className="text-sm text-muted">{t(potions.poison ? "poisonHint" : "poisonUsed")}</p>
      <Button size="lg" onClick={() => onMove({ type: "potion", heal, poison })}>
        {poison !== null
          ? t(heal ? "healAndPoison" : "poison", { name: nameOf(poison) })
          : t(heal ? "healOnly" : "noPotion")}
      </Button>
    </>
  );
}

const CLAIMS_ABOUT: { claim: Claim; icon: string }[] = [
  { claim: "suspect", icon: "🤨" },
  { claim: "trust", icon: "🤝" },
  { claim: "seenWolf", icon: "🐺" },
  { claim: "seenGood", icon: "🔮" },
];

function Discussion({ view, you, target, onMove }: Props) {
  const t = useTranslations("games.werewolf.actions");
  const said = view.statements.filter(({ seat, day }) => seat === you && day === view.day).length;
  const silent = said >= MAX_STATEMENTS;
  const ready = view.ready.filter((ok, seat) => ok && view.players[seat]!.alive).length;
  const living = view.players.filter(({ alive }) => alive).length;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CLAIMS_ABOUT.map(({ claim, icon }) => (
          <Button
            key={claim}
            variant="outline"
            className="h-auto min-h-11 px-2 whitespace-normal"
            disabled={target === null || silent}
            onClick={() => onMove({ type: "say", claim, target })}
          >
            <span aria-hidden="true" className="mr-1.5">
              {icon}
            </span>
            {t(`say.${claim}`)}
          </Button>
        ))}
        <Button
          variant="outline"
          className="h-auto min-h-11 px-2 whitespace-normal"
          disabled={silent}
          onClick={() => onMove({ type: "say", claim: "innocent", target: null })}
        >
          <span aria-hidden="true" className="mr-1.5">
            😇
          </span>
          {t("say.innocent")}
        </Button>
      </div>
      <Button size="lg" disabled={view.hasActed} onClick={() => onMove({ type: "ready" })}>
        {t(view.hasActed ? "readyCount" : "ready", { ready, living })}
      </Button>
    </>
  );
}
