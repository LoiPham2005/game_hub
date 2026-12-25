import { appUrl, env } from "@/lib/env";
import { getMailer, type MailMessage } from "@/lib/mailer";
import { logger } from "@/lib/logger";
import { getTranslator } from "@/i18n/translate";
import { DEFAULT_LOCALE, type Locale } from "@/lib/preferences";

/**
 * Nội dung các email hệ thống.
 *
 * Gửi THẲNG trong request (không hàng đợi): đơn giản, lỗi SMTP bung ra ngay
 * thay vì nằm im trong Redis. Cần gửi hàng loạt/thử lại tự động thì đưa
 * `send()` vào một hàng đợi — đây là chỗ DUY NHẤT phải đổi.
 *
 * Tách khỏi service để chữ nghĩa sửa được mà không đụng vào logic, và để service
 * không phải biết gì về đường dẫn hay cách dựng link.
 *
 * Chữ nằm trong `src/i18n/messages/{vi,en}/emails.json`. Mỗi hàm nhận `locale`
 * của NGƯỜI NHẬN (`User.locale`) — không phải của request: email quên mật khẩu
 * có thể do bất kỳ ai bấm, nhưng người đọc là chủ tài khoản.
 */

/**
 * Đường dẫn TRÊN WEB (không phải trên API) mà người dùng sẽ mở từ email.
 *
 * Đổi tên trang trong `src/app` thì sửa ở đây — nếu không, link trong email trỏ
 * vào trang 404, và lỗi đó chỉ lộ ra khi có người thật bấm vào.
 */
const WEB_ROUTES = {
  verifyEmail: "/verify-email",
  resetPassword: "/reset-password",
  confirmEmailChange: "/confirm-email-change",
} as const;

async function send(message: MailMessage): Promise<void> {
  await getMailer().send(message);
  logger.info("Đã gửi email", { to: message.to, subject: message.subject });
}

type Recipient = { to: string; locale?: Locale | null };

/** Ghép lời chào + thân thư: lời chào dùng chung, thân thư là MỘT chuỗi để người dịch thấy trọn ngữ cảnh. */
function compose(locale: Locale, body: string): string {
  return `${getTranslator(locale)("emails.greeting")}\n\n${body}`;
}

export async function sendVerificationEmail(
  { to, locale }: Recipient,
  token: string,
): Promise<void> {
  const lang = locale ?? DEFAULT_LOCALE;
  const t = getTranslator(lang);
  const link = appUrl(`${WEB_ROUTES.verifyEmail}?token=${encodeURIComponent(token)}`);
  await send({
    to,
    subject: t("emails.verifyEmail.subject"),
    text: compose(
      lang,
      t("emails.verifyEmail.body", { link, hours: env.EMAIL_VERIFICATION_TTL_HOURS }),
    ),
  });
}

export async function sendPasswordResetEmail(
  { to, locale }: Recipient,
  token: string,
): Promise<void> {
  const lang = locale ?? DEFAULT_LOCALE;
  const t = getTranslator(lang);
  const link = appUrl(`${WEB_ROUTES.resetPassword}?token=${encodeURIComponent(token)}`);
  // Câu cuối của thư quan trọng hơn vẻ ngoài của nó: người nhận nhầm cần biết
  // họ không phải làm gì cả, và mật khẩu hiện tại vẫn còn nguyên hiệu lực.
  await send({
    to,
    subject: t("emails.passwordReset.subject"),
    text: compose(
      lang,
      t("emails.passwordReset.body", { link, minutes: env.PASSWORD_RESET_TTL_MINUTES }),
    ),
  });
}

export async function sendPasswordChangedEmail({ to, locale }: Recipient): Promise<void> {
  const lang = locale ?? DEFAULT_LOCALE;
  const t = getTranslator(lang);
  await send({
    to,
    subject: t("emails.passwordChanged.subject"),
    text: compose(lang, t("emails.passwordChanged.body")),
  });
}

/**
 * Xác thực địa chỉ email MỚI trong luồng đổi email.
 *
 * Gửi tới địa chỉ MỚI — nó phải tự chứng minh quyền sở hữu trước khi thay thế
 * địa chỉ cũ.
 */
export async function sendEmailChangeVerificationEmail(
  { to, locale }: Recipient,
  token: string,
): Promise<void> {
  const lang = locale ?? DEFAULT_LOCALE;
  const t = getTranslator(lang);
  const link = appUrl(`${WEB_ROUTES.confirmEmailChange}?token=${encodeURIComponent(token)}`);

  await send({
    to,
    subject: t("emails.emailChangeVerification.subject"),
    text: compose(
      lang,
      t("emails.emailChangeVerification.body", { link, hours: env.EMAIL_VERIFICATION_TTL_HOURS }),
    ),
  });
}

/**
 * Báo cho địa chỉ CŨ biết có người đang xin đổi email.
 *
 * Đây là phần quan trọng nhất của luồng đổi email, không phải thư xã giao:
 * nếu tài khoản đã bị chiếm, đây là tín hiệu DUY NHẤT mà chủ thật nhận được
 * trước khi mất quyền khôi phục tài khoản. Vì vậy nó gửi NGAY ở bước xin đổi,
 * không đợi tới lúc xác nhận.
 */
export async function sendEmailChangeNoticeEmail(
  { to, locale }: Recipient,
  newEmail: string,
): Promise<void> {
  const lang = locale ?? DEFAULT_LOCALE;
  const t = getTranslator(lang);
  // Che phần giữa của địa chỉ mới: đủ để chủ thật nhận ra "đúng là tôi vừa
  // làm" hay không, mà không tiết lộ nguyên địa chỉ của kẻ tấn công cho một
  // hộp thư có thể đã bị đọc trộm.
  const [local = "", domain = ""] = newEmail.split("@");
  const maskedEmail = `${local.slice(0, 2)}${"*".repeat(Math.max(1, local.length - 2))}@${domain}`;

  await send({
    to,
    subject: t("emails.emailChangeNotice.subject"),
    text: compose(lang, t("emails.emailChangeNotice.body", { maskedEmail })),
  });
}
