import { z } from "zod";
import { featureFlag } from "./feature-flag";

/**
 * Biến môi trường, validate MỘT LẦN lúc load module.
 *
 * Không có lớp này thì `DATABASE_URL` gõ sai chỉ lộ ra ở request đầu tiên chạm
 * database — thường là trên production, vài phút sau khi deploy. Ở đây nó chết
 * ngay lúc khởi động, kèm thông báo chỉ rõ biến nào sai.
 *
 * Trong `next build` không có secret thật, nên đặt `SKIP_ENV_VALIDATION=1` cho
 * bước đó (xem Dockerfile).
 */

/**
 * Coi chuỗi RỖNG như "không khai báo".
 *
 * `.optional()` và `.default()` của Zod chỉ nhảy vào khi giá trị là
 * `undefined`, nhưng có ba đường rất phổ biến đưa chuỗi rỗng vào thay vì
 * `undefined`: dòng `MAIL_FROM=` bỏ trống trong `.env`, `ENV` trong Dockerfile
 * không được truyền giá trị, và `${BIEN:-}` trong docker-compose.
 *
 * Không có lớp này thì app chết lúc khởi động kèm thông báo gây hiểu lầm cho
 * một biến vốn là tuỳ chọn — và chỉ chết trên Docker/CI chứ không chết trên
 * máy dev, nên rất tốn thời gian truy.
 */
