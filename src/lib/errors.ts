/**
 * Lỗi NGHIỆP VỤ, khai báo tập trung.
 *
 * ---
 * VÌ SAO KHÔNG GẮN MÃ HTTP NGAY TẠI CHỖ NÉM
 *
 * Tầng service không được biết gì về HTTP. Cùng một `UserNotFoundError` có thể
 * tới từ REST API (→ 404), từ một Server Action (→ hiện lỗi trên form), từ một
 * job nền (→ ghi log rồi bỏ qua), hoặc từ script CLI (→ in ra rồi thoát). Gắn
 * mã HTTP ngay tại chỗ ném là ép cả bốn nơi phải hiểu theo cách của nơi đầu.
 *
 * Việc ánh xạ sang HTTP nằm gọn trong `DOMAIN_STATUS` (`src/lib/api/response.ts`).
 *
 * ---
 * VÌ SAO CÓ `code`
 *
 * `code` là thứ client (Flutter/web) nên `switch` theo — nó là hợp đồng.
 * `message` để hiển thị cho người dùng và có thể đổi lời văn bất cứ lúc nào.
 * Client so sánh theo message là code sẽ hỏng ngay lần đầu ai đó sửa chính tả.
 */

import { formatMessage, msg, type LocalizedMessage } from "@/i18n/translate";
import { DEFAULT_LOCALE, type Locale } from "@/lib/preferences";

/** Việc người dùng không được tự làm trên chính tài khoản mình (`SelfActionForbiddenError`). */
export type SelfAction = "changeRoles" | "changeStatus" | "delete";

export type DomainErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "ACCOUNT_BANNED"
  | "ACCOUNT_LOCKED"
  | "RATE_LIMITED"
  | "PROVIDER_ERROR"
  | "TWO_FACTOR_REQUIRED";

export abstract class DomainError extends Error {
  abstract readonly code: DomainErrorCode;
  /** Lỗi theo từng trường, dùng cho VALIDATION_ERROR. */
  readonly fields?: Record<string, string[]>;

  /** Khoá dịch + tham số — tầng trên chọn ngôn ngữ rồi gọi `localize()`. */
  readonly localized: LocalizedMessage;
  readonly localizedFields?: Record<string, LocalizedMessage[]>;

  /**
   * `message` và `fields` vẫn là tiếng Việt (ngôn ngữ mặc định) — cho log, cho
   * test, và cho nơi nào chưa biết ngôn ngữ người xem. Hiển thị cho người dùng
   * thì dùng `localize(locale)`.
   */
  protected constructor(message: LocalizedMessage, fields?: Record<string, LocalizedMessage[]>) {
    super(formatMessage(DEFAULT_LOCALE, message));
    this.name = new.target.name;
    this.localized = message;
    this.localizedFields = fields;
    this.fields = fields && localizeFields(DEFAULT_LOCALE, fields);
  }

  localize(locale: Locale): { message: string; fields?: Record<string, string[]> } {
    return {
      message: formatMessage(locale, this.localized),
      ...(this.localizedFields ? { fields: localizeFields(locale, this.localizedFields) } : {}),
    };
  }
}

function localizeFields(
  locale: Locale,
  fields: Record<string, LocalizedMessage[]>,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(fields).map(([field, items]) => [
      field,
      items.map((item) => formatMessage(locale, item)),
    ]),
  );
}

// ---------------------------------------------------------------------------
// Xác thực
// ---------------------------------------------------------------------------

/**
 * Dùng chung cho MỌI lý do đăng nhập hỏng: email không tồn tại, tài khoản chưa
 * đặt mật khẩu, sai mật khẩu.
 *
 * Gộp lại có chủ đích — phân biệt ba trường hợp là xác nhận cho người đang dò
 * biết tài khoản nào có thật.
 */
export class InvalidCredentialsError extends DomainError {
  readonly code = "UNAUTHENTICATED" as const;
  constructor() {
    super(msg("errors.invalidCredentials"));
  }
}

