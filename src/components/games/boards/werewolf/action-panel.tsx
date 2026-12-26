"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { WerewolfMove, WerewolfView } from "@/games/werewolf/game";
import { MAX_STATEMENTS, type Claim, type Note } from "@/games/werewolf/logic";
import { isWolf, type Role } from "@/games/werewolf/roles";
import { cn } from "@/lib/cn";
import { RoleArt } from "../../werewolf-art";

type Props = {
  view: WerewolfView;
  you: number | null;
  /** Những người đang được chọn trên sân, theo thứ tự bấm. */
  targets: number[];
  nameOf: (seat: number) => string;
  onMove: (move: WerewolfMove) => void;
};

/** Dưới sân làng: mình là ai, lúc này làm gì, và các nút để làm. */
export function ActionPanel(props: Props) {
  const { view } = props;
  const t = useTranslations("games.werewolf");
  return (
    <section className="panel ww-panel grid gap-3 !p-3 sm:!p-4">
      <div className="flex items-start gap-3">
        {view.role && <RoleArt role={view.role} className="size-14 rounded-token-md" />}
        <div className="min-w-0 flex-1">
          {view.role && (
            <h2 className="font-extrabold">
              {t("youAre", { role: t(`roles.${view.role}.name`) })}
            </h2>
          )}
          {/* Điện thoại chật: vào việc rồi thì nhường chỗ cho nút bấm. */}
          {view.role && (
            <p className={cn("text-sm text-muted", view.phase !== "roles" && "max-sm:hidden")}>
              {t(`roles.${view.role}.about`)}
            </p>
          )}
          <p className="mt-1 font-medium" aria-live="polite">
            <Hint {...props} />
          </p>
        </div>
      </div>
      <Actions {...props} />
      <Notebook {...props} />
    </section>
  );
}

function Hint({ view, you, targets, nameOf }: Props) {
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
    const { victim, heal, doomed } = view.witch!;
    if (victim !== null) {
      return t(doomed ? "witchDoomed" : "witchVictim", { name: nameOf(victim) });
    }
    return t(heal ? "witchCalm" : "witchNoHeal");
  }
  if (phase === "night") {
    if (!canAct || !role) return t("asleep");
    if (isWolf(role)) {
      const hint = t(hasActed ? "wolfDone" : view.canInfect ? "alpha" : "wolf");
      return view.isRaging ? `${t("rage")} ${hint}` : hint;
    }
    const seen = view.notes.findLast((note) => note.day === view.day);
    if (hasActed && seen?.type === "seen") {
      return (
        <strong className={seen.wolf ? "text-danger" : "text-success"}>
          {t(seen.wolf ? "seenWolf" : "seenGood", { name: nameOf(seen.target) })}
        </strong>
      );
    }
    if (hasActed) return t(["detective", "girl"].includes(role) && seen ? "noted" : "done");
    return t(role as "seer");
  }
  if (phase === "vote") return t(hasActed ? "voted" : "vote");
  if (hasActed) return t("readyWait");
  if (view.muted === you) return t("muted");
  const [target] = targets;
  return target === undefined ? t("discuss") : t("discussTarget", { name: nameOf(target) });
}

