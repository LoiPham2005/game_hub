# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

**game_hub** — web chơi caro / cờ vua / cờ tướng / bida / ma sói / đặt bom / cờ tỷ phú / đua xe / bắn tọa độ / bài màu / rắn săn mồi / đối kháng / lô tô / bầu cua / đập niêu đất / đá bóng / cầu lông / đấu súng / xe tăng / trốn tìm biến hình 3D / sinh tồn zombie / câu cá tranh tài / bắn cung 3D / xếp gạch đối kháng / cờ cá ngựa / tiến lên, dựng từ `nextjs_base` (v2). Hai tiến trình:
web Next.js và game server Colyseus (`src/server/index.ts`). Phần dưới từ "Kiến trúc" trở đi là của bộ
khung nền, vẫn đúng.

## Phần game — điểm dễ sai

- **Luật nằm ở `src/games/*/logic.ts`, thuần hàm, không import React/Colyseus/Node** — client dùng lại
  để báo nước sai trước khi gửi. Server vẫn luôn kiểm lại.
- **`view()` là ranh giới bí mật.** Thêm trường vào state thì tự hỏi người khác có được thấy không;
  `game-room.test.ts` có test chống lộ bài.
- **`src/server/**` import được `src/services/**` nhờ `tsconfig.scripts.json`** (stub `server-only`).
  Bản production do `scripts/build-game-server.mjs` gom thành `dist/game-server/`.
- **Danh tính = vé** (`src/lib/game-ticket.ts`): web ký, game server kiểm, cùng `SESSION_SECRET`. Nối
  lại chỉ là xin vé mới rồi vào phòng lần nữa. `use-game-room.ts` hoãn kết nối một nhịp vì StrictMode
  chạy effect hai lần sẽ tạo ra hai khách khác nhau.
- **Game server chỉ chạy MỘT bản, ván nằm trong RAM.** `docker/deploy.sh` chỉ thay container khi image
  game đổi; đừng scale nó.
- **SIGTERM = sắp bảo trì** (`src/server/drain.ts`): ngừng mở phòng và ván mới, chờ ván đang chơi xong (tối đa
  `GAME_DRAIN_MINUTES`, mặc định 20) rồi mới thoát. `stop_grace_period` của service `game` phải dài hơn số đó.
  Chỗ nào bắt đầu ván mới thì phải hỏi `isDraining()`.
- **Đếm lượt chơi**: `playStatsService.record()` cộng vào `game_daily_stats` khi ván kết thúc, tính cả khách
  (`matches` chỉ lưu ván có tài khoản). Xem ở `/stats`, quyền `stats:read`; `GET /api/v1/stats/games`.
- Lệnh `move` gửi kèm `ply`: nước gửi trễ của lượt trước bị bỏ qua thay vì đánh nhầm sang lượt sau.
- **`prisma migrate dev` luôn chèn `DROP INDEX …_trgm_idx`** (index viết tay, Prisma không biết). Tạo bằng
  `pnpm db:migrate:create`, xoá mấy dòng đó rồi mới áp.
- Màu và tranh từng game ở `GAME_LOOKS` (`src/components/games/game-art.tsx`), bàn chơi ở `boards/index.tsx`;
  `page.tsx` và nút chỉ dùng token chung.
- **Bàn chơi tự phát tiếng nước đi** bằng `useCue` (`boards/use-cue.ts`); phòng chỉ phát tiếng thắng thua.
- **Thêm hoặc sửa game: dùng skill `lam-game`** (`.claude/skills/lam-game/SKILL.md`). AI khác vào từ `AGENTS.md`.
- Logo có ở ba chỗ phải khớp nhau: `src/components/layout/logo.tsx`, `src/app/icon.svg`, và các ảnh
  `favicon.ico`, `apple-icon.png`, `public/icons/*`.

