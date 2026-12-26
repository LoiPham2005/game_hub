"use client";

import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import type { WerewolfView } from "@/games/werewolf/game";
import { DEATH_MS, type Death } from "@/games/werewolf/logic";
import type { Camp, Role } from "@/games/werewolf/roles";
import { Claws, LeapingWolf, RoleArt, WolfHead } from "../../werewolf-art";

export type Spot = { x: number; y: number };
type Props = {
  view: WerewolfView;
  you: number | null;
  spots: Spot[];
  nameOf: (seat: number) => string;
};

/** Mốc bắt đầu diễn cái chết thứ `index` trong bản tin của chặng. */
export const deathDelay = (index: number) => `${index * DEATH_MS}ms`;

const at = ({ x, y }: Spot, delay: string) =>
  ({ "--x": `${x}%`, "--y": `${y}%`, "--at": delay }) as CSSProperties;

/** Hiệu ứng chạy một lần khi vào chặng. Cha đặt `key` theo `phaseId` để diễn lại từ đầu. */
export function StageEffects(props: Props) {
  const { view, you, spots } = props;
  const t = useTranslations("games.werewolf");
  const { phase, news, day } = view;
  const mine = news.findIndex(({ seat }) => seat === you);

  return (
    <>
      {phase === "night" && (
        <div className="ww-title">
          <strong>{t("titles.night", { day })}</strong>
          <span>{t(view.isRaging ? "titles.rage" : "titles.sleep")}</span>
        </div>
      )}
      {phase === "discuss" && (
        <div className="ww-title">
          <strong>{t("titles.day", { day })}</strong>
          <span>{t("titles.discuss")}</span>
        </div>
      )}
      {news.map((death, index) => (
        <DeathScene
          key={death.seat}
          death={death}
          spot={spots[death.seat]!}
          shooter={phase === "shot" ? spots[shooterOf(view)] : undefined}
          delay={deathDelay(index)}
        />
      ))}
      {(phase === "dawn" || phase === "verdict" || phase === "shot") && <News {...props} />}
      {phase === "over" && <Ending {...props} />}
      {mine >= 0 &&
        createPortal(<OwnDeath death={news[mine]!} delay={deathDelay(mine)} />, document.body)}
      <Moment {...props} />
    </>
  );
}

/** Thợ săn vừa bắn: người chết gần nhất mang vai thợ săn. */
const shooterOf = ({ players }: WerewolfView) =>
  players.findIndex(({ role, alive }) => role === "hunter" && !alive);

function DeathScene({
  death: { cause },
  spot,
  shooter,
  delay,
}: {
  death: Death;
  spot: Spot;
  shooter: Spot | undefined;
  delay: string;
}) {
  const style = at(spot, delay);
  if (cause === "bite") {
    return (
      <div className="ww-bite" style={style} data-from={spot.x > 50 ? "left" : "right"}>
        <LeapingWolf className="wolf" />
        <svg viewBox="0 0 200 215" className="head" aria-hidden="true">
          <WolfHead />
        </svg>
        <Claws className="marks" />
        <Burst count={9} />
      </div>
    );
  }
  if (cause === "poison") {
    return (
      <div className="ww-poison" style={style} aria-hidden="true">
        <span className="skull">☠️</span>
        <Burst count={8} />
      </div>
    );
  }
  if (cause === "stab") {
    return (
      <div className="ww-stab" style={style} aria-hidden="true">
        <svg viewBox="0 0 100 100" className="blade">
          <path d="M8 92 78 14C92 6 96 10 90 24L20 96Z" fill="#eef3f8" />
          <path d="M8 92 78 14 84 20 20 96Z" fill="#a9b6c6" />
        </svg>
        <span className="slit" />
        <Burst count={8} />
      </div>
    );
  }
  if (cause === "holy" || cause === "backfire") {
    return (
      <div className="ww-holy" style={style} data-cause={cause} aria-hidden="true">
        <span className="beam" />
        <Burst count={12} />
      </div>
    );
  }
  if (cause === "heartbreak") {
    return (
      <div className="ww-heartbreak" style={style} aria-hidden="true">
        <span className="skull">💔</span>
        <Burst count={8} />
      </div>
    );
  }
  if (cause === "shot") {
    return (
      <>
        {shooter && (
          <span
            className="ww-bullet"
            style={
              {
                ...style,
                "--from-x": `${shooter.x}%`,
                "--from-y": `${shooter.y}%`,
              } as CSSProperties
            }
          />
        )}
        <div className="ww-shot" style={style} aria-hidden="true">
          <span className="skull">💥</span>
        </div>
      </>
    );
  }
  return null;
}

/** Các hạt văng ra xung quanh. */
function Burst({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + 0.4;
    const reach = 2.2 + (index % 3) * 0.9;
    return (
      <i
        key={index}
        className="drop"
        style={
          {
            "--dx": `${(Math.cos(angle) * reach).toFixed(2)}rem`,
            "--dy": `${(Math.sin(angle) * reach).toFixed(2)}rem`,
          } as CSSProperties
        }
      />
    );
  });
}