function Actions(props: Props) {
  const { view, targets, nameOf, onMove } = props;
  const t = useTranslations("games.werewolf.actions");
  const { phase, role, canAct, hasActed } = view;
  if (!canAct) return null;
  const target = targets[0] ?? null;
  const name = target === null ? "" : nameOf(target);

  /** Nút chính cần chọn người trước; chưa chọn thì nút nói rõ phải làm gì. */
  const aim = (label: string, move: WerewolfMove) => (
    <Button size="lg" className="flex-1" disabled={target === null} onClick={() => onMove(move)}>
      {target === null ? t("chooseFirst") : label}
    </Button>
  );
  const skip = (label: string, move: WerewolfMove = { type: "pick", target: null }) => (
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
    if (isWolf(role)) return <Hunt key={view.phaseId} {...props} />;
    const pick: WerewolfMove = { type: "pick", target };
    switch (role) {
      case "seer":
        return hasActed ? null : <Row>{aim(t("see", { name }), pick)}</Row>;
      case "detective":
      case "cupid":
      case "piper":
        return hasActed ? null : <Pairing {...props} />;
      case "girl":
        return hasActed ? null : (
          <Row>
            <Button size="lg" className="flex-1" onClick={() => onMove({ type: "peek" })}>
              {t("peek")}
            </Button>
            {skip(t("skip"))}
          </Row>
        );
      case "priest":
        return (
          <Row>
            {aim(t("splash", { name }), pick)}
            {!hasActed && skip(t("save"))}
          </Row>
        );
      case "killer":
      case "silencer":
        return (
          <Row>
            {aim(t(role === "killer" ? "stab" : "silence", { name }), pick)}
            {!hasActed && skip(t("skip"))}
          </Row>
        );
      default:
        return (
          <Row>
            {aim(t("protect", { name }), pick)}
            {!hasActed && skip(t("noProtect"))}
          </Row>
        );
    }
  }
  if (phase === "witch") return hasActed ? null : <Potions key={view.phaseId} {...props} />;
  if (phase === "hunter") {
    return (
      <Row>
        {aim(t("shoot", { name }), { type: "pick", target })}
        {skip(t("noShoot"))}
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

/** Sói chọn con mồi; đầu đàn có thêm nút biến người thành sói. */
function Hunt({ view, targets, nameOf, onMove }: Props) {
  const t = useTranslations("games.werewolf.actions");
  const [infect, setInfect] = useState(false);
  const target = targets[0] ?? null;
  const isTurning = infect && view.canInfect;
  return (
    <>
      {view.canInfect && (
        <Button
          variant={infect ? "destructive" : "outline"}
          aria-pressed={infect}
          onClick={() => setInfect(!infect)}
        >
          <span aria-hidden="true" className="mr-2">
            🩸
          </span>
          {t(infect ? "infectOn" : "infect")}
        </Button>
      )}
      <Row>
        <Button
          size="lg"
          className="flex-1"
          disabled={target === null}
          onClick={() => onMove({ type: "pick", target, infect: isTurning })}
        >
          {target === null
            ? t("chooseFirst")
            : t(isTurning ? "turn" : "bite", { name: nameOf(target) })}
        </Button>
        {!view.hasActed && (
          <Button
            size="lg"
            variant="outline"
            onClick={() => onMove({ type: "pick", target: null })}
          >
            {t("noBite")}
          </Button>
        )}
      </Row>
    </>
  );
}

/** Những vai chọn hai người: so phe, ghép đôi, thổi sáo. */
function Pairing({ view, targets, nameOf, onMove }: Props) {
  const t = useTranslations("games.werewolf.actions");
  const [first, second] = targets;
  const isEnough = view.role === "piper" ? first !== undefined : second !== undefined;
  const names = {
    first: first === undefined ? "" : nameOf(first),
    second: second === undefined ? "" : nameOf(second),
  };
  const label =
    view.role === "detective"
      ? t("compare", names)
      : view.role === "cupid"
        ? t("match", names)
        : t(second === undefined ? "charm" : "charmTwo", names);
  return (
    <Row>
      <Button
        size="lg"
        className="h-auto min-h-12 flex-1 whitespace-normal"
        disabled={!isEnough}
        onClick={() => onMove({ type: "pair", targets })}
      >
        {isEnough ? label : t("chooseTwo")}
      </Button>
      <Button size="lg" variant="outline" onClick={() => onMove({ type: "pick", target: null })}>
        {t("skip")}
      </Button>
    </Row>
  );
}

/** Mọi điều riêng mình biết, mới nhất lên đầu, để khỏi phải nhớ. */
function Notebook({ view, nameOf }: Props) {
  const t = useTranslations("games.werewolf.notes");
  const tWerewolf = useTranslations("games.werewolf");
  if (view.notes.length === 0) return null;
  const textOf = (note: Note) => {
    switch (note.type) {
      case "seen":
        return t(note.wolf ? "seenWolf" : "seenGood", { name: nameOf(note.target) });
      case "lover":
        return t("lover", { name: nameOf(note.target) });
      case "compared":
      case "glimpsed": {
        const [first, second] = note.targets.map(nameOf) as [string, string];
        const key = note.type === "glimpsed" ? "glimpsed" : note.same ? "same" : "different";
        return t(key, { first, second });
      }
      default:
        return t(note.type);
    }
  };
  return (
    <div className="rounded-token-md bg-elevated px-3 py-2 text-sm">
      <h3 className="font-bold">{tWerewolf("notebook")}</h3>
      <ul>
        {view.notes.toReversed().map((note, index) => (
          <li key={view.notes.length - index}>
            <span className="text-muted">{t("day", { day: note.day })}:</span> {textOf(note)}
          </li>
        ))}
      </ul>
    </div>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap gap-2">{children}</div>
);

function Potions({ view, targets, nameOf, onMove }: Props) {
  const t = useTranslations("games.werewolf.actions");
  const [heal, setHeal] = useState(false);
  const potions = view.witch!;
  const poison = potions.poison ? (targets[0] ?? null) : null;
  return (
    <>
      {potions.heal && potions.victim !== null && !potions.doomed && (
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

const CLAIMS_ABOUT: { claim: Exclude<Claim, "role" | "innocent">; icon: string }[] = [
  { claim: "suspect", icon: "🤨" },
  { claim: "trust", icon: "🤝" },
  { claim: "seenWolf", icon: "🐺" },
  { claim: "seenGood", icon: "🔮" },
];

function Discussion({ view, you, targets, onMove }: Props) {
  const t = useTranslations("games.werewolf.actions");
  const tRoles = useTranslations("games.werewolf.roles");
  const target = targets[0] ?? null;
  const said = view.statements.filter(({ seat, day }) => seat === you && day === view.day).length;
  const silent = said >= MAX_STATEMENTS || view.muted === you;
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
        <select
          aria-label={t("claimRole")}
          className="h-auto min-h-11 cursor-pointer rounded-token-md border border-line bg-surface px-2 text-center text-sm font-semibold disabled:opacity-50"
          disabled={silent}
          value=""
          onChange={({ target: { value } }) =>
            onMove({ type: "say", claim: "role", target: null, role: value as Role })
          }
        >
          <option value="">{`🎭 ${t("claimRole")}`}</option>
          {[...new Set(view.deck)].map((role) => (
            <option key={role} value={role}>
              {tRoles(`${role}.name`)}
            </option>
          ))}
        </select>
      </div>
      <Button size="lg" disabled={view.hasActed} onClick={() => onMove({ type: "ready" })}>
        {t(view.hasActed ? "readyCount" : "ready", { ready, living })}
      </Button>
    </>
  );
}
