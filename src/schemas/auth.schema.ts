import { z } from "zod";
import { emailSchema, fullNameSchema, passwordSchema, usernameSchema } from "@/schemas/user.schema";
import { emptyToUndefined } from "@/schemas/common.schema";

export const loginSchema = z.object({
  /**
   * Một ô nhập duy nhất cho cả email lẫn tên đăng nhập.
   *
   * Không tách hai trường vì người dùng không nhớ mình đã đăng ký bằng đường
   * nào. `AuthService` phân biệt bằng ký tự `@` — thứ mà `usernameSchema` cấm.
   */
  identifier: z.string().trim().min(1, "identifierRequired"),
  /**
   * Chỉ yêu cầu "có nhập gì đó". Áp luật độ dài ở đây vừa vô nghĩa với tài
   * khoản đặt mật khẩu từ trước khi luật đổi, vừa tiết lộ luật mật khẩu cho
   * người đang dò.
   */
  password: z.string().min(1, "passwordRequired"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  username: emptyToUndefined(usernameSchema.optional()),
  fullName: emptyToUndefined(fullNameSchema.optional()),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({
  token: z.string().min(1, "resetTokenRequired"),
  password: passwordSchema,
});
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "currentPasswordRequired"),
    newPassword: passwordSchema,
  })
  // Đổi sang đúng mật khẩu cũ là thao tác vô nghĩa, và nó thường có nghĩa là
  // người dùng hiểu nhầm form — nói thẳng còn hơn báo "đổi thành công".
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: "newPasswordSameAsCurrent",
    path: ["newPassword"],
  });
export const verifyEmailSchema = z.object({
  token: z.string().min(1, "verificationTokenRequired"),
});
export const OAUTH_PROVIDERS = ["google", "github", "facebook", "apple"] as const;
export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number];

export function isOAuthProviderId(value: string): value is OAuthProviderId {
  return (OAUTH_PROVIDERS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Xác thực hai lớp (2FA)
// ---------------------------------------------------------------------------

/**
 * Mã 2FA: chấp nhận CẢ mã TOTP 6 số lẫn mã khôi phục 10 ký tự.
 *
 * Không tách hai trường vì người dùng ở màn hình đó chỉ có một ô nhập, và họ
 * không nên phải tự phân loại thứ mình đang dán vào. `TwoFactorService` phân
 * biệt bằng độ dài sau khi chuẩn hoá.
 */
export const twoFactorCodeSchema = z
  .string()
  .trim()
  .min(6, "twoFactorCodeTooShort")
  .max(20, "twoFactorCodeTooLong");

export const verifyTwoFactorSchema = z.object({
  /** Vé nhận được từ `POST /auth/login` khi tài khoản có bật 2FA. */
  challengeToken: z.string().min(1, "twoFactorChallengeRequired"),
  code: twoFactorCodeSchema,
});
export const confirmTwoFactorSchema = z.object({ code: twoFactorCodeSchema });
export const disableTwoFactorSchema = z.object({
  /** Bỏ trống với tài khoản chưa đặt mật khẩu (chỉ đăng nhập qua OAuth). */
  password: z.string().optional(),
  code: twoFactorCodeSchema,
});
// ---------------------------------------------------------------------------
// Đổi địa chỉ email
// ---------------------------------------------------------------------------

export const requestEmailChangeSchema = z.object({
  newEmail: emailSchema,
  /**
   * Bắt nhập lại mật khẩu hiện tại. Đổi email là đường chiếm tài khoản kinh
   * điển — chiếm phiên một lúc, đổi email, rồi dùng "quên mật khẩu" để chiếm
   * vĩnh viễn.
   */
  password: z.string().min(1, "currentPasswordRequired"),
});
export const confirmEmailChangeSchema = z.object({
  token: z.string().min(1, "confirmationTokenRequired"),
});
