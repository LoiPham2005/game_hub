import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { cacheDel, cacheGet, cacheSet } from "@/lib/cache";

/**
 * Thu hồi TỨC THÌ mọi access token/cookie cũ của một người.
 *
 * ---
 * BÀI TOÁN
 *
 * JWT đã ký thì không thu hồi được — đó là bản chất của nó, và là lý do access
 * token chỉ sống 15 phút. Nhưng 15 phút vẫn là 15 phút mà kẻ đã chiếm tài
 * khoản còn thao tác được **sau khi** chủ thật đã đổi mật khẩu. Đúng lúc mà
 * việc chặn phải có hiệu lực ngay.
 *
 * Refresh token thì thu hồi được (nằm trong database) — nhưng nó chỉ chặn việc
 * GIA HẠN, không chặn access token đang cầm. Cookie web còn tệ hơn: nó là JWT
 * sống `SESSION_MAX_AGE_DAYS` ngày và không có refresh token nào đứng sau.
 *
 * ---
 * CÁCH LÀM
 *
 * Mỗi khi cần đá mọi phiên ra (đổi mật khẩu, đổi email, khoá/xoá tài khoản,
 * đăng xuất mọi thiết bị), ghi mốc vào `User.sessionsRevokedAt`. `getSession`
 * (web) và `getApiSession` (API) so `iat` của token với mốc đó: token cấp
 * TRƯỚC mốc → từ chối.
 *
 * Cột riêng chứ không dùng `passwordChangedAt`: khoá tài khoản không phải đổi
 * mật khẩu, mà gộp hai nghĩa vào một cột thì sớm muộn có người "sửa" cột đó
 * theo nghĩa còn lại.
 *
 * ---
 * VÌ SAO KHÔNG BIẾN NÓ THÀNH MỘT TRUY VẤN MỖI REQUEST
 *
 * Vì đó là một lượt đi database trên đường đi nóng, chỉ để đọc một giá trị gần
 * như không bao giờ đổi. Nên: cache, và **xoá cache ngay trong chính thao tác
 * ghi mốc**. Nhờ vậy hiệu lực là tức thì chứ không phải "sau khi TTL hết".
 *
 * TTL 5 phút chỉ là lưới an toàn cho trường hợp một tiến trình khác ghi mốc
 * mà không đi qua đây (script chạy tay, sửa thẳng SQL), hoặc nhiều tiến trình
 * dùng cache RAM riêng vì chưa có `REDIS_URL`.
 */

const CACHE_PREFIX = "secstamp:v1:";
const CACHE_TTL_SECONDS = 300;

/** Chưa từng bị thu hồi phiên — mọi token đều hợp lệ. */
const NO_STAMP = 0;

export class SecurityStampService {
  constructor(private readonly db: PrismaClient = prisma) {}

  /** `true` khi cơ chế này đang bật (`SESSION_STRICT_REVOCATION`). */
  isEnabled(): boolean {
    return env.SESSION_STRICT_REVOCATION;
  }

  /** Mốc thu hồi phiên, tính bằng GIÂY epoch — cùng đơn vị với `iat` của JWT. */
  async stampFor(userId: string): Promise<number> {
    const key = `${CACHE_PREFIX}${userId}`;

    const cached = await cacheGet<number>(key);
    if (cached !== null) return cached;

    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: { sessionsRevokedAt: true },
    });

    const stamp = user?.sessionsRevokedAt
      ? Math.floor(user.sessionsRevokedAt.getTime() / 1000)
      : NO_STAMP;

    await cacheSet(key, stamp, CACHE_TTL_SECONDS);
    return stamp;
  }

  /**
   * Token này còn hiệu lực không.
   *
   * @param issuedAt `iat` của JWT (giây epoch). Thiếu `iat` thì coi như 0 —
   * token không nói được mình sinh lúc nào thì không qua được mốc nào.
   *
   * So sánh dùng `<` chứ không phải `<=`, và đó là chủ đích: `iat` chỉ có độ
   * phân giải GIÂY. Mốc ghi ở mili-giây 100 và token cấp ở mili-giây 900 của
   * cùng một giây sẽ có `iat === stamp`. Dùng `<=` thì người vừa đăng nhập lại
   * ngay sau khi bị thu hồi phiên cũng bị đá ra.
   */
  async isTokenStillValid(userId: string, issuedAt: number | undefined): Promise<boolean> {
    if (!this.isEnabled()) return true;

    return (issuedAt ?? 0) >= (await this.stampFor(userId));
  }

  /**
   * Thu hồi mọi access token/cookie đang có của người này, ngay lập tức.
   *
   * Dùng khi thao tác KHÔNG tự ghi `users` (vd. đăng xuất mọi thiết bị). Thao
   * tác nào đã cập nhật `users` thì gộp `sessionsRevokedAt: new Date()` vào
   * chính câu cập nhật đó rồi gọi `invalidate` — một lần ghi thay vì hai.
   */
  async revokeAll(userId: string): Promise<void> {
    await this.db.user.update({
      where: { id: userId },
      data: { sessionsRevokedAt: new Date() },
    });
    await this.invalidate(userId);
  }

  /** Gọi NGAY sau khi ghi `sessionsRevokedAt`. Quên là hiệu lực trễ tới 5 phút. */
  async invalidate(userId: string): Promise<void> {
    await cacheDel(`${CACHE_PREFIX}${userId}`);
  }
}

/**
 * Instance dùng chung cho toàn ứng dụng.
 *
 * Constructor nhận `prisma` làm THAM SỐ MẶC ĐỊNH chứ không import cứng: chỗ
 * gọi không phải đổi gì, mà test vẫn tiêm được database giả thay vì phải mock
 * cả module `@/lib/prisma`.
 */
export const securityStampService = new SecurityStampService();
