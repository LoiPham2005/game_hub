# Khuôn của một game

Nguồn chính xác nhất là `src/games/types.ts` (ngắn, có chú thích). File này nói cách dùng.

Mục lục: [Nguyên tắc](#nguyên-tắc) · [Game lần lượt](#game-lần-lượt) · [Theo chặng](#game-theo-chặng) ·
[Chạy liên tục](#game-chạy-liên-tục) · [Máy chơi](#máy-chơi) · [Phòng chơi lo sẵn gì](#phòng-chơi-lo-sẵn-gì) ·
[Khai báo và chữ](#khai-báo-và-chữ)

## Nguyên tắc

- `src/games/**` là hàm thuần: không React, không Colyseus, không Node, không đọc đồng hồ, không `Math.random()`.
  Cần ngẫu nhiên thì dùng `rng` được truyền vào; `rng.ts` có sẵn `randomInt`, `shuffle`, và `seededRng` cho test.
- Client và server dùng chung luật. Client dùng để báo nước sai cho nhanh, **server luôn kiểm lại**.
- Ghế đánh số từ 0. `startSeat` là người đi trước, phòng tự xoay vòng qua từng ván; đừng luôn cho ghế 0 đi trước.
- Nước đi trái luật thì `throw new IllegalMoveError("<mã>")`. Ném lỗi khác là lỗi lập trình.
- `moveSchema` (Zod) chặn dữ liệu bậy từ trình duyệt: số nguyên, khoảng cho phép, độ dài mảng tối đa.
- `optionsSchema.parse({})` phải ra đủ giá trị mặc định, trùng `defaultValue` trong catalog (có test).

## Game lần lượt

```ts
// src/games/<id>/game.ts
const optionsSchema = z.object({ size: z.enum(["small", "large"]).default("small") });
const moveSchema = z.object({
  cell: z
    .number()
    .int()
    .min(0)
    .max(CELL_COUNT - 1),
});

export type ExampleMove = z.infer<typeof moveSchema>;
export type ExampleView = Omit<ExampleState, "deck">;

export const example: GameDefinition<
  ExampleState,
  ExampleMove,
  ExampleView,
  z.infer<typeof optionsSchema>
> = {
  id: "example",
  minPlayers: 2,
  maxPlayers: 4,
  turnSeconds: 20,
  optionsSchema,
  moveSchema,

  createState: ({ playerCount, options, startSeat, rng }) =>
    createExampleState(playerCount, options.size, startSeat, rng),
  currentSeat: (state) => (state.finished ? null : state.turn),
  applyMove(state, seat, move) {
    if (example.currentSeat(state) !== seat) throw new IllegalMoveError("notYourTurn");
    return playMove(state, seat, move);
  },
  viewFor: ({ deck: _deck, ...view }) => view,
  chooseMove: ({ state, seat, level, rng }) => chooseExampleMove(state, seat, level, rng),
  result: (state) => (state.finished ? { places: placesOf(state) } : null),
};
```

- `result().places` là hạng theo ghế, bắt đầu từ 1. Bằng nhau thì cùng hạng, hoà là tất cả bằng 1. Luôn phải có hạng 1.
- Ván phải **chắc chắn kết thúc**: có trần số vòng hoặc luật hoà. Test chung cho máy đấu nhau tối đa 5.000 nước.
- `settleMs(state)`: số ms trình duyệt cần để chiếu xong nước vừa đi. Giờ lượt sau và kết quả ván chờ hết quãng này.
- Một nước gây ra nhiều việc (đổ xúc xắc → đi → trả tiền → phá sản): ghi vào `state.events` theo thứ tự, trình duyệt
  chiếu lại từng việc. Mẫu: `tycoon/timeline.ts` giữ thời lượng cho cả hai bên, `boards/tycoon/playback.ts` chiếu.
- `isOut(state, seat)`: đã bị loại, rời phòng không tính bỏ cuộc. `stop(state)`: chốt ván khi không còn người thật.

## Game theo chặng

Khai báo `phase` và `endPhase`, `currentSeat: () => null`. Mẫu: `werewolf/game.ts`.

- `phase(state)` trả `{ id, durationMs, minMs, pending, optional }`. `id` đổi mỗi chặng. `pending` là các ghế còn việc.
- `applyMove` chỉ ghi nhận việc của một người. Chuyển chặng là việc của `endPhase`, phòng gọi khi hết giờ hoặc mọi
  người xong và đã qua `minMs`.
- Đừng để lộ ai đã hành động nếu điều đó tiết lộ vai. `minMs` cũng là để chặng không kết thúc sớm làm lộ thông tin.
- `isOpen: true` khi nhiều người cùng đi một lúc và nước gửi trễ vẫn có nghĩa: phòng nhận cả nước mang `ply` cũ, nên
  `applyMove` phải tự từ chối nước không còn hợp lệ. Mẫu: `loto/game.ts`, `baucua/game.ts`.
- `chatRule(state, seat)` quyết định ai nghe được ai; trả `null` là phải im.

## Game chạy liên tục

Khai báo `realtime`, `turnSeconds: 0`, `currentSeat: () => null`. Mẫu: `bomber/game.ts`, `racing/game.ts`.

- `tickMs` là 50 (20 nhịp mỗi giây). `tick(state, rng)` tính một nhịp và trả state mới.
- `applyMove` **chỉ xếp lệnh vào hàng chờ** của ghế đó, giới hạn độ dài hàng. Nhịp sau mới chạy.
- Mỗi lệnh có `seq` tăng dần; state giữ `ack` là lệnh cuối đã chạy, để trình duyệt biết còn lệnh nào đang bay trên
  đường truyền. Lệnh đến dồn thì chạy bù có hạn mức, đừng để ai gửi nhanh mà đi nhanh hơn đồng hồ.
- Phòng ngắt kết nối nào gửi quá 60 tin mỗi giây. Gửi một lệnh mỗi nhịp, đừng gửi theo từng khung vẽ.
- `viewFor` bỏ hàng chờ ra ngoài và phải **nhẹ**, vì gửi cho cả phòng 20 lần mỗi giây. Mặc định cả
  phòng nhận chung một khung `viewFor(state, null)`. Có điều phải giấu thì khai báo `hasSecrets: true`, phòng gửi mỗi ghế
  một khung `viewFor(state, seat)`. Mẫu: `claypot/game.ts`.
- `idleSeats(state)` là các ghế cần lệnh mới; ghế do máy giữ thì phòng gọi `chooseMove`. Trả rỗng lúc đếm ngược và
  sau khi ván xong.
- `hurry(state)`: người thật bị loại hết thì kết thúc nhanh.
- 15 giây không có lệnh nào từ một người thì máy cầm hộ. Vì vậy trình duyệt **đừng gửi lệnh rỗng mãi** khi người chơi
  đã bỏ máy đó, nếu không phòng sẽ tưởng họ vẫn đang chơi.
- Ghế nào lúc này được phép ngồi im thì trả `true` ở `isResting(state, seat)`, đồng hồ 15 giây của ghế đó đứng lại, không
  đếm lại từ đầu. Phía trình duyệt gọi `input.rest()` cho khớp, đừng `touch()`, nhất là game có pha ngắn như cầu lông.
- Rớt mạng thì máy cầm hộ ngay. Thử tình huống này.
- Đếm ngược bằng nhịp âm (`tick < 0`), khỏi cần đồng hồ riêng.

Trình duyệt làm mượt bằng hai việc, mẫu ở `boards/racing/predictor.ts`:

1. **Nhân vật của mình** chạy ngay khi bấm, bằng đúng hàm tính của server. Khung hình về thì lấy trạng thái server rồi
   chạy lại các lệnh chưa được `ack`; phần lệch tan dần chứ không giật.
2. **Người khác** được vẽ ở chỗ họ đang tới (đoán theo vận tốc), hoặc nội suy giữa hai khung như `bomber`.

## Máy chơi

- Ba mức phải khác nhau thật, và có test mức khó thắng mức dễ. Cách làm "dễ" tốt nhất là máy thỉnh thoảng bỏ sót hoặc
  phản ứng chậm, không phải đi ngẫu nhiên hoàn toàn.
- Máy luôn trả nước hợp lệ. Có test chung kiểm mọi game.
- Game lần lượt và theo chặng: mức `hard` chạy ở worker, trần 8 giây, nên nhắm **dưới một giây**. `easy` và `medium`
  chạy trên luồng chính, phải xong trong vài mili giây.
- Game chạy liên tục: **mọi mức chạy trên luồng chính ở mỗi nhịp**, nên từng quyết định phải rất nhẹ.
- Cờ có quân di chuyển và ăn nhau (kiểu cờ vua, cờ tướng, cờ đam): dùng lại `src/games/board-search.ts`, chỉ viết
  `position.ts` theo `chess/position.ts`. Nước đi là một số khác 0, vì 0 nghĩa là "không có nước".
- Cờ đặt quân (caro, thả bốn, lật quân): tự viết bộ tìm nước nhỏ, xem `caro/bot.ts`. Bộ tìm nước chung xoay quanh
  chiếu tướng nên ép vào còn dài hơn.
- Khi người thật rời máy, chính `chooseMove` mức `medium` cầm hộ họ.

## Phòng chơi lo sẵn gì

Đừng viết lại những thứ này trong game: ghế, chủ phòng, sẵn sàng, ghép nhanh, máy ngồi thay, giờ mỗi lượt, đánh hộ khi
hết giờ, nối lại trong 60 giây, bỏ cuộc, khán giả, chat, ném đồ và làm mặt, tỉ số phòng, đấu lại, lưu kết quả, Elo.

Phòng gửi hai loại tin: `room` (toàn bộ `RoomSnapshot`, mỗi khi có gì đổi) và `frame` (chỉ `view`, mỗi nhịp của game
chạy liên tục). Định nghĩa ở `src/games/protocol.ts`.

`move` gửi kèm `ply`; server bỏ nước gửi trễ của lượt trước. `onMove` của bàn chơi đã lo việc đó.

## Khai báo và chữ

Mục trong `GAME_CATALOG`:

- `defaultPlayers`: số người chọn sẵn ở sảnh, không ghi thì lấy tối đa.
- `ownSeats: true`: bàn tự vẽ người chơi, phòng ẩn danh sách ghế lúc đang chơi.
- `party: true`: thắng thua theo phe.
- `coopWhen: { key, value }`: chọn đúng giá trị đó thì cả phòng cùng phe. Trả `places` toàn 1 là cùng thắng, toàn 2 là
  cùng thua; phòng lo chữ kết quả, tỉ số, người bỏ cuộc và không tính Elo. Mẫu: `tanks`, chế độ `defend`.
- `minutes`: cho máy đấu nhau để lấy số nước trung vị, nhân với (giây người nghĩ mỗi nước + `settleMs`). Người nghĩ
  khoảng 3–5 giây ở game nhanh, 10–15 giây ở cờ. Game chạy liên tục thì lấy số nhịp × 50 ms.
- `options`: không có tuỳ chọn thì để `[]` và `optionsSchema` là `z.object({})`. Chỉ thêm tuỳ chọn thật sự đổi cách chơi (bản đồ, độ dài ván).

Trong `src/i18n/messages/{vi,en}/games.json`:

- `names.<id>`, `taglines.<id>`: tên và một câu gợi thèm chơi.
- `rules.<id>`: các khoá `"1"`, `"2"`…; mỗi dòng một ý. Phải có: cách thắng, cách bấm trên máy tính **và** điện thoại,
  mọi vật phẩm hoặc vai trò làm được gì, chuyện gì xảy ra khi rời máy.
- `options.<key>.label` và `options.<key>.<value>`: nhãn tuỳ chọn. **Thiếu không ai báo**, phải mở sảnh nhìn.
- Nhóm `<id>`: chữ riêng của bàn chơi, đọc bằng `useTranslations("games.<id>")`.

`vi` là bản gốc, `en` phải đủ đúng các khoá đó (`messages.test.ts` kiểm).
