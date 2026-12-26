---
name: lam-game
description: Hướng dẫn làm việc trong dự án game_hub (Góc Chơi) - thêm game mới từ đầu tới cuối (luật, máy chơi, bàn chơi, hình ảnh, âm thanh, luật chơi hai ngôn ngữ, kiểm thử), sửa hoặc nâng cấp game đang có, và quy ước của cả dự án (phòng chơi, bạn bè, database, commit, deploy Dokploy). Dùng skill này mỗi khi người dùng nói "làm game", "thêm game", "viết game", "sửa game", "game này lỗi", "làm cho đẹp hơn", "máy đánh ngu quá", "thêm luật chơi", "thêm map/nhân vật/vật phẩm", hoặc yêu cầu bất cứ thay đổi nào trong repo game_hub, kể cả khi họ không nhắc tới skill.
---

# Làm game cho Góc Chơi

Góc Chơi là web chơi game nhiều người: người đấu người, đấu máy ba mức, hoặc trộn cả hai. Khung phòng chơi, mời
bạn, chat, ném cà chua, xếp hạng đã có sẵn và dùng chung. **Thêm game là viết luật và bàn chơi, không phải viết lại
phòng chơi.** Nếu thấy mình đang sửa `src/server/game-room.ts` để phục vụ riêng một game thì dừng lại xem khuôn đã
có chỗ cho việc đó chưa.

## Đọc gì, lúc nào

| Việc                                                        | Đọc                                                  |
| ----------------------------------------------------------- | ---------------------------------------------------- |
| Thêm game, sửa luật, sửa máy chơi                           | [references/khuon-game.md](references/khuon-game.md) |
| Vẽ bàn chơi, hiệu ứng, âm thanh, điện thoại, 3D             | [references/giao-dien.md](references/giao-dien.md)   |
| Viết test, chơi thử, xem đã xong chưa                       | [references/kiem-tra.md](references/kiem-tra.md)     |
| Việc ngoài game: bạn bè, tài khoản, API, DB, commit, deploy | [references/du-an.md](references/du-an.md)           |

`CLAUDE.md` và `README.md` ở gốc repo vẫn là nguồn chính về bảo mật, tài khoản và triển khai.

## Người dùng muốn gì

- Trả lời **tiếng Việt, ngắn, vào thẳng việc**. Có nhiều cách thì chọn một cách và nói vì sao, đừng bắt họ chọn.
- Họ hay viết vội, sai dấu. Đoán theo ngữ cảnh, chỉ hỏi lại khi hai cách hiểu dẫn tới hai game khác hẳn nhau.
- "Đẹp và hay" là yêu cầu thật. Bản chạy được nhưng trơ, không hiệu ứng, không tiếng, máy chơi ngớ ngẩn thì **chưa xong**.
- Người chơi phải hiểu game mà không cần hỏi: luật viết rõ, vai trò nào có khả năng gì thì ghi ra.
- **Không tự commit, không tự push.** Chỉ làm khi họ bảo; cách làm ở `references/du-an.md`.
- Nói thật: test đỏ thì nói đỏ, chưa thử trên điện thoại thật thì nói chưa thử.

## Quy ước viết code

- Tên hàm, biến, khoá, class CSS, tên file, tên test: **tiếng Anh**. Comment và chữ hiển thị: tiếng Việt.
- Comment chỉ để nói _vì sao_, không kể lại code đang làm gì.
- Không dựng sẵn cho tương lai. Chỉ tách hàm hoặc component dùng chung khi đã có hai nơi dùng thật.
- Không thêm thư viện nếu tự viết được gọn. Thư viện nặng chỉ được tải khi vào đúng phòng game đó.
- Hình, âm thanh, hoa văn **sinh bằng code** (SVG, canvas, three.js, WebAudio). Repo không có tệp ảnh hay nhạc cho
  game; nhờ vậy nhẹ, không dính bản quyền, và không vướng CSP.
- Next.js bản này khác bản quen thuộc: đọc `node_modules/next/dist/docs/` trước khi dùng API của Next.

## Quy trình thêm một game

### 1. Chốt thiết kế

Tự chốt rồi báo người dùng trong vài dòng, không cần chờ duyệt nếu họ đã bảo làm:

- Số người, độ dài ván (đẹp nhất là 2–15 phút), điều kiện thắng, có hoà không.
- Điều gì khiến người ta muốn chơi ván nữa: lật ngược thế cờ, phá nhau, may rủi vừa phải, người thua vẫn còn cửa.
- Có thông tin kín không (bài, vai trò, bộ bài úp).
- Điện thoại chơi bằng gì. Nghĩ ngay từ đầu, vì phần lớn người chơi mở link mời bằng điện thoại.
- Thuộc **kiểu nào**:

| Kiểu          | Khi nào                                     | Bài mẫu gần nhất                       |
| ------------- | ------------------------------------------- | -------------------------------------- |
| Lần lượt      | Từng người đi một nước                      | `caro` (nhỏ nhất), `tienlen`, `tycoon` |
| Theo chặng    | Cả bàn cùng quyết định rồi mới lật kết quả  | `werewolf`                             |
| Chạy liên tục | Di chuyển, né, đua, bắn theo thời gian thực | `bomber`, `brawl` (2D), `racing` (3D)  |