**Đọc [README.md](README.md) trước khi làm bất cứ gì** — nó đã giải thích rất kỹ kiến trúc bảo
mật (Server Action là endpoint công khai, kiểm quyền nhiều lớp độc lập), RBAC lai code/database,
mô hình mật khẩu/token, deploy, và REST API cho
mobile — file CLAUDE.md này **không lặp lại** nội dung đó, chỉ bổ sung phần README chưa có và lệnh
thao tác nhanh.

## Lệnh hay dùng

```bash
pnpm dev                        # web :3000 + game server :2567 (dev:web / dev:game để chạy riêng)
pnpm build && pnpm start        # build + chạy bản production

pnpm typecheck                  # tsc --noEmit
pnpm lint                       # eslint . (thêm :fix để tự sửa)
pnpm format                     # prettier --write . (thêm :check để chỉ kiểm tra)
pnpm test                       # toàn bộ test (thêm :watch hoặc :coverage)
pnpm test:e2e                   # Playwright — tự build production rồi chạy trình duyệt thật
pnpm check                      # cả 4 lệnh trên theo thứ tự — chạy trước khi coi là xong việc

# 1 file test
pnpm test src/services/auth.service.test.ts
# 1 test theo tên (khớp chuỗi) — KHÔNG chèn `--`: `pnpm test -- -t …` chạy cả bộ test
pnpm test src/services/auth.service.test.ts -t "khoá tài khoản khi sai mật khẩu chạm ngưỡng"

pnpm db:generate                # sinh lại Prisma Client sau khi sửa schema.prisma
pnpm db:migrate                 # tạo + áp migration mới (dev)
pnpm db:studio                  # GUI xem/sửa data — http://localhost:5555
pnpm db:seed                    # quyền + vai trò + admin từ .env + tài khoản mẫu *@dev.local
pnpm db:purge                   # dọn token hết hạn + nhật ký cũ (qua tsconfig.scripts.json)

```

⚠️ `pnpm test:e2e` cần database đã seed (`pnpm db:seed`) — bộ test đăng nhập bằng tài
khoản mẫu. Nó tự `pnpm build && pnpm start` trên cổng 3100, cố ý chạy bản production chứ không
phải `next dev`: CSP và React Refresh khác nhau giữa hai môi trường, mà đó đúng là chỗ dễ hỏng.