function optionalString<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((value) => (value === "" ? undefined : value), schema);
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  /** Tiến trình Colyseus (`src/server/index.ts`): cổng nghe, địa chỉ cho trình duyệt, địa chỉ nội bộ cho web. */
  GAME_SERVER_PORT: z.coerce.number().int().positive().max(65535).default(2567),
  GAME_SERVER_PUBLIC_URL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.url().default("http://localhost:2567"),
  ),
  GAME_SERVER_INTERNAL_URL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.url().default("http://127.0.0.1:2567"),
  ),

  /** Lúc deploy, game server chờ ván đang chơi tối đa ngần này. `stop_grace_period` phải dài hơn. */
  GAME_DRAIN_MINUTES: optionalString(z.coerce.number().min(0).max(120).default(20)),

  /** Kết nối trực tiếp, bỏ qua pooler. Chỉ cần khi dùng PgBouncer/Neon/Supabase. */
  DIRECT_DATABASE_URL: optionalString(z.string().min(1).optional()),

  /**
   * Khoá ký cookie phiên trên web (JWT HS256).
   *
   * Tách khỏi `ENCRYPTION_KEY`: khoá này KÝ (một chiều, xoay được bất cứ lúc
   * nào — chỉ tốn việc mọi người phải đăng nhập lại), còn `ENCRYPTION_KEY`
   * MÃ HOÁ (xoay là hỏng vĩnh viễn mọi bí mật 2FA đã lưu). Dùng chung một khoá
   * cho hai việc có hậu quả khác nhau như vậy là tự đặt bẫy.
   */
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET phải dài tối thiểu 32 ký tự (dùng: openssl rand -base64 48)"),

  /** Hạn của cookie phiên trên web. */
  SESSION_MAX_AGE_DAYS: z.coerce.number().int().positive().max(365).default(7),

  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL là bắt buộc")
    .refine(
      (value) =>
        value.startsWith("postgresql://") ||
        value.startsWith("postgres://") ||
        value.startsWith("prisma+postgres://"),
      "DATABASE_URL phải là chuỗi kết nối PostgreSQL (postgresql://, postgres://, prisma+postgres://...)",
    ),

  /**
   * URL công khai của ứng dụng, đọc PHÍA MÁY CHỦ lúc chạy — dùng dựng link
   * tuyệt đối trong email và `redirect_uri` của OAuth.
   *
   * Bỏ trống thì lùi về `NEXT_PUBLIC_APP_URL` (xem `appUrl()`), nên dự án đã
   * đặt biến đó không phải khai hai lần.
   *
   * Không có giá trị mặc định `localhost`: một email đặt lại mật khẩu chứa
   * link localhost là email vô dụng, mà người dùng thì đã nhận rồi.
   */
  APP_URL: optionalString(z.string().url("APP_URL phải là URL tuyệt đối").optional()),

  /**
   * Cùng ý nghĩa với `APP_URL`, tên có tiền tố để Next nhúng được vào bundle
   * trình duyệt. Khai trong schema để phía máy chủ đọc nó lúc CHẠY qua `env`:
   * viết thẳng `process.env.NEXT_PUBLIC_APP_URL` thì Next thay bằng giá trị
   * lúc BUILD — mà image Docker build khi chưa có biến này.
   */
  NEXT_PUBLIC_APP_URL: optionalString(
    z.string().url("NEXT_PUBLIC_APP_URL phải là URL tuyệt đối").optional(),
  ),

  /**
   * Tên sản phẩm, hiển thị trong app xác thực (Google Authenticator…) và làm
   * `issuer` của URI TOTP.
   */
  APP_NAME: z.string().default("Góc Chơi"),

  /**
   * Khoá mã hoá bí mật lưu trong database (hiện dùng cho khoá TOTP).
   *
   * Sinh bằng: openssl rand -base64 32
   *
   * Bỏ trống thì 2FA không bật được (báo lỗi rõ ràng), phần còn lại của hệ
   * thống chạy bình thường.
   *
   * ⚠️ ĐỔI GIÁ TRỊ NÀY SAU KHI ĐÃ CÓ DỮ LIỆU = làm hỏng mọi bí mật đã mã hoá.
   * Người dùng phải cài lại 2FA từ đầu. Đặt một lần rồi giữ nguyên, và sao lưu
   * cùng chỗ với các secret khác.
   */
  ENCRYPTION_KEY: optionalString(z.string().min(16).optional()),

  // --- Hạn của các loại token --------------------------------------------

  /**
   * Hạn access token. Ngắn có chủ đích: JWT đã ký thì KHÔNG thu hồi được, nên
   * thứ giới hạn thiệt hại khi lộ token chính là hạn của nó. Việc giữ đăng
   * nhập lâu dài do refresh token đảm nhiệm.
   */
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().max(1440).default(15),
  /** Hạn refresh token. Thu hồi được vì nó nằm trong database. */
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().max(365).default(30),
  /**
   * Trần TUYỆT ĐỐI của một phiên mobile, tính từ lúc đăng nhập. Mỗi lần refresh
   * gia hạn thêm `REFRESH_TOKEN_TTL_DAYS` nhưng không bao giờ vượt mốc này —
   * thiếu nó thì refresh token bị lộ mà kẻ trộm cứ refresh đều là sống mãi.
   * Hết trần thì người dùng đăng nhập lại.
   */
  SESSION_ABSOLUTE_TTL_DAYS: z.coerce.number().int().positive().max(3650).default(90),
  /**
   * Hạn link xác thực email. Dài hơn hẳn link đặt lại mật khẩu vì mức thiệt
   * hại khác nhau: link xác thực bị lộ chỉ giúp kẻ khác xác nhận hộ một địa
   * chỉ, còn link đặt lại mật khẩu bị lộ là mất tài khoản.
   */
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().positive().max(168).default(24),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().max(1440).default(60),

  // --- Chính sách lưu trữ (`pnpm db:purge` chạy theo) ----------------------

  /**
   * Giữ nhật ký kiểm toán bao nhiêu ngày.
   *
   * Bảng này CHỈ TĂNG. Không dọn thì sau vài năm nó lớn tới mức không ai tra
   * nổi — tức là mất luôn tác dụng. 365 ngày là mức thường gặp; hãy đối chiếu
   * với quy định áp dụng cho ngành của bạn trước khi hạ xuống.
   */
  AUDIT_RETENTION_DAYS: z.coerce.number().int().positive().max(3650).default(365),

  /**
   * Thu hồi TỨC THÌ mọi access token/cookie cũ khi phiên bị thu hồi (đổi mật
   * khẩu, đổi email, khoá/xoá tài khoản, đăng xuất mọi thiết bị).
   *
   * JWT đã ký thì không thu hồi được. Access token mobile sống 15 phút, còn
   * cookie web sống `SESSION_MAX_AGE_DAYS` NGÀY. Bật cờ này thì `getSession`/
   * `getApiSession` đối chiếu `iat` với `User.sessionsRevokedAt`, và cửa sổ đó
   * biến mất. TẮT là tài khoản bị khoá vẫn dùng cookie cũ tới hết hạn.
   *
   * Cái giá: một lần đọc CACHE ở mỗi request đã xác thực (RAM nếu chưa có
   * Redis). Tắt đi nếu bạn đo được nó thành nút thắt — nhưng hãy đo trước.
   */
  SESSION_STRICT_REVOCATION: featureFlag(true),

  /**
   * Hạn của "vé" 2FA — token trung gian cấp sau khi mật khẩu đúng nhưng chưa
   * nhập mã xác thực.
   *
   * Ngắn có chủ đích: nó chứng minh "vừa nhập đúng mật khẩu", nên để lâu là
   * kéo dài cửa sổ mà một máy bị chiếm có thể hoàn tất đăng nhập.
   */
  TWO_FACTOR_CHALLENGE_TTL_MINUTES: z.coerce.number().int().positive().max(30).default(5),

  // --- Chống brute-force theo TÀI KHOẢN ------------------------------------
  // Bổ sung cho rate-limit theo IP: rate-limit chặn một IP dò nhiều tài khoản,
  // cặp giá trị này chặn nhiều IP cùng dò một tài khoản.
  LOGIN_MAX_FAILED_ATTEMPTS: z.coerce.number().int().positive().max(20).default(5),
  LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().positive().max(1440).default(15),

  // --- Redis: cache, rate limit ----------------------------------

  /**
   * Bỏ trống = cache và rate limit chạy trong RAM của từng tiến trình. Đủ cho
   * MỘT instance; từ instance thứ hai trở đi mỗi bản đếm riêng, nên ngưỡng
   * thực tế bị nhân lên theo số instance — và mỗi lần deploy là bộ đếm về 0.
   */
  REDIS_URL: optionalString(z.string().min(1).optional()),

  // --- Email ---------------------------------------------------------------

  /** Địa chỉ người gửi, ví dụ `"Hệ thống <no-reply@example.com>"`. */
  MAIL_FROM: optionalString(z.string().min(1).optional()),

  /**
   * Cấu hình SMTP. Thiếu `SMTP_HOST` thì mailer mặc định chỉ ghi ra log ở dev
   * và NÉM LỖI ở production — xem `src/lib/mailer.ts`.
   */
  SMTP_HOST: optionalString(z.string().min(1).optional()),
  SMTP_PORT: z.coerce.number().int().positive().max(65535).default(587),
  SMTP_SECURE: featureFlag(false),
  SMTP_USER: optionalString(z.string().min(1).optional()),
  SMTP_PASSWORD: optionalString(z.string().min(1).optional()),

  // --- Kho tệp (S3 / MinIO / R2) -------------------------------------------
  S3_ENDPOINT: optionalString(z.string().url().optional()),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: optionalString(z.string().min(1).optional()),
  S3_ACCESS_KEY_ID: optionalString(z.string().min(1).optional()),
  S3_SECRET_ACCESS_KEY: optionalString(z.string().min(1).optional()),
  /**
   * `true` với MinIO và một số nhà cung cấp trong nước (bucket nằm trong
   * đường dẫn thay vì tên miền con).
   */
  S3_FORCE_PATH_STYLE: featureFlag(false),
  /** Tên miền CDN đặt trước bucket, nếu có. */
  S3_PUBLIC_URL: optionalString(z.string().url().optional()),

  // --- OAuth ---------------------------------------------------------------
  // Mỗi provider độc lập: thiếu cặp CLIENT_ID/SECRET của provider nào thì
  // riêng provider đó báo "chưa cấu hình", không làm sập app.
  GOOGLE_CLIENT_ID: optionalString(z.string().min(1).optional()),
  GOOGLE_CLIENT_SECRET: optionalString(z.string().min(1).optional()),
  GITHUB_CLIENT_ID: optionalString(z.string().min(1).optional()),
  GITHUB_CLIENT_SECRET: optionalString(z.string().min(1).optional()),
  FACEBOOK_CLIENT_ID: optionalString(z.string().min(1).optional()),
  FACEBOOK_CLIENT_SECRET: optionalString(z.string().min(1).optional()),
  /**
   * Apple không dùng client secret tĩnh: secret là một JWT tự ký bằng private
   * key (.p8), hết hạn tối đa 6 tháng. Bốn biến này là nguyên liệu để tự sinh
   * JWT đó lúc chạy — xem `src/lib/oauth/apple-client-secret.ts`.
   */
  APPLE_CLIENT_ID: optionalString(z.string().min(1).optional()),
  APPLE_TEAM_ID: optionalString(z.string().min(1).optional()),
  APPLE_KEY_ID: optionalString(z.string().min(1).optional()),
  APPLE_PRIVATE_KEY: optionalString(z.string().min(1).optional()),

  // --- Tài khoản quản trị đầu tiên (dùng cho db:seed) ----------------------
  ADMIN_EMAIL: optionalString(z.string().email("ADMIN_EMAIL không hợp lệ").optional()),
  ADMIN_PASSWORD: optionalString(z.string().min(8, "ADMIN_PASSWORD tối thiểu 8 ký tự").optional()),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Giá trị giả cho bước `docker build` / `next build`, nơi chưa có secret thật.
 * Đặt `SKIP_ENV_VALIDATION=1` để dùng.
 */