function News({ view, nameOf }: Props) {
  const t = useTranslations("games.werewolf");
  const { phase, news, players } = view;
  if (view.isPardon) {
    return (
      <Banner delay="1200ms" last>
        <RoleArt role="prince" className="size-16 rounded-token-md" />
        <strong className="text-left">{t("news.pardon", { name: nameOf(view.pardoned!) })}</strong>
      </Banner>
    );
  }
  if (news.length === 0) {
    return (
      <Banner delay="600ms" last>
        <strong>{t(phase === "dawn" ? "news.peace" : "news.nobody")}</strong>
      </Banner>
    );
  }
  return news.map(({ seat, cause }, index) => {
    const role = players[seat]!.role!;
    return (
      <Banner key={seat} delay={`${index * DEATH_MS + 2_400}ms`} last={index === news.length - 1}>
        <RoleArt role={role} className="size-16 rounded-token-md" />
        <span className="text-left">
          <strong>{t(`news.${cause}`, { name: nameOf(seat) })}</strong>
          <span className="block">{t("news.role", { role: t(`roles.${role}.name`) })}</span>
        </span>
      </Banner>
    );
  });
}

function Banner({ delay, last, children }: { delay: string; last: boolean; children: ReactNode }) {
  return (
    <div className="ww-banner" data-last={last} style={{ "--at": delay } as CSSProperties}>
      {children}
    </div>
  );
}

const WINNER_ART: Record<Camp, Role> = {
  wolves: "wolf",
  village: "villager",
  jester: "jester",
  killer: "killer",
  piper: "piper",
  lovers: "cupid",
};

function Ending({ view, nameOf }: Props) {
  const t = useTranslations("games.werewolf");
  const winner = view.winner!;
  return (
    <>
      <div className="ww-party" data-winner={winner} aria-hidden="true">
        {winner !== "wolves" &&
          [
            [22, 24],
            [74, 18],
            [50, 34],
            [32, 48],
            [80, 44],
          ].map(([x, y], index) => (
            <span
              key={index}
              className="firework"
              style={at({ x: x!, y: y! }, `${index * 450}ms`)}
              data-tone={index % 3}
            >
              <Burst count={14} />
            </span>
          ))}
      </div>
      <Banner delay="300ms" last>
        <RoleArt role={WINNER_ART[winner]} className="size-20 rounded-token-md" />
        <span className="min-w-0 text-left">
          <strong className="!text-xl">{t(`winners.${winner}`)}</strong>
          <span className="block text-sm">{view.winners.map(nameOf).join(", ")}</span>
        </span>
      </Banner>
    </>
  );
}

const MOMENT_ICONS = { lover: "💘", charmed: "🎶", turned: null, survived: "🩹" } as const;

/** Chuyện vừa xảy ra với riêng mình: phải lòng ai đó, bị mê hoặc, hoá sói, thoát chết. */
function Moment({ view, nameOf }: Props) {
  const t = useTranslations("games.werewolf.moments");
  const { phase, notes, day, news } = view;
  const note = notes.findLast(
    ({ type, day: when }) =>
      when === day &&
      (type === "lover" ? phase === "night" : phase === "dawn" && type in MOMENT_ICONS),
  );
  if (!note || !(note.type in MOMENT_ICONS)) return null;
  const type = note.type as keyof typeof MOMENT_ICONS;
  const icon = MOMENT_ICONS[type];
  // Tin chung của cả làng diễn xong mới tới chuyện riêng.
  const delay = phase === "dawn" ? `${news.length * DEATH_MS + 500}ms` : "200ms";
  return createPortal(
    <div className="ww-moment" data-type={type} style={{ "--at": delay } as CSSProperties}>
      {icon ? (
        <span className="icon" aria-hidden="true">
          {icon}
        </span>
      ) : (
        <svg viewBox="0 0 200 215" className="icon" aria-hidden="true">
          <WolfHead />
        </svg>
      )}
      <p>{t(type, { name: note.type === "lover" ? nameOf(note.target) : "" })}</p>
    </div>,
    document.body,
  );
}

const TEETH = Array.from({ length: 9 }, (_, i) => i);

/** Chính mình chết thì cả màn hình diễn, không chỉ ô nhỏ trên bàn. */
function OwnDeath({ death: { cause }, delay }: { death: Death; delay: string }) {
  const t = useTranslations("games.werewolf");
  return (
    <div className="ww-scare" data-cause={cause} style={{ "--at": delay } as CSSProperties}>
      {cause === "bite" && (
        <>
          <svg viewBox="0 0 200 215" className="beast" aria-hidden="true">
            <WolfHead />
          </svg>
          {(["upper", "lower"] as const).map((side) => (
            <svg
              key={side}
              viewBox="0 0 900 300"
              preserveAspectRatio="none"
              className={`fangs ${side}`}
              aria-hidden="true"
            >
              <path d="M0 0H900V150H0Z" fill="#6d0d1a" />
              {TEETH.map((i) => (
                <path
                  key={i}
                  d={`M${i * 100 + 6} 138Q${i * 100 + 50} 170 ${i * 100 + 94} 138L${i * 100 + 50} ${i % 3 === 1 ? 300 : 240}Z`}
                  fill="#fffbea"
                  stroke="#d9cfae"
                  strokeWidth="3"
                />
              ))}
            </svg>
          ))}
          <Claws className="slash" />
        </>
      )}
      <p>{t(`ownDeath.${cause}`)}</p>
    </div>
  );
}
