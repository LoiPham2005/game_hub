# Bàn chơi, hình ảnh, âm thanh

Mục lục: [Khung component](#khung-component) · [Chọn cách vẽ](#chọn-cách-vẽ) · [Màu và CSS](#màu-và-css) ·
[Điện thoại](#điện-thoại) · [Hiệu ứng](#hiệu-ứng) · [Âm thanh](#âm-thanh) · [Tranh bìa](#tranh-bìa) · [3D](#3d)

## Khung component

Game nhỏ là một file `src/components/games/boards/<id>-board.tsx`; game lớn là thư mục `boards/<id>/` có CSS riêng.

```tsx
export function ExampleBoard({
  view,
  snapshot,
  you,
  active,
  onMove,
}: BoardProps<ExampleView, ExampleMove>) {
  const t = useTranslations("games.example");
  // ...
}
```

- `you` là ghế của mình, `null` là khán giả. **Khán giả phải xem được mọi thứ** mà không vỡ giao diện.
- `active`: đang tới lượt mình. Game chạy liên tục và theo chặng không dùng cờ này, tự tính từ `view`.
- `live`: khung hình 20 lần mỗi giây của game chạy liên tục. Đọc bằng `live.subscribe` và `live.latest()`.
- `seatName(snapshot, seat)` và `seatColor(seat)` có sẵn trong `boards/types.ts`. `PlayerBar` là dải tên cạnh bàn.
- Đặt `data-seat-anchor={seat}` lên chỗ đại diện mỗi người, để cà chua ném trúng đúng người đó.
- Bàn vẫn hiện sau khi ván xong (`snapshot.status === "finished"`), nên phải khoá thao tác và vẫn đẹp.
- Vào giữa ván hoặc F5: dựng thẳng trạng thái hiện tại, không chiếu lại hoạt cảnh cũ. Cách gọn: nhớ `moveCount`
  lúc bàn vừa hiện, chỉ gắn class hoạt cảnh khi số đó đã đổi. Nước có nhiều việc thì theo `tycoon/playback.ts`.
- Nước đi sai: phòng tự hiện thông báo theo mã lỗi. Tốt hơn nữa là chỉ cho bấm những thứ hợp lệ.

### Đồ dùng chung cho bàn chơi

Đều nằm trong `src/components/games/boards/`, xem trước khi tự viết:

- `board-banner.tsx`: chữ lớn bật giữa bàn ("Chiếu!", "Chặt heo!"). Khối cha phải `position: relative`; đổi `key` để diễn lại.
- `board-style.tsx`: `useBoardStyle` nhớ kiểu bàn người chơi thích, `StylePicker` là hàng ô màu để đổi.
- `duel.tsx`: khung cờ hai người có biên bản và xem lại từng nước. State giữ `moves` là dựng lại được cả ván.
- `colorcards/flight.tsx`: `flyIn` cho lá bài bay từ chỗ người đánh tới chỗ mới.
- `use-full-stage.ts`: bàn mở kín màn hình, điện thoại tự mở khi vào ván. `use-reached.ts`: chặng đã chạy qua mốc X ms chưa.
- `mute-button.tsx`: nút tắt mở tiếng đặt trong bàn, vì mở kín màn hình thì không thấy nút của phòng. Không làm giọng đọc.
- Tiếng khán đài `playSound("cheer" | "aww" | "ooh" | "applause")`: gọi `prepareCrowd()` lúc vào bàn; nền rì rầm dùng
  `createCrowdSound()`. Được điểm thì reo, mất điểm thì ồ tiếc.
- `festive.ts`: canvas cánh hoa rơi, xác pháo, pháo giấy.
- `stick-input.ts` + `touch-stick.tsx`: cần gạt và nút cho game điều khiển nhân vật, gộp bàn phím lẫn cảm ứng. Kế thừa
  `StickInput`, xem `football/controls.ts`. `isPresent` tự thôi gửi lệnh khi người chơi bỏ máy.
- `server-clock.ts`: đồng hồ của server suy từ các khung hình, cho game chạy liên tục.
- `three/`: `athlete.ts` (người có khớp, đổi dáng bằng `Pose`), `crowd.ts` (khán giả vẫy tay), `flag.ts`, `effects.ts`, `sky.ts`,
  `shapes.ts`, `kit.ts`. Người, khán đài, trời, hạt hiệu ứng đều có sẵn, đừng dựng lại.
- `win-confetti.tsx` (thư mục trên): pháo giấy khi thắng, thêm id vào `CONFETTI_GAMES` trong `game-room.tsx`.

## Chọn cách vẽ

| Cách             | Dùng khi                                            | Mẫu                                 |
| ---------------- | --------------------------------------------------- | ----------------------------------- |
| Nút HTML + SVG   | Bàn cờ, bài, ô; ít vật chuyển động                  | `caro-board`, `tienlen-table`       |
| SVG lớn + CSS    | Bàn nhiều hình trang trí                            | `ludo-board`, `tycoon`              |
| Canvas 2D        | Nhiều vật chạy liên tục nhìn từ trên hoặc ngang     | `bomber`                            |
| three.js (WebGL) | Cần chiều sâu thật: đua, bay, bắn góc nhìn sau lưng | `football`, `badminton`, `shootout` |

Chọn cách đơn giản nhất mà vẫn đẹp. Với canvas và 3D, tách `engine.ts` (vòng vẽ, không dính React) khỏi component
(khung, chữ, nút). Component chỉ render lại khi phần chữ thật sự đổi; số nhảy liên tục thì ghi thẳng vào DOM qua ref.

Đừng đặt hoạt cảnh vào nơi quyết định kết quả: server đã có kết quả, trình duyệt chỉ chiếu lại.

## Màu và CSS

- Màu người chơi: `--seat-0` … `--seat-11`, cố định mọi game. Người ta quen "mình màu đỏ".
- Màu giao diện chỉ dùng token (`bg-surface`, `text-muted`, `bg-brand`…), tự đúng ở cả nền sáng lẫn tối. Màu của
  cảnh vẽ trong bàn chơi thì tự do.
- Game lớn: `boards/<id>/<id>.css` với tiền tố hai chữ (`bm-`, `tc-`, `ww-`, `rc-`) để không đụng nhau. Game nhỏ
  thêm vào `src/app/games.css`.
- Nút và ô nhập ở phần giao diện chung dùng `<Button>`/`<Input>`. Nút nằm trong bàn chơi thì tự vẽ được.
- Kích thước bàn tính theo cả chiều cao màn hình (`dvh`), để không phải cuộn mới thấy hết bàn.
- Tránh kiểu thiết kế công nghiệp: mọi thứ là thẻ bo góc, chữ xám nhỏ, gradient tím. Mỗi game có một thế giới riêng:
  Ma Sói là làng đêm, Cờ Tỷ Phú là tỉnh thành Việt Nam.

## Điện thoại

- Thử ở 375 × 812 **và** xoay ngang 812 × 375.
- Vùng chạm tối thiểu khoảng 40px. Ô nhỏ hơn thì chạm lần một để ngắm, lần hai để đặt, như `caro-board`.
- Game chạy liên tục có nút trên màn hình, mẫu `touch-pad.tsx` của `bomber` và `racing`: dùng Pointer Events kèm
  `setPointerCapture`, `touch-action: none`, chặn menu giữ lâu. Phải bấm được hai ngón cùng lúc.
- Nhận biết bằng `matchMedia("(pointer: coarse)")`, không đoán theo chiều rộng.
- Cần cả màn hình thì phóng to bằng CSS `position: fixed` như `.rc-full`. iPhone không cho trang web xin toàn màn
  hình thật.
- Chữ trên hình phải đọc được khi ở ngoài nắng: viền hoặc nền mờ phía sau. Kiểm xem đồng hồ, nút, thông báo có đè lên
  nhau không, đây là lỗi gặp nhiều nhất.

## Hiệu ứng

Mỗi việc đáng nhớ cần đủ ba thứ: **thấy** (chuyển động), **nghe** (tiếng), **đọc** (dòng chữ ngắn nói ai làm gì ai).

- Lấy việc vừa xảy ra bằng cách so khung trước với khung sau (`eventsBetween` trong `racing/timeline.ts`) hoặc đọc
  `events` trong state. Mỗi việc chỉ phát đúng một lần, kể cả khi phòng gửi lại cùng `view`.
- Có đếm ngược mở đầu, khoảnh khắc cao trào, và cảnh người thắng ăn mừng trước khi hiện bảng kết quả (`settleMs`).
- Rung màn hình, tia lửa: vừa phải, và tắt khi `prefers-reduced-motion: reduce`: thêm class có hoạt
  cảnh vào khối đó ở cuối `games.css` hoặc cuối file CSS của game.
- Hoạt cảnh nước đi 0,2–1,5 giây. Dài hơn thì người chơi sốt ruột ở ván thứ ba.

## Âm thanh

`src/components/games/sound.ts` tổng hợp mọi tiếng bằng WebAudio. Gọi `playSound("coin")`; tiếng mới thì thêm vào
`NOTES` (nốt đơn) hoặc `EFFECTS` (nhiều lớp). Nút tắt tiếng đã được tôn trọng sẵn; tiếng chạy liên tục như máy xe thì
xem `createEngineSound`.

Phòng chỉ phát tiếng thắng, thua. **Mọi tiếng của nước đi do bàn chơi tự phát**, quên thì game câm. Dùng
`useCue(key, cue)` (`boards/use-cue.ts`): `cue` chạy mỗi khi `key` đổi và im lúc vừa vào phòng, nên F5 không kêu lại.

## Tranh bìa

Thêm vào `GAME_LOOKS` trong `game-art.tsx`: `color` (màu hộp), `edge` (đậm hơn), `ink` (chữ đọc được trên `color`),
`Art` (SVG khung 400 × 300).

- Phần chính nằm giữa ô 300 × 300, vì ảnh nhỏ bị cắt vuông.
- **Không dùng `<text>`** và giữ SVG đơn giản: tranh này còn được vẽ vào ảnh xem trước khi gửi link.
- Chọn màu khác hẳn các game đang có trên kệ. Nhìn tranh phải đoán được game gì.

## 3D

Mẫu ở `boards/racing/`. Những điều đã trả giá mới biết:

- Đồ dùng chung ở `boards/three/`: `shapes.ts` (dựng khối tô màu, gộp), `effects.ts` (khói, tia, hoa giấy), `sky.ts`, `kit.ts`
  (texture từ canvas, renderer, dọn bộ nhớ).
- Chỉ import `three` từ file nằm sau `dynamic(() => import(...))`, để trang khác không phải tải.
- Bọc lúc khởi tạo trong `try/catch`: trình duyệt không có WebGL thì hiện lời nhắn, đừng để trắng trang.
- Rời phòng phải dọn: huỷ `requestAnimationFrame`, `ResizeObserver`, geometry, material, texture, renderer.
- Giới hạn `pixelRatio` (điện thoại 1,75), tự hạ khi khung vẽ chậm. Cây cối, cọc tiêu dùng `InstancedMesh`.
- Gọi `renderer.compile` trước khi chơi, không thì khung đầu tiên có vật mới sẽ khựng.
- Vật chen giữa camera và người chơi thì làm mờ đi. Hai mặt phẳng trùng nhau sẽ nhấp nháy.
- Cảnh đêm hay bị tối quá trên điện thoại: tăng sáng hơn mức mắt mình thấy vừa trên màn hình máy tính.
