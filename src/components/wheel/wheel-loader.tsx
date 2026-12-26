"use client";

import dynamic from "next/dynamic";

/** Danh sách nằm trong trình duyệt nên không vẽ trước ở máy chủ. */
export const WheelLoader = dynamic(() => import("./wheel-game").then((m) => m.WheelGame), {
  ssr: false,
  loading: () => <div className="min-h-[36rem]" />,
});
