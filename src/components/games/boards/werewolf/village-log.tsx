"use client";

import { useTranslations } from "next-intl";
import type { WerewolfView } from "@/games/werewolf/game";
import type { Statement } from "@/games/werewolf/logic";
import { RulesButton } from "../../game-rules";
import { RoleChip } from "../../role-setup";

type Props = { view: WerewolfView; nameOf: (seat: number) => string };

/** Vai có trong ván và mọi chuyện đã công bố, mới nhất lên đầu. */
export function VillageLog({ view, nameOf }: Props) {
  const t = useTranslations("games.werewolf");
  const days = Array.from({ length: view.day }, (_, index) => view.day - index);
  return (
    <section className="panel !p-3 sm:!p-4">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="flex-1 font-bold">{t("deck")}</h2>
        <RulesButton gameId="werewolf" myRole={view.role} deck={view.deck} size="sm">
          {t("showRoles")}
        </RulesButton>
      </div>
      <ul className="flex flex-wrap gap-2 text-sm">
        {[...new Set(view.deck)].map((role) => (
          <RoleChip
            key={role}
            role={role}
            count={view.deck.filter((other) => other === role).length}
          />
        ))}
      </ul>
      {view.day > 0 && <h2 className="mt-4 mb-1 font-bold">{t("log")}</h2>}
      <ol className="max-h-72 overflow-y-auto text-[0.95rem]">
        {days.map((day) => (
          <DayEntry key={day} day={day} view={view} nameOf={nameOf} />
        ))}
      </ol>
    </section>
  );
}

function DayEntry({ day, view, nameOf }: Props & { day: number }) {
  const t = useTranslations("games.werewolf");
  const deaths = view.players.flatMap(({ death, role }) =>
    death?.day === day && role ? [{ ...death, role }] : [],
  );
  const vote = view.voteHistory.find((record) => record.day === day);
  const ballots = vote?.votes.flatMap((ballot, seat) =>
    typeof ballot === "number"
      ? [t("logVote", { from: nameOf(seat), to: nameOf(ballot) })]
      : ballot === "skip"
        ? [t("logSkip", { from: nameOf(seat) })]
        : [],
  );
  const said = view.statements.filter((statement) => statement.day === day);
  // Đang trong đêm đó thì chưa có gì để kể.
  const isTonight = day === view.day && (view.phase === "night" || view.phase === "witch");
  if (isTonight) return null;
  const nightDeaths = deaths.filter(({ cause }) => !["vote", "shot"].includes(cause));
  return (
    <li className="border-t border-line py-2 first:border-t-0">
      <h3 className="font-semibold">{t("logDay", { day })}</h3>
      {nightDeaths.length === 0 && <p>{t("news.peace")}</p>}
      {deaths.map(({ seat, cause, role }) => (
        <p key={seat}>
          {t(`news.${cause}`, { name: nameOf(seat) })} ({t(`roles.${role}.name`)})
        </p>
      ))}
      {vote && vote.hanged === null && <p>{t("news.nobody")}</p>}
      {said.map((statement) => (
        <p key={statement.id} className="text-muted">
          <span className="font-semibold">{nameOf(statement.seat)}:</span>{" "}
          <Saying statement={statement} nameOf={nameOf} />
        </p>
      ))}
      {ballots && ballots.length > 0 && (
        <p className="text-muted">{t("logVotes", { votes: ballots.join(", ") })}</p>
      )}
    </li>
  );
}

export function Saying({
  statement: { claim, target, role },
  nameOf,
}: {
  statement: Statement;
  nameOf: Props["nameOf"];
}) {
  const t = useTranslations("games.werewolf.says");
  const tRoles = useTranslations("games.werewolf.roles");
  if (role) return t("role", { role: tRoles(`${role}.name`) });
  return t(claim as "suspect", { name: target === null ? "" : nameOf(target) });
}
