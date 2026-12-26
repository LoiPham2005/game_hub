# Kiểm tra trước khi nói "xong"

## Chạy dự án

```bash
docker compose up -d postgres   # lần đầu: cp .env.example .env rồi điền giá trị
pnpm install
pnpm db:migrate && pnpm db:seed # lần đầu
pnpm dev                        # web :3000 và game server :2567
```

Trước khi bật, xem cổng 3000 và 2567 đã có ai dùng chưa: có thể người dùng đang chạy sẵn, đừng tắt của họ. Chỉ tắt
thứ mình bật. Máy Mac của người dùng chạy Docker bằng `colima`.

Không in, không commit nội dung `.env`.

## Test

Chạy đúng phần liên quan trong lúc làm, chạy hết một lần lúc cuối:

```bash
pnpm test src/games/<id>.test.ts     # không chèn `--`, nếu không sẽ chạy cả bộ
pnpm test src/games/games.test.ts    # test chung, tự gồm game mới
pnpm check                           # kiểu, eslint, prettier, toàn bộ test
```

`games.test.ts` tự kiểm mọi game: catalog khớp định nghĩa, máy đấu nhau luôn đi nước hợp lệ và ván luôn kết thúc,
state không bị sửa tại chỗ. Ngoài ra game mới cần:

| File                           | Kiểm gì                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `src/games/<id>.test.ts`       | Từng luật khó, thắng, hoà, trường hợp biên; máy khó hơn thì thắng nhiều hơn; độ dài ván hợp lý |
| `src/server/game-room.test.ts` | Một ca trong phòng thật nếu game có bí mật, có chặng, hoặc chạy liên tục                       |
| `e2e/play.spec.ts`             | Một ca: khách vào chơi với máy, làm một việc, thấy máy đáp lại                                 |

- Mẫu test luật: `bomber.test.ts`, `tycoon.test.ts`. Test của caro, cá ngựa, tiến lên nằm chung trong `games.test.ts`,
  cờ vua và cờ tướng trong `board-games.test.ts`; game mới thì có file riêng.
- Game có bí mật **phải** có test rằng thứ kín không xuống trình duyệt, cả với người chơi khác lẫn khán giả.
- Dùng `seededRng(<số>)` để kết quả lặp lại được. Không dùng `Math.random()` trong test.
- Tên test bằng tiếng Anh. Riêng các ca trong `e2e/play.spec.ts` đang viết tiếng Việt thì giữ cho đồng bộ.

`pnpm test:e2e` tự build rồi chạy bản production ở cổng 3100, cần database đã seed. Nó bắt được lỗi CSP mà `pnpm dev`
không thấy. **`pnpm build` ghi vào `.next`**, nên đừng chạy khi `pnpm dev` đang mở trong cùng thư mục; tắt bản dev của
mình trước, hoặc build trong một bản sao.

## Cân bằng game

Viết script nhỏ cho máy đấu nhau vài trăm ván (để ở thư mục tạm, xong thì xoá) rồi đọc số:

- Độ dài ván trung vị và ván dài nhất.
- Tỉ lệ thắng theo ghế. Đi trước mà thắng quá 60% thì chỉnh luật.
- Tỉ lệ thắng theo mức máy.
- Vật phẩm hay ô nào mạnh vượt trội, hoặc không ai dùng.

## Chơi thử bằng trình duyệt

Mở bằng công cụ trình duyệt đang có (hoặc viết script Playwright tạm), chơi thật và **nhìn ảnh chụp**:

- [ ] Máy tính: chơi hết một ván với máy, không lỗi nào trong console.
- [ ] Điện thoại 375 × 812, và xoay ngang: mọi nút bấm được, không chữ nào đè chữ nào, không tràn ngang.
- [ ] Nền sáng và nền tối.
- [ ] Đủ người tối đa và ít người nhất.
- [ ] Tiếng Anh: chữ dài hơn có vỡ khung không.
- [ ] F5 giữa ván: vào lại đúng ghế, đúng trạng thái.
- [ ] Mở cửa sổ ẩn danh làm khán giả: xem được, không thấy bí mật.
- [ ] Để yên không chơi: máy cầm hộ, bấm lại thì mình chơi tiếp.
- [ ] Mỗi tuỳ chọn ở sảnh có nhãn đúng. Nhãn hiện ra dạng `games.options.x.y` là thiếu bản dịch.
- [ ] Tranh bìa ở trang chủ, và ảnh nhỏ cạnh tên game trong phòng.
- [ ] Đọc luật như người chưa biết game: có hiểu cách thắng và cách bấm không?
- [ ] Game chạy liên tục: 60 khung hình mỗi giây, thử thêm với CPU chậm 4 lần.

Giả lập điện thoại vẫn dùng card đồ hoạ của máy tính, nên nói rõ với người dùng là chưa thử trên máy thật.

## Dọn dẹp

Xoá trang thử, script tạm, ảnh chụp. Tắt server mình bật, hoặc nói rõ là đang để chạy. `git status` chỉ còn đúng những
file thuộc về game.
