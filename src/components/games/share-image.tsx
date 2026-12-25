import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { Children, Fragment, cloneElement, isValidElement, type ReactNode } from "react";
import { LogoMark } from "@/components/layout/logo";
import { GAMES, type GameId } from "@/games/catalog";
import { GAME_LOOKS } from "./game-art";

/** Ảnh hiện ra khi gửi link qua Zalo, Messenger… 1200 × 630 là cỡ các ứng dụng đó cùng nhận. */
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

const FONT_DIR = join(process.cwd(), "src/assets/fonts");
let fonts: Promise<{ name: string; data: Buffer; weight: 800 }[]> | undefined;

function loadFonts() {
  fonts ??= Promise.all(
    (["latin", "vietnamese"] as const).map(async (subset) => ({
      name: `baloo-${subset}`,
      data: await readFile(join(FONT_DIR, `baloo2-800-${subset}.ttf`)),
      weight: 800 as const,
    })),
  );
  return fonts;
}

/**
 * Font chỉ có chữ Latin và tiếng Việt. Gặp ký tự lạ thì bộ vẽ tự lên mạng tìm font, vừa chậm vừa
 * gửi tên người chơi ra ngoài, nên bỏ trước các ký tự đó.
 */
export function printableName(name: string): string {
  return name
    .normalize("NFC")
    .replace(/[^\p{Script=Latin}0-9 ._'-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Thay component và `<>` bằng thẻ bên trong. Bộ vẽ ảnh báo lỗi khi gặp chúng trong `<svg>`;
 * tranh game chỉ là hàm thuần, không dùng hook, nên gọi thẳng được.
 */
function expand(node: ReactNode): ReactNode {
  if (!isValidElement<{ children?: ReactNode }>(node)) return node;
  if (typeof node.type === "function") {
    return expand((node.type as (props: unknown) => ReactNode)(node.props));
  }
  const children = Children.toArray(node.props.children).flatMap(expand);
  if ((node.type as unknown) === Fragment) return children;
  return children.length ? cloneElement(node, undefined, ...children) : node;
}

function Art({ gameId, width, height }: { gameId: GameId; width: number; height: number }) {
  const { Art: Picture, color } = GAME_LOOKS[gameId];
  // Bộ vẽ ảnh bỏ qua `preserveAspectRatio` nên tự cắt khung 400 × 300 cho đúng tỉ lệ.
  const scale = Math.max(width / 400, height / 300);
  const [w, h] = [width / scale, height / scale];
  return (
    <svg
      width={width}
      height={height}
      viewBox={`${(400 - w) / 2} ${(300 - h) / 2} ${w} ${h}`}
      style={{ background: color }}
    >
      {expand(<Picture />)}
    </svg>
  );
}

function Brand({ name }: { name: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 46 }}>
      <svg width={72} height={72} viewBox="0 0 64 64">
        {expand(<LogoMark />)}
      </svg>
      {name}
    </div>
  );
}

type ShareImage = { brand: string; title: string; subtitle: string; gameId?: GameId };

export async function renderShareImage({ brand, title, subtitle, gameId }: ShareImage) {
  const { width, height } = SHARE_IMAGE_SIZE;
  const look = gameId ? GAME_LOOKS[gameId] : null;
  const shelf = GAMES.slice(0, 3);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: look ? "row" : "column-reverse",
        width: "100%",
        height: "100%",
        background: look?.color ?? "#f4f6fa",
        color: look?.ink ?? "#141b29",
        fontFamily: "baloo-latin, baloo-vietnamese",
      }}
    >
      <div
        style={{
          display: "flex",
          flex: 1,
          flexDirection: "column",
          justifyContent: "space-between",
          padding: look ? "56px 32px 52px 64px" : "28px 64px 36px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: look ? 72 : 64, lineHeight: 1.12, wordBreak: "break-word" }}>
            {title}
          </div>
          <div style={{ marginTop: 14, fontSize: 34, lineHeight: 1.3 }}>{subtitle}</div>
        </div>
        <Brand name={brand} />
      </div>
      {gameId ? (
        <Art gameId={gameId} width={600} height={height} />
      ) : (
        <div style={{ display: "flex" }}>
          {shelf.map((game) => (
            <Art key={game.id} gameId={game.id} width={width / shelf.length} height={290} />
          ))}
        </div>
      )}
    </div>,
    {
      ...SHARE_IMAGE_SIZE,
      fonts: await loadFonts(),
      // Mặc định của Next là cache một năm; tên chủ phòng thì đổi được.
      headers: { "cache-control": "public, max-age=300" },
    },
  );
}