⚠️ Sau khi sửa `prisma/schema.prisma`, **luôn chạy `pnpm db:generate` trước rồi tin
`pnpm typecheck` qua terminal** — IDE hay báo lỗi type cũ (client thật nằm trong
`node_modules/.pnpm/@prisma+client@.../node_modules/.prisma/client/`, TS server đôi khi cache trễ
1 nhịp). Xem [docs/GOTCHAS.md](docs/GOTCHAS.md#2-prisma-7-ide-báo-lỗi-type-sau-khi-sửa-schemaprisma-dù-code-đúng).

## Kiến trúc nền — điểm cần nắm trước khi đụng vào code

**Luồng dữ liệu**: route (`app/**/route.ts`, Server Action) → **service** (`src/services/*.ts`,
nơi DUY NHẤT gọi Prisma) → Prisma. Route không bao giờ query database trực tiếp; thêm tính năng
là thêm method vào service, không phải viết logic trong route.

**Hai bề mặt, một tầng nghiệp vụ**: web (Server Action, cookie session) và REST API cho mobile
(`src/app/api/**`, Bearer token) đều gọi CHUNG service layer — không có nghiệp vụ nào chỉ tồn tại
ở một phía. `getApiSession()` đọc header `Authorization` trước, fallback cookie, nên cùng logic
phục vụ được cả hai.

**Kiểm quyền độc lập ở từng lớp**, không tin lớp nào là đủ (bảng chi tiết trong README):
Proxy (`src/proxy.ts`, chỉ chặn trang, KHÔNG chạy trên `/api`) → trang (`requireUser`/
`requirePermission`) → **Server Action/route handler tự kiểm quyền lại** — đây là lớp bắt buộc,
2 lớp trước chỉ là UX.

**RBAC lai**: danh mục quyền tồn tại nằm trong code (`src/lib/permissions.ts`, TypeScript bắt lỗi
gõ sai tên); việc GÁN quyền cho vai trò nằm trong database (`roles`/`permissions`/
`role_permissions`), sửa được lúc chạy không cần deploy.

## Đã có kể từ README (README hơi lùi so với code hiện tại)

README mô tả kiến trúc nền tảng chính xác, nhưng các phần sau được thêm sau và **chưa được cập
nhật vào README**:

- **`User` có thêm**: `status` (`ACTIVE`/`INACTIVE`/`BANNED`, khoá thủ công bởi admin — khác
  `lockedUntil`), `failedLoginAttempts` + `lockedUntil` (khoá tạm tự động sau N lần sai mật khẩu
  liên tiếp, xem `AuthService.validateCredentials`/`registerFailedAttempt` trong
  `src/services/auth.service.ts`), `deletedAt` (xoá mềm — **`userService.softDelete()`**, không
  phải `delete()`), `sessionsRevokedAt` (thu hồi TỨC THÌ mọi access token/cookie đã phát trước đó,
  so với `iat` trong `getSession`/`getApiSession` — đặt khi đổi mật khẩu/email, khoá/xoá, đăng xuất
  mọi thiết bị; `passwordChangedAt` giờ chỉ là sự kiện), `pendingEmail` (đổi email hai bước),
  `twoFactorSecret`/`twoFactorEnabledAt`/`twoFactorLastStep` (chống dùng lại mã TOTP).
- **Phiên mobile có trần tuyệt đối** `SESSION_ABSOLUTE_TTL_DAYS` (mặc định 90) tính từ lúc đăng nhập
  (`RefreshToken.sessionStartedAt`); refresh không gia hạn vượt trần. Email/username duy nhất
  KHÔNG phân biệt hoa thường (index trên `lower(...)`).
- **Mật khẩu băm bằng Argon2id** (`@node-rs/argon2`), KHÔNG phải bcrypt. bcryptjs đã bị gỡ hẳn.
  Mã ngắn (OTP, mã khôi phục) băm bằng `hashScopedToken(scope, token)` — SHA-256 có tiền tố phạm
  vi, ngăn mã của luồng này dùng được ở luồng kia.
- **Một người mang NHIỀU vai trò** (`userRoles`), không phải một. Quyền = HỢP quyền mọi vai trò. `roleKey` (số ít) đã thành `roleKeys` (mảng) ở mọi
  schema và endpoint.
- **`Role.level`** — bậc quyền lực, chặn leo thang đặc quyền: `assertCanActOn` từ chối khi mục
  tiêu có `level` ≥ `level` của người thao tác. Không có nó thì một ADMIN sửa/xoá được SUPER_ADMIN.
- **Đăng nhập OAuth** (Google/Github/Facebook/Apple) — tự viết bằng `fetch`/`jose`
  (`src/lib/oauth/*`, `src/services/oauth.service.ts`), **không dùng thư viện `arctic`** (đã bị
  tác giả deprecate, xem GOTCHAS #5). Route: `/api/v1/auth/oauth/[provider]/{start,callback}`.
- **API mới**: `PATCH /api/v1/users/[id]/status` (khoá/mở khoá), `POST /api/v1/users/[id]/unlock`
  (mở khoá sớm) — cả hai cần quyền `user:update`. Thêm `PATCH /api/v1/users/[id]` (sửa hồ sơ):
  chính mình cần `profile:update:own`, người khác cần `user:update`, **riêng `roleKeys` luôn đòi
  `user:update`** kể cả khi sửa chính mình — nếu không thì mọi user tự phong ADMIN được bằng một
  field trong body.
- **Quản trị vai trò** (`roleService`, `/roles`, `/api/v1/roles*`): ba bảng RBAC giờ có đường ghi
  từ ứng dụng, trước đây chỉ sửa được bằng SQL tay. Bốn quyền mới: `role:read/create/update/delete`
  — nhớ `pnpm db:seed` sau khi pull để đồng bộ danh mục quyền xuống database. Mọi đường ghi phân
  quyền BẮT BUỘC gọi `permissionService.invalidateUser(id)` (đổi vai trò của một người) hoặc
  `invalidateAll()` (sửa bảng quyền của vai trò).
- **Trang cho luồng email**: `/forgot-password`, `/reset-password`, `/verify-email`,
  `/confirm-email-change` (trong `(auth)/`). Link trong email trỏ tới đây; trước đó chỉ có REST API nên bấm link là 404.
  `/verify-email` cố ý xác thực khi BẤM NÚT chứ không khi mở trang — bộ quét link của Gmail sẽ
  đốt mất token dùng-một-lần trước khi người dùng kịp bấm.
- **Rate limit có store cắm được** (`src/lib/rate-limit.ts`): `REDIS_URL` → Redis, không có →
  RAM. Hàm đã thành **async**, nên `rateLimit()`/`resetRateLimit()`/`enforceRateLimit()` đều phải
  `await`. Redis chết thì fail-open (tạm cho qua), có chủ đích.
- **Route group `(admin)`**: `/users` và `/roles` nằm ở `src/app/(admin)/` (URL không đổi). Quy tắc
  đặt route group cho trang mới: chỉ tạo group khi có ranh giới quyền hạn thật + khả năng cần
  layout riêng — trang ai đăng nhập cũng xem được thì để thẳng ngoài `app/`, không group.
- **E2E Playwright** (`e2e/`): lớp duy nhất bắt được loại lỗi "form gửi tên trường khác với
  schema" — typecheck không thấy (`safeParse` nhận `unknown`), unit test không thấy (gọi thẳng
  service). Giữ bộ này HẸP, chỉ những luồng mà hỏng là dịch vụ chết.
- **Ngưỡng coverage theo vùng** (`vitest.config.ts`): `src/services/**` và `src/lib/api/**`. Ý
  nghĩa là "không được tụt" — đừng hạ ngưỡng cho test xanh.
- **`tsconfig.scripts.json`**: script Node ngoài Next (như `pnpm db:purge`) cần nó để stub
  `server-only`. Đừng đưa alias đó vào `tsconfig.json` gốc — làm vậy là gỡ chốt chặn cho cả app.
- **Giao diện đã chốt MỘT hệ: Shadcn-style trong `src/components/ui/`.** Trước đó dự án có hai hệ
  song song — class thủ công (`.btn`, `.input-field`) ở `globals.css` và component Tailwind ở
  `ui/`. Chính chỗ hai hệ chạm nhau đã đẻ ra hai bug thật: header trắng đè nền tối, và nút chữ
  chàm trên nền chàm. Nay `.btn*`/`.input-field` đã bị xoá khỏi `globals.css`; **nút và ô nhập
  luôn dùng `<Button>`/`<Input>`**. Class CSS chỉ còn giữ những thứ thuần trình bày, không có
  trạng thái: `.card`, `.badge`, `.alert`, `.container`, `.form-grid`.
- **`ui/` chỉ giữ component có nơi dùng thật.** Hiện có `button.tsx`, `input.tsx`, `dialog.tsx`; 6 file
  chưa ai dùng (avatar, badge, card, dialog, dropdown-menu, skeleton) đã bị xoá cùng 4 dependency
  chết. Cần lại thì `npx shadcn add <tên>` — nhanh hơn và chuẩn hơn bản tự viết để đó.
- **`(admin)/layout.tsx`** lo sidebar + `requireUser()` chung cho khu quản trị. ⚠️ Layout **không
  phải ranh giới bảo mật** — Server Action không đi qua nó. Mỗi trang vẫn tự `requirePermission`
  (mỗi trang cần quyền khác nhau), mỗi action vẫn tự kiểm quyền.
- **Hỏi lại / báo lỗi / nhập nhanh dùng `useDialog()`** (`src/components/ui/dialog.tsx`), không dùng
  `window.confirm/alert/prompt` — ESLint chặn.
- **`src/lib/cn.ts`** (đổi tên từ `utils.ts`) — chỉ chứa hàm `cn()`. Tên `utils` là bãi rác, đổi
  tên để không ai nhét hàm không liên quan vào.
- **Chưa có backup database tự động** — self-host Postgres qua Docker Compose, VPS mất là mất data.
  Xem [docs/disaster-recovery.md](docs/disaster-recovery.md).

## Hạ tầng đã có (thêm sau khi README được viết)

Các lớp dưới đây đều theo **cùng một khuôn**: một interface hẹp + bản mặc định cho dev, cắm nhà
cung cấp thật bằng một hàm `setX()` lúc khởi động. Giống hệt `src/lib/mailer.ts` — bộ khung cố ý
không chọn sẵn nhà cung cấp cho bạn.

| Lớp                      | File                                   | Mặc định khi chưa cấu hình                                 |
| ------------------------ | -------------------------------------- | ---------------------------------------------------------- |
| Kiểm quyền Server Action | `src/lib/define-action.ts`             | — (luôn bật)                                               |
| Cache                    | `src/lib/cache.ts`                     | RAM tiến trình                                             |
| Nhật ký thao tác         | `src/services/audit.service.ts`        | — (luôn ghi)                                               |
| Giám sát lỗi             | `src/lib/observability.ts`             | Không làm gì (log vẫn có)                                  |
| Lưu trữ file             | `src/lib/storage.ts` + `storage-s3.ts` | Có `S3_BUCKET` → S3 · không: dev ghi đĩa, prod **ném lỗi** |

Vài điểm dễ sai:

- **`defineAction` biến kiểm quyền thành ràng buộc KIỂU.** Mọi Server Action mới phải bọc bằng nó
  — không khai báo quyền là không biên dịch được. Đừng quay lại lối viết `if (!session) return`
  thủ công: quên một chỗ thì không có gì báo.
- **Email gửi THẲNG trong request** (`src/lib/emails.ts`, không hàng đợi) — lỗi SMTP bung ra
  ngay. Cần gửi hàng loạt/thử lại tự động thì đưa hàm `send()` trong file đó vào một hàng đợi: chỉ
  một chỗ phải đổi.
- **Link tuyệt đối (email, `redirect_uri` OAuth) dựng bằng `appUrl()`** trong `src/lib/env.ts`:
  `APP_URL`, lùi về `NEXT_PUBLIC_APP_URL`; thiếu cả hai thì NÉM LỖI (cố ý không đoán localhost).
  Phía máy chủ đọc qua `env`, đừng viết `process.env.NEXT_PUBLIC_*` — Next thay nó lúc build.
- **`logger.error()` tự đẩy sang `captureException`** — không cần rải `Sentry.captureException`
  khắp nơi, và cũng đừng làm vậy.
- **`assertUploadAllowed` đọc magic bytes, không tin `file.type`.** Với ảnh thì "không chứng minh
  được là ảnh" = từ chối (danh sách trắng). Với PDF/zip thì chưa kiểm được nội dung — phục vụ
  chúng từ tên miền khác kèm `Content-Disposition: attachment`.
- **Tệp tải lên** (`src/services/file.service.ts`, bảng `files`, trang `/files`): đi QUA máy chủ
  (`POST /files` multipart: ảnh 5MB, tài liệu 20MB, âm thanh 50MB). Mọi định dạng
  kiểm magic bytes (danh sách trắng — TXT/CSV cố ý không cho vì không kiểm được). Bảng nghiệp vụ
  trỏ tới bằng khoá ngoại (`UserProfile.avatarFileId`), KHÔNG lưu URL. Tệp mồ côi (không gắn,
  không `retained`) quá 24h bị `db:purge` xoá cả trên kho. Quyền: `file:upload` = tệp của mình,
  `file:manage` = mọi tệp. CSP tự mở origin bucket/CDN (`src/lib/storage-origin.ts`).
- **Audit log KHÔNG có khoá ngoại tới `users`** — nhật ký phải sống lâu hơn đối tượng nó ghi lại.
  `record()` nuốt mọi lỗi để không làm hỏng thao tác chính. Dự án bắt buộc phải ghi được nhật ký
  mới cho thao tác (ngân hàng, y tế) thì đổi nó thành ném lỗi và gọi trong cùng transaction — hiện
  chưa có hàm riêng cho việc đó.

- **`GET`/`DELETE /api/v1/auth/sessions[/id]`** — màn "thiết bị đang đăng nhập". Ràng buộc quyền
  sở hữu nằm TRONG câu truy vấn (`where: { id, userId }`), không phải một phép kiểm tra riêng —
  `id` đến từ URL nên người gọi tự đặt được. Trả 404 cho cả "không tồn tại" lẫn "của người khác".
  `TokenPair` có `sessionId` để client tự nhận ra phiên của mình. Đó là **`familyId`**, không phải
  id bản ghi token, nên nó **ổn định qua mọi lần refresh** — lưu một lần là đủ, và nó khớp với `id`
  mà `GET /auth/sessions` trả về.
- **`/users` phân trang theo SỐ TRANG** (`page`/`limit`), không phải cursor: màn quản trị cần nhảy
  tới "trang 7" và cần biết TỔNG số bản ghi — cursor không cho cả hai. `userService.list()` trả
  `{ items, meta }` trong MỘT lần gọi, nên không có chuyện đếm và lấy trang nhìn thấy hai trạng
  thái khác nhau của bảng.

## Xác thực hai lớp và các endpoint mới

- **2FA (TOTP)**: `src/services/two-factor.service.ts`. Bật là BA bước —
  `POST /auth/2fa/setup` (sinh QR, CHƯA bật) → người dùng quét → `POST /auth/2fa/enable` (mã đúng
  mới bật, trả mã khôi phục). Bước cuối chứng minh app xác thực đã lưu đúng bí mật; bật ngay từ
  bước 1 thì người quét hỏng bị khoá vĩnh viễn khỏi tài khoản của chính mình.
  Bí mật TOTP **mã hoá AES-256-GCM** bằng `ENCRYPTION_KEY` — thiếu khoá thì giao diện tự ẩn nút.
- **Vé (`src/lib/tickets.ts`)** — JWT ngắn hạn KHÔNG phải phiên, hiện chỉ có `2fa`.
  Mọi loại token ký bằng cùng `SESSION_SECRET`, nên chữ ký đúng không chứng
  minh được token dùng vào việc gì. `verifySession()` chỉ nhận `typ: "access"`, `verifyTicket()`
  chỉ nhận đúng loại vé được hỏi. Thiếu phép kiểm đó là 2FA bị bỏ qua sạch.
- **Trang `/security`** — người dùng tự bật/tắt 2FA. QR **vẽ trong trình duyệt**
  bằng `qrcode`, không gọi dịch vụ sinh QR nào: chuỗi `otpauth://` chứa chính bí mật TOTP.
- **`POST /auth/login` có HAI hình dạng response**: token, hoặc `{ twoFactorRequired, challengeToken }`.
  Khác hẳn nhau có chủ đích để client buộc phải rẽ nhánh tường minh.
- **Nhóm endpoint mới**: `/auth/2fa/*`, `/auth/change-email[/confirm]`,
  `DELETE /auth/sessions` (đăng xuất mọi thiết bị khác),
  `/auth/oauth/{providers,linked}` + `DELETE /auth/oauth/[provider]`,
  `/audit-logs`, `/permissions`, `/files`, `/users/[id]/roles`.

## Giao diện (sáng/tối + màu chủ đạo) và đa ngôn ngữ

Cùng mô hình với flutter_base2 (`ThemeNotifier`/`LocaleNotifier`, cùng mã màu `AppPalette`):
ba tuỳ chọn độc lập — chế độ `system`/`light`/`dark`, màu chủ đạo `indigo`/`sakura`/`emerald`/
`ocean`/`sunset`, ngôn ngữ `vi`/`en`. Đổi ở trang **`/settings`** (không cần đăng nhập, nút bánh
răng trên header).

- **Hai tầng lưu**: COOKIE (`theme_mode`, `theme_accent`, `app_locale` — trùng tên khoá Flutter) là
  thứ server đọc để render và là nơi lưu duy nhất khi chưa đăng nhập; TÀI KHOẢN
  (`User.locale`/`themeMode`/`accent`) là nguồn gốc khi đã đăng nhập — đổi ở máy này thì máy khác và
  app mobile theo (giống X/GitHub). `system` được đồng bộ nguyên là `system`, nên mỗi máy vẫn tự
  theo hệ điều hành của nó. Root layout đọc cookie
  (`getPreferences()` trong `src/lib/preferences.server.ts`) và gắn `data-theme`/`data-accent`/
  `lang` lên `<html>` ngay trong HTML server trả về → không nháy màu, không cần script inline
  (vốn phải gắn nonce CSP). Chưa có cookie ngôn ngữ thì theo `Accept-Language`, rồi mặc định `vi`.
- **Màu**: mỗi token khai báo MỘT lần bằng `light-dark(<sáng>, <tối>)` trong `globals.css`;
  `data-theme` chỉ đặt `color-scheme` (`system` = `light dark` → trình duyệt tự theo hệ điều
  hành). Màu chủ đạo theo `[data-accent=…]`. Component **chỉ dùng token**
  (`bg-brand text-on-brand`, `bg-surface`…), không viết mã màu. `--on-primary` cố ý khác Flutter: nền tối
  dùng chữ tối, vì màu chủ đạo bản tối là màu sáng — chữ trắng trên đó không đọc được.
  `dark:` của Tailwind đã được nối vào `data-theme` (`@custom-variant`), không theo OS nữa.
- **Ngôn ngữ**: `next-intl` ở chế độ KHÔNG định tuyến (URL không có `/en/`). Bản dịch
  `src/i18n/messages/{vi,en}/<namespace>.json`; `vi` là gốc, kiểu suy ra từ nó nên gõ sai khoá
  là lỗi biên dịch; `messages.test.ts` bắt `en` thiếu/thừa khoá. Thêm màu chủ đạo/ngôn ngữ:
  thêm vào `ACCENTS`/`LOCALES` trong `src/lib/preferences.ts` + khối CSS / cặp file dịch.
- **Lỗi nghiệp vụ mang KHOÁ DỊCH, không mang câu**: `DomainError`/`ApiError` nhận
  `msg("errors.<khoá>", {...})` (`src/i18n/translate.ts`); `.message` vẫn là tiếng Việt — CHỈ
  để log/test. Hiển thị thì dịch theo người xem: route handler đã tự làm trong `handleApiError`
  (cookie → `Accept-Language`, nên **luôn truyền `request`**); Server Action dùng
  `domainErrorState()`/`validationErrorState()` (`src/i18n/action-errors.ts`). Đừng trả
  `error.message` ra form. Service KHÔNG biết request — đó là lý do lỗi mang khoá.
- **Zod schema viết KHOÁ, không viết câu**: `.min(8, "passwordTooShort")` → tra
  `validation.passwordTooShort`, `minimum`/`maximum` của issue thành tham số ICU
  (`src/i18n/validation.ts`). Schema dùng chung web + API nên chỉ dịch được lúc có request.
- **Đồng bộ tài khoản ↔ trình duyệt** (cả ba tuỳ chọn, cùng một đường): ghi khi đổi ở `/settings`
  lúc đã đăng nhập (`savePreferencesAction`), qua `PATCH /api/v1/auth/me` (app mobile — chỉ gửi
  trường muốn đổi; `GET /auth/me` trả về để app áp sau khi đăng nhập), và `locale` lúc đăng ký.
  Đăng nhập web (`createSession` → `syncPreferencesOnSignIn`) hội tụ từng trường: tài khoản có giá
  trị → ghi đè cookie; chưa có → lưu giá trị trình duyệt đang dùng. Email gửi theo `User.locale`
  của NGƯỜI NHẬN (`src/lib/emails.ts`, chữ ở `emails.json`), không theo request. Mobile gửi
  `Accept-Language` để lỗi API đúng tiếng.
- Dịch ngoài React (service, email, script) dùng `getTranslator(locale)` từ `use-intl/core` — không
  kéo React vào chỗ không cần. Nhãn quyền dịch ở `permissions.json` (mô tả trong
  `permissions.ts` vẫn tiếng Việt vì còn dùng để seed). `global-error.tsx` nằm ngoài provider
  nên tự đọc cookie, chữ viết ngay trong file.

## OpenAPI: dùng `z.toJSONSchema()` của Zod 4, KHÔNG dùng zod-to-openapi

`src/lib/openapi/registry.ts` tự dựng tài liệu bằng API có sẵn của Zod 4. Đừng thêm lại
`@asteasolutions/zod-to-openapi`: thư viện đó vá `.openapi()` vào `ZodType.prototype` bằng một
module chỉ có side effect và đòi module ấy chạy TRƯỚC mọi schema — điều kiện Turbopack không giữ
khi gom bundle production. Hậu quả: `next dev` và `vitest` chạy đúng, `next build` đổ với
`t.openapi is not a function`, tức là chỉ hỏng ở bước cuối trước khi deploy.

`registry.test.ts` so khớp HAI CHIỀU giữa `src/app/api/v1/**/route.ts` và `document.paths` — thêm
endpoint mà quên khai báo là đỏ ngay, thay vì lộ ra ở SDK sinh tự động nhiều ngày sau.

## Tài liệu khác trong `docs/`

- ⚠️ **Cổng trong `docker-compose.yml` phải bind `127.0.0.1:`.** `ufw` KHÔNG chặn được cổng do
  Docker công bố (Docker ghi luật vào chuỗi DOCKER của iptables, đứng trước ufw), nên bỏ tiền
  tố loopback là Postgres nghe thẳng trên IP công khai — và `ufw deny 5432` không cứu được.
- [DEPLOY_VPS.md](docs/DEPLOY_VPS.md) — cách deploy DUY NHẤT: Docker Compose, **không gián đoạn**
  (`make docker-deploy` / `make docker-rollback`, `docker/deploy.sh`, theo khuôn của
  hotfarm365). PM2, systemd đã bị gỡ — đừng thêm lại. Riêng `docker-compose.dokploy.yml` GIỮ cho server test chạy Dokploy (tự build, Traefik của Dokploy thay Caddy, database ngoài, không có đổi container không gián đoạn). Điểm dễ sai:
  - Image build theo **mã commit** rồi gắn tag `current`; compose KHÔNG có `build:` (cố ý — mọi
    bản mới phải qua script: chạy thử → migrate → đổi container).
  - `web` KHÔNG được có `container_name` hay `ports`: lúc deploy chạy hai bản cùng lúc.
    Proxy Caddy là container (`docker/Caddyfile`), tìm chúng bằng `dynamic a` (hỏi DNS Docker 5
    giây/lần) — đổi sang upstream tĩnh `web:3000` là mất không gián đoạn, 502 mỗi lần deploy.
  - Migration chạy khi bản CŨ còn phục vụ → chỉ THÊM bảng/cột; xoá/đổi tên cột tách hai lần deploy.

- [GOTCHAS.md](docs/GOTCHAS.md) — bug/bẫy đã gặp thật + cách xử lý, đọc trước khi debug lỗi quen mặt.
- [disaster-recovery.md](docs/disaster-recovery.md) — khôi phục backup, rollback deploy, xoay vòng secret, mất VPS.

## Nguyên tắc khi thêm cấu trúc mới

Dự án này **cố tình tối giản** — không dựng sẵn thư mục/pattern cho nhu cầu chưa tồn tại
(`src/hooks/`, `src/types/`, `src/features/` đều đã bị từ chối vì lý do này). Trước khi tạo
component/hook/type/route-group mới, tự hỏi: đã có ≥2 nơi cần dùng thật chưa, hay đang tạo "để sau
dùng"? Nếu là vế sau, đợi tới khi có nhu cầu thật.
