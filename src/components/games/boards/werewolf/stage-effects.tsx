"use client";

import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import type { WerewolfView } from "@/games/werewolf/game";
import { DEATH_MS, type Death } from "@/games/werewolf/logic";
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
          <span>{t("titles.sleep")}</span>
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

function Ending({ view }: Props) {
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
        <RoleArt
          role={winner === "wolves" ? "wolf" : winner === "jester" ? "jester" : "villager"}
          className="size-20 rounded-token-md"
        />
        <strong className="text-xl">{t(`winners.${winner}`)}</strong>
      </Banner>
    </>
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
