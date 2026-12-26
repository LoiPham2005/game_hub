"use client";

import { useEffect, useRef } from "react";
import type { FighterId } from "@/games/brawl/moves";
import { drawBody, lookOf } from "./body";
import { HEADS } from "./heads";
import { jointsOf, poseOf } from "./poses";

/** Hình tĩnh của võ sĩ: cả người trên thẻ chọn, hoặc chỉ cái đầu cạnh thanh máu. */
export function FighterCanvas({
  id,
  part,
  className,
}: {
  id: FighterId;
  part: "body" | "head";
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, height] = part === "body" ? [360, 420] : [144, 144];

  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (part === "head") {
      ctx.setTransform(1.75, 0, 0, 1.75, id === "crane" ? 58 : 74, 80);
      HEADS[id](ctx, "calm");
      return;
    }
    ctx.setTransform(2.05, 0, 0, 2.05, width / 2 + 4, height - 14);
    drawBody(ctx, jointsOf(poseOf(id, "idle", 4, 0)), {
      id,
      look: lookOf(id, false),
      mood: "fierce",
      drift: 0.4,
      time: 400,
    });
  }, [id, part, width, height]);

  return (
    <canvas ref={canvas} width={width} height={height} className={className} aria-hidden="true" />
  );
}