/** Khoá thủ công bởi admin (`UserStatus.BANNED`) — không tự hết hạn. */
export class AccountBannedError extends DomainError {
  readonly code = "ACCOUNT_BANNED" as const;
  constructor() {
    super(msg("errors.accountBanned"));
  }
}

/**
 * Tài khoản đang tạm ngưng (`UserStatus.INACTIVE`).
 *
 * Tách khỏi `AccountBannedError` vì thông điệp phải khác: BANNED là hình phạt
 * do vi phạm, INACTIVE chỉ là tạm dừng — người dùng cần biết họ nên hỏi ai để
 * mở lại, thay vì nghĩ mình đã làm gì sai.
 */
export class AccountInactiveError extends DomainError {
  readonly code = "ACCOUNT_BANNED" as const;
  constructor() {
    super(msg("errors.accountInactive"));
  }
}

/** Khoá tạm tự động do sai mật khẩu liên tiếp — tự hết hạn tại `lockedUntil`. */
export class AccountLockedError extends DomainError {
  readonly code = "ACCOUNT_LOCKED" as const;
  constructor(readonly lockedUntil: Date) {
    super(
      msg("errors.accountLocked", {
        minutes: Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 60_000)),
      }),
    );
  }
}

/**
 * Dùng chung cho mọi lý do token không dùng được: không tồn tại, sai loại, đã
 * dùng, hết hạn. Phân biệt "đã dùng" với "không tồn tại" là xác nhận cho người
 * hỏi biết token đó từng hợp lệ.
 */
export class InvalidVerificationTokenError extends DomainError {
  readonly code = "VALIDATION_ERROR" as const;
  constructor() {
    super(msg("errors.invalidVerificationToken"));
  }
}

/**
 * Refresh token đã bị thu hồi nhưng vẫn được dùng lại.
 *
 * Chỉ có một cách giải thích hợp lý: nó đã bị đánh cắp. Không thể biết bên nào
 * là kẻ trộm, nên `TokenService` huỷ TOÀN BỘ phiên của tài khoản đó.
 */
export class RefreshTokenReuseError extends DomainError {
  readonly code = "UNAUTHENTICATED" as const;
  constructor(readonly userId: string) {
    super(msg("errors.sessionInvalid"));
  }
}

// ---------------------------------------------------------------------------
// Người dùng
// ---------------------------------------------------------------------------

export class UserNotFoundError extends DomainError {
  readonly code = "NOT_FOUND" as const;
  constructor(id?: string) {
    super(id ? msg("errors.userNotFoundWithId", { id }) : msg("errors.userNotFound"));
  }
}

export class DuplicateFieldError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor(field: "email" | "username" | "phone", value?: string) {
    super(
      value
        ? msg("errors.duplicateFieldWithValue", { field, value })
        : msg("errors.duplicateField", { field }),
      { [field]: [msg("errors.duplicateField", { field })] },
    );
  }
}

/**
 * Chặn tự bắn vào chân mình: hạ quyền, khoá hoặc xoá CHÍNH tài khoản đang thao
 * tác. Không có chốt này thì quản trị viên cuối cùng của hệ thống tự khoá mình
 * ra ngoài chỉ bằng một cú bấm nhầm, và không còn ai vào sửa được.
 */
export class SelfActionForbiddenError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor(action: SelfAction | { fields: string[] }) {
    super(
      typeof action === "string"
        ? msg("errors.selfActionForbidden", { action })
        : msg("errors.selfFieldChangeForbidden", { fields: action.fields.join(", ") }),
    );
  }
}

// ---------------------------------------------------------------------------
// Vai trò & quyền
// ---------------------------------------------------------------------------

export class RoleNotFoundError extends DomainError {
  readonly code = "NOT_FOUND" as const;
  constructor(key: string) {
    super(msg("errors.roleNotFound", { key }));
  }
}

/**
 * Vai trò gửi kèm khi tạo/sửa NGƯỜI DÙNG không tồn tại.
 *
 * Khác `RoleNotFoundError`: ở đây tài nguyên bị hỏi tới (user) không hề thiếu,
 * chỉ một trường trong body là sai — nên nó là lỗi validate (422), không phải
 * 404.
 */
