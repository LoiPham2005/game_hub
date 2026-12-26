# Bản đồ dự án

Mục lục: [Hai tiến trình](#hai-tiến-trình) · [Tìm code ở đâu](#tìm-code-ở-đâu) · [Thêm tính năng](#thêm-tính-năng-không-phải-game) ·
[Database](#database) · [Commit và push](#commit-và-push) · [Deploy](#deploy) · [Lỗi hay gặp](#lỗi-hay-gặp-khi-chạy-thật)

## Hai tiến trình

```
Trình duyệt ──HTTP──> web (Next.js, 3000)       sảnh, đăng nhập, xếp hạng, REST; ký vé vào phòng
     └─────WebSocket─> game (Colyseus, 2567)    giữ ván trong RAM, kiểm luật, chạy máy, ghi kết quả
```

- Vào phòng bằng **vé**: web ký, game server kiểm, cùng `SESSION_SECRET`. Khách cũng có vé, không cần tài khoản.
- Web gọi game server qua `src/services/game-server.service.ts` (tạo phòng, liệt kê phòng, mời bạn).
- Game server chỉ chạy **một bản**. Khởi động lại là mất các ván đang chơi.

## Tìm code ở đâu

| Phần                                        | Chỗ                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| Luật và máy chơi                            | `src/games/<id>/`                                                        |
| Phòng chơi, ghế, giờ, máy cầm hộ            | `src/server/game-room.ts`                                                |
| Ai đang online, lời mời tức thì             | `src/server/presence-room.ts`, `components/friends/social-provider.tsx`  |
| Định dạng tin nhắn hai bên                  | `src/games/protocol.ts`                                                  |
| Trang chủ, sảnh, phòng                      | `src/app/page.tsx`, `src/app/games/[gameId]/`, `src/app/rooms/[roomId]/` |
| Màn phòng, chat, ghế, mời, QR, ném đồ, luật | `src/components/games/`                                                  |
| Bạn bè                                      | `src/components/friends/`, `src/services/friend.service.ts`              |
| Lưu ván, Elo, lịch sử, xếp hạng             | `src/services/match.service.ts`, `src/lib/elo.ts`                        |
| Ảnh đại diện con giáp                       | `src/lib/avatars.ts`, `src/components/avatar.tsx`                        |
| Ảnh xem trước khi gửi link                  | `src/components/games/share-image.tsx`                                   |
| Chữ hai ngôn ngữ                            | `src/i18n/messages/{vi,en}/*.json`                                       |
| Bảng màu, sáng/tối                          | `src/app/globals.css`, phần game ở `src/app/games.css`                   |

Chỉ ván mà **mọi ghế đều là tài khoản** mới tính Elo. Có khách hoặc máy thì chỉ lưu lịch sử; toàn khách và máy thì
không lưu.

## Thêm tính năng không phải game

- Luồng: route hoặc Server Action → `src/services/*.ts` → Prisma. Route không gọi Prisma trực tiếp.
- Tính năng mới có cả REST ở `/api/v1` lẫn khai báo OpenAPI (`docs/OPENAPI.md`), không chỉ có trên web. Test
  `registry.test.ts` đỏ nếu quên khai báo.
- Response: `{ data, meta }` khi được, `{ error: { code, message, fields, requestId } }` khi lỗi, kèm mã HTTP đúng.
  Không dùng `success`/`message` ở ngoài.
- Server Action bọc bằng `defineAction` và khai báo quyền. Schema đầu vào ở `src/schemas/`.
- Lỗi nghiệp vụ mang khoá dịch, không mang câu chữ. Chi tiết trong `CLAUDE.md`.

## Database

- Thêm bảng hoặc cột: sửa `prisma/schema.prisma` → `pnpm db:migrate:create` → **xoá các dòng `DROP INDEX …_trgm_idx`**
  Prisma tự chèn → `pnpm db:migrate` → `pnpm db:generate`.
- Migration chạy khi bản cũ còn phục vụ, nên chỉ thêm. Xoá hoặc đổi tên cột tách thành hai lần deploy.
- `pnpm db:reset` xoá sạch dữ liệu: không chạy khi chưa hỏi. Trước lệnh `db:*` nào cũng xem `DATABASE_URL` trỏ đâu.

## Commit và push

**Chỉ khi người dùng bảo.** Quy trình họ đang dùng: commit và push ở nhánh `develop`, sau đó mới gộp thẳng
(fast-forward) sang `main`. Bảo "commit và push" thì làm tới `develop`, rồi hỏi một câu có gộp sang `main` không.

- Trước khi commit: `pnpm check` xanh, xem `git status`, không có file tạm, không có `.env`.
- Tiêu đề tiếng Anh dạng `feat: …`, `fix: …`, thân bài là vài gạch đầu dòng nói phần chính.

## Deploy

Trang thật chạy trên Dokploy bằng `docker-compose.dokploy.yml`. Sửa gì thì deploy cái đó:

| Sửa                                                         | Deploy lại      |
| ----------------------------------------------------------- | --------------- |
| Chỉ giao diện, chữ, trang web                               | `web`           |
| `src/games/**` (luật, máy, danh sách game), `src/server/**` | `web` và `game` |
| Có migration                                                | tất cả          |

**Thêm game mới luôn phải lên cả hai.** Chỉ lên `web` thì sảnh có game mới nhưng tạo phòng bị lỗi. Deploy bằng Dokploy
dựng lại `game`, nên các ván đang chơi bị huỷ; chọn lúc vắng người.

Trên Dokploy có hai mục Domains cùng một tên miền: `/` vào `web` cổng 3000, và `/gs` vào `game` cổng 2567 có bật Strip
Path. Biến `GAME_SERVER_PUBLIC_URL` là `https://<tên miền>/gs`. Hướng dẫn VPS riêng ở `docs/DEPLOY_VPS.md`.

## Lỗi hay gặp khi chạy thật

| Triệu chứng                           | Xem                                                                          |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| Vào phòng cứ "đang kết nối"           | Mục Domains `/gs`, Strip Path, HTTPS, và `GAME_SERVER_PUBLIC_URL`            |
| Tạo phòng game mới bị lỗi             | `game` còn bản cũ, deploy lại                                                |
| Vào phòng bị từ chối vé               | `SESSION_SECRET` của `web` và `game` khác nhau                               |
| Đăng ký tài khoản lỗi                 | Service `seed` chưa chạy, thiếu bảng vai trò                                 |
| Chạy `dev` được, bản thật trắng trang | CSP chặn tài nguyên ngoài, hoặc lỗi chỉ có ở bản build. Chạy `pnpm test:e2e` |

Lỗi khác xem `docs/GOTCHAS.md`. Gặp bẫy mới mất nhiều thời gian thì ghi thêm vào đó.
