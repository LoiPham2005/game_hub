"use client";

import {
  Eye,
  Grid3x3,
  Maximize2,
  Megaphone,
  MegaphoneOff,
  Minimize2,
  Undo2,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/avatar";
import type { LotoMove, LotoView } from "@/games/loto/game";
import { CALL_TIMING, CHECK_LEAD_MS, CHECK_STEP_MS, canClaim, sheetOf } from "@/games/loto/logic";
import { HIGHEST, distance, rowNumbers, waitingFor } from "@/games/loto/sheet";
import { cn } from "@/lib/cn";
import { playSound } from "../../sound";
import { BoardBanner } from "../board-banner";
import { Branch } from "../branch";
import { seatColor, seatName, type BoardProps } from "../types";
import { useCue } from "../use-cue";
import { useFullStage } from "../use-full-stage";
import { Cage, ballColor } from "./cage";
import { callOf } from "./calls";
import { Festive } from "../festive";
import { Bulbs, Host } from "./scenery";
import { MiniSheet, SheetCard, toneOf } from "./sheet-card";
import { elapsedOf, useReached } from "../use-reached";
import { useVoice } from "../voice";
import "./loto.css";

const NOTHING_WRONG = { number: 0, times: 0 };
export function LotoBoard({ view, snapshot, you, onMove }: BoardProps<LotoView, LotoMove>) {
  const t = useTranslations("games.loto");
  const locale = useLocale();
  const voice = useVoice(locale);
  const game = snapshot.game!;
  const { stage, phaseId, claim, goal } = view;
  const count = view.picks.length;
  const me = you !== null && you < count ? you : null;

  const cageCanvas = useRef<HTMLCanvasElement>(null);
  const festiveCanvas = useRef<HTMLCanvasElement>(null);
  const cage = useRef<Cage | null>(null);
  const festive = useRef<Festive | null>(null);
  /** Hạt vừa đặt, hiện ngay chứ không chờ server; `sheet` để ván sau khỏi lẫn. */
  const [dabbed, setDabbed] = useState<{ sheet: unknown; numbers: number[] }>({
    sheet: null,
    numbers: [],
  });
  const [wrong, setWrong] = useState(NOTHING_WRONG);
  const [peek, setPeek] = useState<{ seat: number; phaseId: number } | null>(null);
  const [isTableOpen, setIsTableOpen] = useState(false);

  const isPlaying = snapshot.status === "playing";
  const [isFull, setIsFull] = useFullStage(isPlaying, me !== null);
  const timing = CALL_TIMING[view.speed];
  const isRevealed = useReached(phaseId, stage === "call" ? timing.revealMs : 0, game);
  const isLate = useReached(phaseId, stage === "call" ? timing.revealMs + 1_800 : 0, game);
  const isHidden = stage === "call" && !isRevealed && !claim;
  /** Số đã lật cho cả bàn thấy. */
  const known = isHidden ? view.called.slice(0, -1) : view.called;
  const current = view.called.at(-1) ?? null;
  const call = current === null ? null : callOf(current, locale);

  const nameOf = (seat: number) => (seat === me ? t("you") : seatName(snapshot, seat));
  const mySheet = me === null ? null : sheetOf(view, me);
  const keyOfSheet = mySheet?.join();
  const mine =
    me === null
      ? []
      : [
          ...view.marks[me]!,
          ...(dabbed.sheet === keyOfSheet && isPlaying ? dabbed.numbers : []).filter(
            (number) => !view.marks[me]!.includes(number),
          ),
        ];
  const marksOf = (seat: number) => (seat === me ? mine : view.marks[seat]!);
  const canShout = me !== null && canClaim({ ...view, marks: view.marks.with(me, mine) }, me);
  const isDealt = stage !== "pick";

  // Đang dò lại hoặc xong ván thì ai cũng nhìn tờ của người kinh; khán giả xem người gần kinh nhất.
  const isChecking = claim !== null && (stage === "check" || stage === "over");
  const leader = view.marks.reduce(
    (best, _, seat) =>
      isDealt &&
      distance(sheetOf(view, seat)!, marksOf(seat), goal) <
        distance(sheetOf(view, best)!, marksOf(best), goal)
        ? seat
        : best,
    0,
  );
  const [watched, setWatched] = useState<number | null>(null);
  const peeked = peek && peek.phaseId >= phaseId - 1 ? peek.seat : null;
  const shown = isChecking ? claim.seat : me === null ? (watched ?? leader) : (peeked ?? me);
  const isMine = shown === me;
  const shownSheet = sheetOf(view, shown);
  const canDab = isMine && isPlaying && !claim && stage === "call";

  useEffect(() => {
    const drum = new Cage(cageCanvas.current!);
    const petals = new Festive(festiveCanvas.current!);
    cage.current = drum;
    festive.current = petals;
    return () => {
      drum.stop();
      petals.stop();
    };
  }, []);

  const calledCount = known.length;
  useEffect(() => {
    cage.current?.fill(known);
    // Chỉ khi có số mới lật (hoặc sang ván mới) mới cần xếp lại bóng.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calledCount]);
  useEffect(() => {
    cage.current?.spin(isPlaying && (stage === "intro" || isHidden));
  }, [isPlaying, stage, isHidden]);

  // --- Tiếng và lời hô -----------------------------------------------------------------

  const rate = view.speed === "fast" ? 1.25 : view.speed === "slow" ? 0.95 : 1.1;
  useCue(`${stage}-${phaseId}`, () => {
    if (stage === "intro") {
      playSound("drum");
      voice.say(t("introVoice"), { rate });
    }
    if (stage === "call" && call) {
      playSound("rattle", 0.8);
      if (view.speed !== "fast") voice.say(call.tease, { rate });
    }
  });
  useCue(isHidden || stage !== "call" ? "" : `${phaseId}`, () => {
    if (stage !== "call" || !call) return;
    playSound("drop");
    voice.say(view.speed === "fast" ? call.words : `${call.lead} ${call.words}`, {
      rate,
      isNext: true,
    });
  });
  useCue(claim ? "claimed" : "", () => {
    if (!claim) return;
    setPeek(null);
    setIsTableOpen(false);
    playSound("gong");
    voice.say(t("bingo"));
  });
  const nearCount = isDealt
    ? view.picks.filter((_, seat) => waitingFor(sheetOf(view, seat)!, marksOf(seat), goal).length)
        .length
    : 0;
  const lastNear = useRef(nearCount);
  useEffect(() => {
    if (nearCount > lastNear.current && isPlaying && !claim) playSound("shout", 0.5);
    lastNear.current = nearCount;
  }, [nearCount, isPlaying, claim]);
  useCue(canShout ? "ready" : "", () => {
    if (canShout) playSound("turn");
  });

  // Dò lại: mỗi số một tiếng gõ, đủ hàng thì đốt pháo.
  const checkRows = claim?.rows.length ?? 0;
  const isCheckStage = stage === "check";
  useEffect(() => {
    if (!isCheckStage) return;
    const start = CHECK_LEAD_MS - elapsedOf(game);
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, run: () => void) => {
      if (ms > -200) timers.push(setTimeout(run, ms));
    };
    const total = checkRows * 5;
    for (let i = 0; i < total; i++) at(start + i * CHECK_STEP_MS, () => playSound("wood"));
    const end = start + total * CHECK_STEP_MS;
    at(end, () => {
      playSound("firecracker");
      festive.current?.confetti();
    });
    for (let i = 0; i < 16; i++) {
      at(end + i * 110, () => festive.current?.crack(i % 2 ? 0.965 : 0.035, 0.72 - (i / 16) * 0.6));
    }
    return () => timers.forEach(clearTimeout);
    // Chỉ dựng một lần khi vào chặng dò lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheckStage, checkRows]);

  // --- Thao tác -------------------------------------------------------------------------

  function dab(number: number) {
    if (!canDab || mine.includes(number)) return;
    if (!known.includes(number)) {
      setWrong(({ times }) => ({ number, times: times + 1 }));
      playSound("rail");
      return;
    }
    setDabbed((before) => ({
      sheet: keyOfSheet,
      numbers: before.sheet === keyOfSheet ? [...before.numbers, number] : [number],
    }));
    playSound("wood");
    onMove({ type: "mark", number });
  }

  function look(seat: number) {
    if (!isDealt || isChecking) return;
    if (me === null) return setWatched(seat);
    setPeek(seat === me || seat === shown ? null : { seat, phaseId });
  }

  const waits = shownSheet ? waitingFor(shownSheet, marksOf(shown), goal) : [];
  const remaining = shownSheet ? distance(shownSheet, marksOf(shown), goal) : 0;
  const unmarked =
    isMine && canDab && view.hint === "on"
      ? known.filter((number) => !mine.includes(number) && (number !== current || isLate))
      : [];
  /** Đủ hàng rồi mà không kịp hô. */
  const missed =
    stage === "over"
      ? view.picks.flatMap((_, seat) =>
          seat !== claim?.seat && distance(sheetOf(view, seat)!, view.called, goal) === 0
            ? [seat]
            : [],
        )
      : [];

  const ballOf = (number: number) => (
    <i key={number} style={{ "--ball": ballColor(number) } as CSSProperties}>
      {number}
    </i>
  );
  const recent = known.slice(-6).toReversed();
  const barMs = game.turnMsTotal;

  return (
    <div className={cn("lt-game", isFull && "lt-full")}>
      <div className="lt-stage" data-stage={stage} data-tense={nearCount > 0 || undefined}>
        <section className="lt-show" aria-label={t("caller")}>
          <div className="lt-curtain" aria-hidden="true" />
          <Branch kind="apricot" className="lt-branch lt-branch-left" />
          <Branch kind="peach" className="lt-branch lt-branch-right" />
          <Bulbs count={18} />
          <p className="lt-sign" aria-hidden="true">
            {[..."LÔ TÔ"].map((letter, index) => (
              <span key={index}>{letter}</span>
            ))}
          </p>

          <div className="lt-scene">
            <canvas ref={cageCanvas} className="lt-cage" aria-hidden="true" />
            <Host
              isTalking={isPlaying && (stage === "intro" || (stage === "call" && !isLate))}
              isHappy={claim !== null}
            />
            {stage === "call" && current !== null && (
              <div
                className="lt-ball"
                key={phaseId}
                data-open={!isHidden || undefined}
                style={{ "--ball": isHidden ? "#b9812c" : ballColor(current) } as CSSProperties}
              >
                <span key={String(isHidden)}>{isHidden ? "?" : current}</span>
              </div>
            )}
          </div>

          <div className="lt-verse" key={`${stage}-${phaseId}`} aria-live="polite">
            {stage === "pick" && <p>{t(me === null ? "pickWatch" : "pickTitle")}</p>}
            {stage === "intro" && <p>{t("intro")}</p>}
            {stage === "call" && call && (
              <>
                <p>{call.tease}</p>
                <p className="lt-verse-answer" data-hidden={isHidden || undefined}>
                  {isHidden ? (
                    "…"
                  ) : (
                    <>
                      {call.lead} <strong>{call.words}</strong>
                    </>
                  )}
                </p>
              </>
            )}
            {isChecking && (
              <>
                <p>{t(isCheckStage ? "checking" : "checked", { name: nameOf(claim.seat) })}</p>
                {missed.length > 0 && (
                  <p className="lt-verse-note">
                    {t("missed", { names: missed.map(nameOf).join(", ") })}
                  </p>
                )}
              </>
            )}
            {stage === "over" && !claim && <p>{t("empty")}</p>}
            {isPlaying && (stage === "pick" || stage === "call") && !claim && (
              <span
                className="lt-timer"
                style={{
                  animationDuration: `${barMs}ms`,
                  animationDelay: `-${barMs - (game.turnMsLeft ?? 0)}ms`,
                }}
              />
            )}
          </div>

          <div className="lt-history">
            {recent.length === 0 && <span className="lt-history-empty">{t("noneYet")}</span>}
            {recent.map((number, index) => (
              <i
                key={number}
                data-latest={index === 0 || undefined}
                style={{ "--ball": ballColor(number) } as CSSProperties}
              >
                {number}
              </i>
            ))}
            <button type="button" onClick={() => setIsTableOpen(true)} disabled={!known.length}>
              <Grid3x3 aria-hidden="true" />
              {t("allCalled", { count: known.length })}
            </button>
          </div>
        </section>

        <ul
          className="lt-players"
          data-many={count > 6 || undefined}
          data-six={count >= 5 || undefined}
        >
          {view.picks.map((pick, seat) => {
            const seatSheet = sheetOf(view, seat);
            const near = seatSheet && isDealt ? distance(seatSheet, marksOf(seat), goal) : null;
            const isNear = near !== null && near <= 1 && !isChecking;
            const total = goal * 5;
            return (
              <li key={seat}>
                <button
                  type="button"
                  className="lt-player"
                  data-seat-anchor={seat}
                  data-near={isNear || undefined}
                  data-winner={claim?.seat === seat || undefined}
                  data-shown={(isDealt && shown === seat) || undefined}
                  data-away={snapshot.seats[seat]?.connected === false || undefined}
                  style={{ "--seat": seatColor(seat) } as CSSProperties}
                  onClick={() => look(seat)}
                  aria-label={
                    near === null
                      ? nameOf(seat)
                      : t("playerLabel", { name: nameOf(seat), count: near })
                  }
                >
                  <Avatar id={snapshot.seats[seat]?.avatar ?? "rat"} />
                  <span className="lt-player-name">{nameOf(seat)}</span>
                  {near === null ? (
                    <span
                      className="lt-player-sheet"
                      style={{ background: pick === null ? "transparent" : toneOf(pick) }}
                    />
                  ) : (
                    <span className="lt-dots">
                      {Array.from({ length: total }, (_, index) => (
                        <i key={index} data-on={index < total - near || undefined} />
                      ))}
                    </span>
                  )}
                  {isNear && <em>{t(near === 0 ? "full" : "near")}</em>}
                </button>
              </li>
            );
          })}
        </ul>

        <section className="lt-mat" aria-label={t("table")}>
          {!isDealt ? (
            <div className="lt-picker" data-count={view.sheets.length}>
              {view.sheets.map((sheet, index) => {
                const owner = view.picks.indexOf(index);
                const isTaken = owner >= 0 && owner !== me;
                return (
                  <button
                    key={index}
                    type="button"
                    className="lt-pick"
                    disabled={me === null || isTaken || !isPlaying}
                    data-owned={owner >= 0 || undefined}
                    data-mine={(owner >= 0 && owner === me) || undefined}
                    style={
                      {
                        "--i": index,
                        "--tilt": `${((index * 37) % 7) - 3}deg`,
                        ...(owner >= 0 && { "--seat": seatColor(owner) }),
                      } as CSSProperties
                    }
                    onClick={() => {
                      playSound("card");
                      onMove({ type: "pick", sheet: index });
                    }}
                    aria-label={t(isTaken ? "sheetTakenLabel" : "pickLabel", {
                      sheet: index + 1,
                      name: owner >= 0 ? nameOf(owner) : "",
                    })}
                  >
                    <MiniSheet sheet={sheet} tone={toneOf(index)} />
                    {owner >= 0 && <Avatar id={snapshot.seats[owner]?.avatar ?? "rat"} />}
                  </button>
                );
              })}
            </div>
          ) : (
            shownSheet && (
              <>
                <SheetCard
                  key={shown}
                  sheet={shownSheet}
                  title={t(isMine ? "mySheet" : "sheetOf", {
                    name: nameOf(shown),
                    sheet: view.picks[shown]! + 1,
                  })}
                  tone={toneOf(view.picks[shown]!)}
                  seat={shown}
                  marked={marksOf(shown)}
                  glowing={unmarked}
                  waiting={isPlaying && !claim ? waits : []}
                  checking={
                    isChecking
                      ? {
                          rows: claim.rows,
                          leadMs: isCheckStage ? CHECK_LEAD_MS - 300 : -10_000,
                          stepMs: CHECK_STEP_MS,
                        }
                      : null
                  }
                  wrong={isMine ? wrong : NOTHING_WRONG}
                  onTap={isMine && isPlaying && !isChecking ? dab : undefined}
                  labelOf={(number, isMarked) => t(isMarked ? "cellMarked" : "cell", { number })}
                />
                <div className="lt-bar">
                  {me !== null && !isMine && !isChecking ? (
                    <button type="button" className="lt-return" onClick={() => setPeek(null)}>
                      <Undo2 aria-hidden="true" />
                      {t("backToMine")}
                    </button>
                  ) : (
                    <>
                      <p className="lt-status" data-near={waits.length > 0 || undefined}>
                        {isChecking ? (
                          <>
                            {t("winningNumbers")}
                            {claim.rows.flatMap((row) => rowNumbers(shownSheet, row)).map(ballOf)}
                          </>
                        ) : !isPlaying ? (
                          t("rowsOf", { name: nameOf(shown) })
                        ) : !isMine ? (
                          <>
                            <Eye aria-hidden="true" /> {t("watching", { name: nameOf(shown) })}
                          </>
                        ) : remaining === 0 ? (
                          t("shoutNow")
                        ) : waits.length > 0 ? (
                          <>
                            {t("waitingFor")}
                            {waits.slice(0, 4).map(ballOf)}
                            {waits.length > 4 && "…"}
                          </>
                        ) : (
                          t("remaining", { count: remaining, goal })
                        )}
                      </p>
                      {isMine && isPlaying && !isChecking && (
                        <button
                          type="button"
                          className="lt-shout"
                          disabled={!canShout || claim !== null}
                          data-ready={(canShout && !claim) || undefined}
                          onClick={() => onMove({ type: "claim" })}
                        >
                          {t("bingo")}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            )
          )}
        </section>

        {isTableOpen && (
          <div className="lt-table" role="dialog" aria-label={t("tableTitle")}>
            <header>
              <strong>{t("tableTitle")}</strong>
              <button type="button" onClick={() => setIsTableOpen(false)} aria-label={t("close")}>
                <X aria-hidden="true" />
              </button>
            </header>
            <div>
              {Array.from({ length: HIGHEST }, (_, index) => index + 1).map((number) => (
                <i
                  key={number}
                  data-called={known.includes(number) || undefined}
                  data-latest={number === known.at(-1) || undefined}
                  style={{ "--ball": ballColor(number) } as CSSProperties}
                >
                  {number}
                </i>
              ))}
            </div>
          </div>
        )}
        <canvas ref={festiveCanvas} className="lt-festive" aria-hidden="true" />
        {claim && stage !== "over" && (
          <BoardBanner key="bingo" tone="gold">
            {t("shouted", { name: nameOf(claim.seat) })}
          </BoardBanner>
        )}
        <div className="lt-tools" hidden={isTableOpen}>
          {voice.hasVoice && (
            <button
              type="button"
              onClick={voice.toggle}
              aria-pressed={voice.isOn}
              aria-label={t(voice.isOn ? "voiceOff" : "voiceOn")}
              title={t(voice.isOn ? "voiceOff" : "voiceOn")}
            >
              {voice.isOn ? <Megaphone aria-hidden="true" /> : <MegaphoneOff aria-hidden="true" />}
            </button>
          )}
          {isPlaying && (
            <button
              type="button"
              onClick={() => setIsFull(!isFull)}
              aria-label={t(isFull ? "shrink" : "expand")}
              title={t(isFull ? "shrink" : "expand")}
            >
              {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