export class UnknownRoleKeyError extends DomainError {
  readonly code = "VALIDATION_ERROR" as const;
  constructor(keys: string[]) {
    const message = msg("errors.unknownRoleKeys", { keys: keys.join(", ") });
    super(message, { roleKeys: [message] });
  }
}

export class RoleKeyAlreadyExistsError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor(key: string) {
    super(msg("errors.roleKeyAlreadyExists", { key }));
  }
}

export class SystemRoleImmutableError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor(key: string) {
    super(msg("errors.systemRoleImmutable", { key }));
  }
}

export class RoleInUseError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor(key: string, userCount: number) {
    super(msg("errors.roleInUse", { key, count: userCount }));
  }
}

/**
 * Quyền không có trong danh mục của code.
 *
 * Chặn ở đây thay vì lặng lẽ bỏ qua: ghi một quyền không tồn tại vào database
 * tạo ra bản ghi chết mà người quản trị vẫn thấy đã tick — họ tưởng đã cấp
 * quyền, mà không dòng mã nào kiểm tra nó.
 */
export class UnknownPermissionError extends DomainError {
  readonly code = "VALIDATION_ERROR" as const;
  constructor(keys: string[]) {
    const list = keys.join(", ");
    super(msg("errors.unknownPermissions", { keys: list }), {
      permissions: [msg("errors.unknownPermissionsField", { keys: list })],
    });
  }
}

export class ForbiddenError extends DomainError {
  readonly code = "FORBIDDEN" as const;
  constructor(message: LocalizedMessage = msg("errors.forbidden")) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// Bên thứ ba
// ---------------------------------------------------------------------------

export class GameServerDownError extends DomainError {
  readonly code = "PROVIDER_ERROR" as const;
  constructor(cause?: unknown) {
    super(msg("errors.gameServerDown"));
    this.cause = cause;
  }
}

/** Game server sắp được thay bản mới nên không nhận phòng mới. */
export class GameMaintenanceError extends DomainError {
  readonly code = "PROVIDER_ERROR" as const;
  constructor() {
    super(msg("errors.gameMaintenance"));
  }
}

export class OAuthEmailRequiredError extends DomainError {
  readonly code = "VALIDATION_ERROR" as const;
  constructor(provider: string) {
    super(msg("errors.oauthEmailRequired", { provider }));
  }
}

// ---------------------------------------------------------------------------
// Xác thực hai lớp (2FA)
// ---------------------------------------------------------------------------

/**
 * Mật khẩu ĐÚNG, nhưng tài khoản có bật 2FA — chưa cấp token thật.
 *
 * Không phải lỗi theo nghĩa thông thường: đây là một bước trong luồng đăng
 * nhập. `challengeToken` là vé đi tiếp, gửi kèm mã TOTP tới
 * `POST /auth/2fa/verify`.
 *
 * Client PHẢI phân biệt nó với 401 thật (sai mật khẩu) — đó là lý do nó có mã
 * riêng thay vì dùng chung `UNAUTHENTICATED`.
 */
export class TwoFactorRequiredError extends DomainError {
  readonly code = "TWO_FACTOR_REQUIRED" as const;
  constructor(readonly userId: string) {
    super(msg("errors.twoFactorRequired"));
  }
}

export class InvalidTwoFactorCodeError extends DomainError {
  readonly code = "UNAUTHENTICATED" as const;
  constructor() {
    super(msg("errors.invalidTwoFactorCode"));
  }
}

export class TwoFactorAlreadyEnabledError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor() {
    super(msg("errors.twoFactorAlreadyEnabled"));
  }
}

export class TwoFactorNotEnabledError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor() {
    super(msg("errors.twoFactorNotEnabled"));
  }
}

// ---------------------------------------------------------------------------
// Bậc quyền lực
// ---------------------------------------------------------------------------

