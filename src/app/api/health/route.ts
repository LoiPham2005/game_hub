import { NextResponse } from "next/server";
import { healthService } from "@/services/health.service";
import { logger } from "@/lib/logger";

/**
 * Health check cho Docker / Kubernetes / load balancer.
 *
 * Có kiểm tra database thật (không chỉ "process còn sống"): một container còn
 * chạy nhưng mất kết nối DB thì vẫn phải bị xoay vòng, không nên nhận traffic.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const database = await healthService.checkDatabase();

  if (database.status === "down") {
    logger.error("Health check thất bại: không nối được database");

    // 503 chứ không phải 500: load balancer phải hiểu là "đừng gửi traffic
    // vào đây nữa", không phải "request này lỗi".
    return NextResponse.json(
      {
        status: "error",
        database: "down",
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      status: "ok",
      database: "up",
      latencyMs: database.latencyMs,
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