const buildTimePlaceholders: Partial<Record<keyof Env, string>> = {
  DATABASE_URL: "postgresql://build:build@localhost:5432/build",
  SESSION_SECRET: "build-time-placeholder-secret-not-used-at-runtime",
};

function loadEnv(): Env {
  const source =
    process.env.SKIP_ENV_VALIDATION === "1"
      ? { ...buildTimePlaceholders, ...process.env }
      : process.env;

  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");

    throw new Error(`Cấu hình môi trường không hợp lệ:\n${details}\n\nĐối chiếu với .env.example.`);
  }

  return parsed.data;
}

export const env = loadEnv();

export const isProduction = env.NODE_ENV === "production";
/**
 * URL gốc công khai của ứng dụng: `APP_URL`, lùi về `NEXT_PUBLIC_APP_URL`.
 * Chuỗi rỗng khi cả hai đều trống.
 */
export const publicAppUrl = env.APP_URL ?? env.NEXT_PUBLIC_APP_URL ?? "";

/**
 * Dựng URL tuyệt đối trỏ về ứng dụng (link trong email, callback OAuth).
 *
 * Ném lỗi khi thiếu cả `APP_URL` lẫn `NEXT_PUBLIC_APP_URL` thay vì đoán bừa
 * `localhost` — xem lý do ở phần khai báo biến.
 */
export function appUrl(path: string): string {
  if (!publicAppUrl) {
    throw new Error(
      "Thiếu APP_URL (và cả NEXT_PUBLIC_APP_URL) — không dựng được link tuyệt đối " +
        "(email xác thực, callback OAuth). Đặt một trong hai biến trong .env trước khi bật các luồng đó.",
    );
  }

  return new URL(path, publicAppUrl).toString();
}