/**
 * Chặn leo thang đặc quyền: thao tác lên một người ngang hoặc mạnh hơn mình,
 * hoặc gán một vai trò mạnh hơn bậc của chính mình.
 *
 * Không có chốt này thì bất kỳ ai có `user:create` đều tạo được một tài khoản
 * SUPER_ADMIN rồi đăng nhập vào đó — và chốt "không tự đổi vai trò của chính
 * mình" không cứu được, vì họ tạo tài khoản KHÁC.
 */
export class InsufficientRoleLevelError extends DomainError {
  readonly code = "FORBIDDEN" as const;
  constructor(message: LocalizedMessage = msg("errors.insufficientRoleLevel")) {
    super(message);
  }
}

/**
 * Chốt chặn đăng nhập theo trạng thái tài khoản. Gọi ở MỌI đường vào:
 * mật khẩu, OAuth.
 *
 * Gom vào một hàm thay vì lặp `if (status === "BANNED")` ở từng service — bốn
 * chỗ kiểm tra riêng lẻ là bốn cơ hội để một đường đăng nhập mới quên mất luật.
 *
 * `INACTIVE` cố ý CŨNG bị chặn: nó nghĩa là "tạm ngưng". Nếu dự án của bạn cần
 * "chưa xác thực email thì chưa cho vào", đừng dùng trạng thái này — đã có cột
 * `emailVerifiedAt` riêng cho việc đó. Một cột một ý nghĩa.
 */
export function assertLoginAllowed(status: "ACTIVE" | "INACTIVE" | "BANNED"): void {
  if (status === "BANNED") throw new AccountBannedError();
  if (status === "INACTIVE") throw new AccountInactiveError();
}

// ---------------------------------------------------------------------------
// Tệp tải lên
// ---------------------------------------------------------------------------

/**
 * Tệp không dùng được cho chỗ được yêu cầu: không tồn tại, không phải của người gửi, sai loại (gắn
 * PDF làm avatar), hoặc đang được dùng ở nơi khác.
 *
 * Gộp chung một lỗi, cùng một câu — nói rõ "tệp tồn tại nhưng của người khác" là xác nhận cho kẻ
 * dò id biết id đó có thật.
 */
export class FileNotUsableError extends DomainError {
  readonly code = "VALIDATION_ERROR" as const;
  constructor(field: string) {
    const message = msg("errors.fileNotUsable");
    super(message, { [field]: [message] });
  }
}

export class RoomNotFoundError extends DomainError {
  readonly code = "NOT_FOUND" as const;
  constructor() {
    super(msg("errors.roomNotFound"));
  }
}

export class SelfFriendError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor() {
    super(msg("errors.friendSelf"));
  }
}

export class FriendLimitError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor(max: number) {
    super(msg("errors.friendLimit", { max }));
  }
}

/** Cả "chưa kết bạn" lẫn "không có người này": không xác nhận tài khoản nào có thật. */
export class NotFriendsError extends DomainError {
  readonly code = "NOT_FOUND" as const;
  constructor() {
    super(msg("errors.friendNotFound"));
  }
}

export class FriendInviteError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor(reason: "offline" | "busy" | "roomFull" | "notInRoom") {
    super(msg("errors.friendInvite", { reason }));
  }
}

/** Tệp không tồn tại HOẶC không thuộc quyền xem của người hỏi — cố ý không phân biệt hai ca. */
export class FileNotFoundError extends DomainError {
  readonly code = "NOT_FOUND" as const;
  constructor() {
    super(msg("errors.fileNotFound"));
  }
}

/** Tệp đang được dùng (vd. làm avatar) — xoá là vỡ chỗ đang dùng nó. Gỡ ra trước rồi mới xoá. */
export class FileInUseError extends DomainError {
  readonly code = "CONFLICT" as const;
  constructor() {
    super(msg("errors.fileInUse"));
  }
}

/** Nội dung/định dạng/dung lượng tệp không đạt luật — báo vào trường `file`. */
export class FileRejectedError extends DomainError {
  readonly code = "VALIDATION_ERROR" as const;
  constructor(reason: LocalizedMessage) {
    super(reason, { file: [reason] });
  }
}