Đọc bài mẫu cùng kiểu trước khi viết. Bám theo nó nhanh và chắc hơn tự nghĩ cấu trúc mới.

### 2. Viết luật và máy chơi

`src/games/<id>/logic.ts` (luật thuần), `bot.ts` (máy), `game.ts` (ghép thành `GameDefinition`). Viết test song
song trong `src/games/<id>.test.ts`. Xong bước này game đã chơi được bằng test, chưa cần giao diện.

### 3. Khai báo game

Đủ các chỗ sau. Cột cuối cho biết quên thì có ai báo không:

| File                                                                                              | Thêm gì                                                                       | Quên thì                                |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------- |
| `src/games/catalog.ts`                                                                            | id trong `GAME_IDS`, mục trong `GAME_CATALOG`                                 | TypeScript báo                          |
| `src/games/registry.ts`                                                                           | `<id>: erase(<id>)`                                                           | TypeScript báo                          |
| `src/components/games/boards/index.tsx`                                                           | `erase(dynamic(() => import(...)))`                                           | TypeScript báo                          |
| `src/components/games/game-art.tsx`                                                               | mục `GAME_LOOKS`: màu và tranh bìa                                            | TypeScript báo                          |
| `src/i18n/messages/{vi,en}/games.json`                                                            | `names`, `taglines`, `rules`, `options`, nhóm chữ riêng `<id>`                | **Một phần không ai báo**               |
| `src/components/games/game-room.tsx`                                                              | `WIDE_BOARDS` nếu bàn cần rộng, `CONFETTI_GAMES` nếu muốn pháo giấy khi thắng | **Không ai báo**, bàn nhỏ hơn cần thiết |
| `MoveErrorCode` (`types.ts`) + `MOVE_ERRORS` (`game-room.tsx`) + `moveErrors` trong hai file dịch | chỉ khi có mã lỗi mới                                                         | **`MOVE_ERRORS` không ai báo**          |

Trang chủ, sảnh, phòng, lịch sử, xếp hạng, API và ảnh xem trước link tự nhận game mới. **Không cần migration**:
bảng ván đấu lưu `gameId` dạng chuỗi.

### 4. Làm bàn chơi

Theo `references/giao-dien.md`. Ưu tiên theo thứ tự: chơi được bằng chuột và ngón tay → nhìn là biết tới lượt ai và
làm được gì → hiệu ứng và tiếng cho từng việc đáng chú ý → trau chuốt.

### 5. Chơi thử thật

Mở trình duyệt chơi hết ít nhất một ván với máy ở cỡ máy tính và cỡ điện thoại, **chụp màn hình rồi nhìn lại bằng
mắt**. Test xanh không nói được chữ bị che, màu chìm hay ván quá dài. Chỗ nào thấy xấu hoặc khó hiểu thì sửa rồi
chụp lại. Cách làm và danh sách kiểm ở `references/kiem-tra.md`.

### 6. Cập nhật tài liệu

- `README.md`: thêm tên game vào danh sách đầu file, và một đoạn ngắn ở "Kiến trúc game" nếu game có điều người sửa
  sau dễ làm hỏng.
- `CLAUDE.md`: thêm tên vào dòng giới thiệu.
- Skill này: chỉ sửa khi khuôn chung đổi hoặc học được bẫy mới.

### 7. Báo lại

Vài dòng: game có gì, chơi thế nào, đã kiểm gì, chưa kiểm gì, deploy lại những service nào.

## Những lỗi đã từng mắc

- **Lộ bí mật.** `viewFor` là ranh giới duy nhất. Thêm trường vào state thì hỏi ngay: người khác có được thấy không?
- **Sửa state tại chỗ.** Phòng gửi state sang worker và so trước–sau; phải trả về object mới.
- **State không phải JSON.** `Infinity`, `NaN`, `Map`, `Date`, `undefined` trong mảng đều hỏng khi gửi đi.
- **Máy chơi gian.** Game có bí mật thì đưa cho máy `viewFor(state, seat)`, không đưa state gốc.
- **Hoạt cảnh lệch đồng hồ.** Nước đi cần thời gian chiếu thì khai báo `settleMs`, nếu không lượt sau bị trừ giờ oan.
- **Tính lại vật lý ra khác nhau.** Hàm chạy ở cả server lẫn trình duyệt phải là một hàm chung. Game đòi khớp tuyệt
  đối thì chỉ dùng `+ - * /` và `Math.sqrt`; `Math.sin` có thể lệch giữa các máy.
- **Render React 20 lần mỗi giây.** Game chạy liên tục nhận hình qua `live`, sửa thẳng canvas hoặc DOM.
- **Phím cách bấm nhầm nút, mũi tên cuộn trang, gõ chat làm xe chạy.** Xem `boards/racing/controls.ts`.
- **Gọi Prisma trong route hoặc component.** ESLint chặn; mọi truy vấn nằm ở `src/services/`.
- **Dùng `window.confirm/alert`.** Dùng `useDialog()`.
