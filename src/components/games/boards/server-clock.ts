/** Đồng hồ của server, suy ra từ lúc các khung hình tới nơi. */
export class ServerClock {
  /** Lúc nhịp 0 diễn ra, theo đồng hồ của máy này. */
  private origin: number | null = null;

  constructor(private readonly tickMs: number) {}

  reset(): void {
    this.origin = null;
  }

  sync(tick: number, now: number): void {
    const origin = now - tick * this.tickMs;
    // Khung tới sớm hơn dự tính thì theo ngay; tới trễ là do mạng nên chỉ nhích dần.
    this.origin =
      this.origin === null ? origin : Math.min(origin, this.origin + (origin - this.origin) / 20);
  }

  /** Nhịp hiện tại, có phần lẻ. */
  at(now: number): number {
    return this.origin === null ? 0 : (now - this.origin) / this.tickMs;
  }
}
