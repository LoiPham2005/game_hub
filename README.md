# Góc Chơi (game_hub)

Web chơi game nhiều người: **caro**, **cờ vua**, **cờ tướng**, **bida 8 bi** (2 người), **cờ cá ngựa**,
**tiến lên miền Nam**, **đặt bom**, **cờ tỷ phú**, **bắn tọa độ** (2–4 người),
**đua xe**, **bài màu** (2–6 người), **rắn săn mồi**, **bầu cua** (2–8 người), **lô tô** (2–12 người), **đập niêu đất** (2–8 người), **đá bóng** (2–8 người), **cầu lông** (2–4 người), **đấu súng** (2–8 người), **xe tăng** (2–8 người), **trốn tìm biến hình 3D** (2–12 người), **sinh tồn zombie** (1–8 người), **câu cá tranh tài**, **bắn cung 3D** (2–4 người), **xếp gạch đối kháng**, **đối kháng** (2 người) và **ma sói** (5–12 người).
Chơi với người, với máy ba mức, hoặc trộn cả hai trong một phòng. Khách vào chơi không cần tài
khoản; ván giữa các tài khoản đã đăng nhập thì tính điểm xếp hạng.

**Ngăn xếp:** Next.js 16 · Colyseus 0.18 (game server) · React 19 · TypeScript (strict) · Prisma 7 · Zod 4 ·
jose (JWT session) · Tailwind CSS 4 · Vitest 4 · pnpm 10 · Node 24 · Docker

---

## Khởi chạy lần đầu

```bash
pnpm install                       # cài dependencies (corepack tự dùng đúng pnpm)
cp .env.example .env               # rồi mở .env điền giá trị

# Sinh khoá ký session và dán vào SESSION_SECRET
openssl rand -base64 48

docker compose up -d postgres      # hoặc trỏ DATABASE_URL tới Postgres sẵn có
pnpm db:migrate                    # tạo bảng
pnpm db:seed                   # nạp dữ liệu mẫu
pnpm dev                           # web http://localhost:3000 + game server :2567
```

Tài khoản sau khi `db:seed`:

| Email                                                                          | Vai trò                        | Mật khẩu         |
| ------------------------------------------------------------------------------ | ------------------------------ | ---------------- |
| `ADMIN_EMAIL` trong `.env`                                                     | SUPER_ADMIN                    | `ADMIN_PASSWORD` |
| `admin@dev.local` / `manager@dev.local` / `staff@dev.local` / `user@dev.local` | ADMIN / MANAGER / STAFF / USER | `matkhau123`     |

Tài khoản `*@dev.local` không được tạo khi `NODE_ENV=production`. E2E đăng nhập bằng chúng.

---

## Cấu trúc

```
game_hub/
├── prisma.config.ts           # Cấu hình Prisma CLI (Prisma 7 bỏ `url` khỏi schema)
├── prisma/
│   ├── schema.prisma          # Schema database
│   ├── migrations/            # init (đã gộp) + search_index (pg_trgm) — bắt buộc để deploy
│   └── seeds/                 # seed-rbac (quyền, vai trò), seed-admin (ADMIN_EMAIL), seed-dev (mẫu)
├── src/
│   ├── proxy.ts               # CSP + chặn trang chưa đăng nhập (Next 16 gọi là Proxy)
│   ├── app/
│   │   ├── (auth)/            # login, register, forgot/reset-password, verify-email, confirm-email-change
│   │   ├── (admin)/           # users/, roles/, files/ — khu quản trị (sidebar trong layout.tsx)
│   │   ├── security/          # người dùng tự bật/tắt 2FA
│   │   ├── sessions/          # thiết bị đang đăng nhập
│   │   ├── settings/          # sáng/tối, màu chủ đạo, ngôn ngữ
│   │   ├── docs/              # Scalar UI cho đặc tả OpenAPI
│   │   ├── api/
│   │   │   ├── health/        # Health check — KHÔNG versioned, đọc bởi Docker/deploy script
│   │   │   ├── flutter/       # Phát script sinh client Flutter
│   │   │   └── v1/            # REST API cho mobile, có version — xem mục riêng bên dưới
│   │   ├── error.tsx, global-error.tsx, not-found.tsx
│   ├── components/            # layout/ (Header, Footer, Logo), ui/ (Button, Input — shadcn-style)
│   ├── i18n/                  # next-intl (vi/en), lỗi mang khoá dịch
│   ├── lib/
│   │   ├── env.ts             # Validate biến môi trường bằng Zod lúc khởi động
│   │   ├── session.ts         # Ký/verify JWT — không dính cookie, dùng chung web+mobile
│   │   ├── auth.ts            # Bản cho web: đọc cookie, requireUser/requirePermission
│   │   ├── define-action.ts   # Bọc Server Action, bắt buộc khai quyền
│   │   ├── api/               # Bản cho REST API: Bearer token, envelope JSON, map lỗi
│   │   ├── oauth/             # OAuth 2.0 + PKCE tự viết (Google/Github/Facebook/Apple)
│   │   ├── openapi/           # Zod schema → tài liệu OpenAPI (/api/v1/openapi.json)
│   │   ├── prisma.ts          # Prisma Client (driver adapter)
│   │   ├── crypto.ts          # Argon2id + so sánh giả chống dò qua thời gian
│   │   ├── rate-limit.ts      # Rate limit (Redis hoặc RAM)
│   │   ├── cache.ts, storage.ts, mailer.ts, emails.ts, observability.ts
│   │   └── logger.ts          # Log JSON một dòng, tự che trường nhạy cảm
│   ├── schemas/               # Zod schema (nguồn sự thật cho validation)
│   └── services/              # Tầng nghiệp vụ — nơi duy nhất gọi Prisma
├── e2e/                       # Playwright — luồng đăng nhập/phân quyền trên trình duyệt thật
├── scripts/                   # prepare-standalone.mjs (postbuild), purge-expired.ts (db:purge)
├── docker/                    # deploy.sh (deploy/rollback không gián đoạn), Caddyfile
├── Dockerfile                 # base / deps / builder / migrator / runner
└── docker-compose.yml         # proxy + web + postgres + redis (+ migrate, tools)
```

---

## Kiến trúc game

Câu cá, bắn cung và xếp gạch chạy 20 nhịp/giây. Chỉ gửi `frame` cho phòng, giữ kín thời điểm cá cắn và kho gạch phía máy chủ. Bắn cung tính bia tại thời điểm tên đến. Xếp gạch xử lý xong cả hai bàn rồi mới bù trừ đá gửi nhau.

Sinh tồn zombie cho phép một người chơi một mình. Khi tạo phòng, số ghế vẫn phải nằm trong giới hạn của từng game. Game luôn chơi chung một đội, cả đội cùng thắng hoặc thua và không tính Elo. Máy chủ xử lý bắn tự động, hồi sinh và thời điểm đòn đánh trúng đích.

Trốn tìm biến hình (`prophunt`) gửi khung hình riêng từng ghế. Trong 12 giây đầu, phe tìm và khán giả chưa nhận bản đồ đồ vật. Sau đó máy chủ gộp người trốn và đạo cụ thành cùng một mảng ô. Không gửi vị trí gốc của đạo cụ hoặc mã ghế của người trốn cho đối thủ.

Một dự án, hai tiến trình dùng chung `src/games`, `src/services` và database:

```
Trình duyệt ──HTTP──> web (Next.js, 3000)      sảnh, đăng nhập, xếp hạng, REST; ký vé vào phòng
     └─────WebSocket─> game (Colyseus, 2567)   giữ ván trong RAM, kiểm luật, chạy máy, ghi kết quả
```

- `src/games/<game>/` — `logic.ts` (luật thuần), `bot.ts`, `game.ts` (ghép thành `GameDefinition`).
  Không phụ thuộc React hay Colyseus, nên client và server dùng chung một bộ luật.
- `src/server/` — phòng chơi (`game-room.ts`), máy mức khó chạy ở worker (`bot-worker.ts`).
- `src/components/games/` — màn phòng (`game-room.tsx`), kết nối (`use-game-room.ts`), `boards/`.

Server quyết định mọi thứ: client chỉ gửi nước đi, nhận về phần được phép thấy (`view()`), nên bài
của người khác không bao giờ xuống trình duyệt. Mất mạng 60 giây trong ván vẫn giữ ghế; hết giờ hai
lượt liền thì máy đánh hộ tới khi người chơi quay lại.

**Thêm game mới**:

1. `src/games/<id>/` — luật, máy chơi; khai báo ở `src/games/catalog.ts` và `registry.ts`.
2. `src/components/games/boards/` — viết bàn chơi, thêm một dòng vào `boards/index.tsx`.
3. `src/components/games/game-art.tsx` — thêm một mục `GAME_LOOKS`: màu hộp và tranh 400 × 300 (không dùng
   `<text>`, vì tranh này cũng được vẽ vào ảnh xem trước link).
4. `src/i18n/messages/{vi,en}/games.json` — `names`, `taglines`, `rules`, và `options` nếu có tuỳ chọn.

Kệ game ở trang chủ, sảnh, phòng, chat, xếp hạng, API tự nhận game mới. Thiếu bước 1–3 thì
TypeScript báo đỏ; thiếu nhãn `options` thì không, nhớ mở sảnh xem lại.

Cờ vua và cờ tướng dùng chung bộ tìm nước `src/games/board-search.ts` và bàn `boards/piece-board.tsx`; mỗi
môn chỉ viết `position.ts` (sinh nước đi, chấm điểm). Sửa luật đi quân thì chạy `board-games.test.ts`: nó
đếm số thế cờ và so với con số chuẩn.

Biên bản, xem lại từng nước và kiểu bàn của cờ vua, cờ tướng, caro nằm ở `boards/duel.tsx`; tên nước lấy từ
`src/games/{chess,xiangqi}/record.ts`. Cá ngựa có tuỳ chọn bàn vui (`luck: "lucky"`): ô khiên không bị đá, ô sao
đổ thêm lượt. Tiến lên gợi ý nước và xếp bài bằng `src/games/tienlen/combos.ts`, máy chơi cũng dùng file đó.

Bida: server tính cú đánh, trình duyệt chạy lại cùng `billiards/physics.ts` để chiếu. File đó chỉ được dùng
`+ - * /` và `Math.sqrt`, không thì hai bên lệch nhau. Game có nước đi cần thời gian chiếu thì khai báo
`settleMs`; phòng sẽ chờ hết quãng đó mới tính giờ lượt sau và báo kết quả.

Ma sói: cả bàn cùng làm một lúc nên game khai báo `phase` và `endPhase` thay cho lượt; phòng tự chạy đồng hồ
từng chặng. Kịch bản và thời gian mỗi chặng nằm ở `werewolf/logic.ts`; 21 vai, phe và các bộ vai theo số người ở
`werewolf/roles.ts`. Chủ phòng chọn vai bằng tuỳ chọn `roles` (tên bộ có sẵn hoặc danh sách vai), đổi được trong phòng
chờ qua lệnh `options`; `optionsProblem` chặn bộ vai không hợp số người. Điều riêng mỗi người biết nằm trong `notes`,
vai lúc chia nằm trong `dealt` (vai đang giữ có thể khác vì bị biến thành sói). Mọi thứ gửi
xuống trình duyệt phải qua `viewWerewolf`, máy cũng chỉ đọc cái đó, nên không ai thấy vai của người khác.
`chatRule` quyết định ai nghe được ai: đêm chỉ sói nói với nhau, người chết chỉ nói với người chết.

Đặt bom: game chạy liên tục nên khai báo `realtime` thay cho lượt; phòng chạy 20 nhịp mỗi giây và gửi mỗi nhịp một
`frame`, chỉ gửi cả phòng khi có người bị loại. `frame` đi thẳng tới bàn chơi qua `live`, không qua state của React.
Nhân vật của mình đi ngay khi bấm nhờ `bomber/predictor.ts` chạy lại đúng hàm `walk` của server, nên `walk` chỉ được
dùng số nguyên. Hình trên sân vẽ bằng canvas trong `boards/bomber/`, không có tệp ảnh nào.

Cờ tỷ phú: mỗi nước, `tycoon/logic.ts` ghi lại từng việc vừa xảy ra vào `events` (đổ, đi, trả tiền, mua…); trình
duyệt chiếu lại lần lượt qua `playback.ts`, còn `timeline.ts` giữ thời gian mỗi việc cho cả hai bên. Thêm loại việc
mới thì sửa cả `replay()`, `tycoon.test.ts` sẽ so khung cảnh chiếu xong với state. Giá, tiền thuê, vốn và số vòng là
hằng số đầu `logic.ts`, đã dò cho ván dài 14–17 phút. Bộ bài Lì xì bị giấu ở `viewFor`.

Đua xe: cũng là game `realtime`. `racing/physics.ts` tính một nhịp của một xe; server và `boards/racing/predictor.ts`
chạy chung hàm `stepCar` đó, nên thứ gì ảnh hưởng tới cách xe chạy phải nằm trong `Car`. Đường đua là danh sách mốc trong
`racing/tracks.ts`; luật, máy lái và cảnh 3D đều đọc từ đó. Thêm đường thì thêm mốc ở đó, màu ở `scene/themes.ts`, cây nhà
ở `scene/scenery.ts`. Cảnh vẽ bằng three.js, mọi hình khối và hoa văn sinh bằng code; thư viện chỉ tải khi vào phòng đua xe.

Bắn tọa độ: mỗi lượt gửi đúng một nước `{ x, angle, power, weapon }`. Server tính trọn phát bắn trong `artillery/battle.ts`
(đạn bay, đất sập, người văng) rồi ghi vào `show`: đường đi lấy mẫu mỗi `TRACK_MS` và các sự kiện theo mốc ms. Trình duyệt
chỉ chiếu lại (`boards/artillery/engine.ts`), không tự tính, nên máy nào cũng thấy giống nhau. Riêng lúc đi bộ và đoạn đầu
đường ngắm thì chạy thẳng hàm `walk`, `launch`, `glide` của `physics.ts` để phản hồi ngay dưới tay. Đất là khối ban đầu
(`layers`) trừ đi danh sách hố (`craters`). Bản đồ ở `maps.ts`, màu ở `scene/themes.ts`, cây nhà ở `scene/ground.ts`, sức
đạn ở `weapons.ts`. Hết `CALM_ROUNDS` vòng thì nước dâng, để ván nào cũng có hồi kết.

Bài màu: mỗi nước ghi lại từng việc vừa xảy ra vào `events` kèm số bài của mọi người; trình duyệt chiếu lại qua
`replay()` trong `colorcards/timeline.ts`, nơi cũng giữ thời gian mỗi việc cho cả hai bên. Sự kiện gửi cho cả phòng nên
không bao giờ chứa lá vừa bốc; bài trên tay chỉ đi qua `hand` và `drawn` của `viewFor`. Bộ bài vẽ bằng SVG trong
`boards/colorcards/card-face.tsx`. Máy mức khó chia lại những lá chưa thấy rồi đánh thử nhiều lần, không nhìn bài thật.

Rắn săn mồi: game `realtime`. `snake/body.ts` tính một nhịp trườn, server và `boards/snake/crawler.ts` chạy chung nên cả
rắn mình lẫn rắn người khác đều được đoán trước cho khớp độ trễ mạng. Thân là danh sách đốt cách nhau 20 đơn vị; khung hình
đi qua `snake/wire.ts`, mỗi đốt hai ký tự, mỗi viên mồi năm ký tự, để tám con rắn dài vẫn chỉ khoảng 3 KB một nhịp. Đổi tốc
độ, độ thưa của đốt hay cỡ sân thì xem lại giới hạn ký tự ở đó. Chết là sống lại sau 3 giây nên không ai bị loại; ván kết
thúc theo đồng hồ, 45 giây cuối sân co lại.

Đối kháng: game `realtime` hai người. Bảng đòn (đà, tầm, sát thương, hất hay ngã) nằm hết trong `brawl/moves.ts`, sửa cân
bằng thì sửa ở đó. `brawl/fighter.ts` tính một nhịp của một võ sĩ, server và `boards/brawl/predictor.ts` chạy chung; va
chạm, đỡ, cầu lửa chỉ tính ở server (`logic.ts`). Võ sĩ là khung xương vẽ bằng canvas: `poses.ts` giữ dáng từng đòn theo
góc khớp, `body.ts` và `heads.ts` vẽ thân với đầu, nên thêm võ sĩ là thêm một đầu, một bộ màu và hai dáng tuyệt chiêu.

Lô tô: game theo chặng, mỗi số được gọi là một chặng. `phase().isOpen` cho phép đặt hạt cho số đã gọi dù số mới vừa ra
(nước mang `ply` cũ vẫn nhận). Thứ tự số trong lồng (`bag`) không bao giờ rời server; tờ dò thì để ngửa. Chín mươi câu hô vè
nằm ở `loto/calls.ts` cạnh bàn chơi, chỉ hiện thành chữ.

Bầu cua: xu chỉ là điểm trong một ván, không lưu, không mua bán, không đổi ra tiền; giữ nguyên như vậy khi sửa. Xúc xắc đã
gieo từ lúc xóc nên `viewBauCua` phải giấu tới khi mở bát, trừ viên đã hé chỉ gửi cho người hé. Mốc thời gian mở bát ở
`OPEN_TIMING`, server và bàn chơi dùng chung. Sáu con vẽ ở `boards/baucua/symbol-art.tsx`, dùng cho cả bàn, xúc xắc và ảnh bìa.

Đập niêu đất: game `realtime` có bí mật, nên khai báo `hasSecrets: true` để phòng gửi mỗi ghế một khung hình riêng theo
`viewFor(seat)`. Người bịt mắt chỉ nhận toạ độ tính từ chỗ vừa xoay xong (`toBlind` trong `claypot/yard.ts`), không có vị trí
niêu; ai phá đám thì chỉ mình người đó biết tới lúc đập xong. Người đứng hô được phép im lâu nhờ `isResting`. Cảnh 3D ở
`boards/claypot/scene/`; phần dùng chung giữa các game 3D (dựng khối, hạt hiệu ứng, bầu trời, vận động
viên có khớp, khán giả, cờ, dọn bộ nhớ) ở `boards/three/`.

Đá bóng: game `realtime`, hai đội năm người, ghế nào không có người thì máy đá. Mỗi ghế giữ một cầu thủ (`seats[].runner`) và
đổi người khi chuyền. `football/body.ts` và `ball.ts` tính một nhịp chạy, một nhịp bóng; server và `boards/football/tracker.ts`
chạy chung. Sức sút, chuyền ở `kicks.ts`, thủ môn ở `keeper.ts`, máy đá ở `brain.ts`. Chiếu lại bàn thắng là khung hình
trình duyệt tự ghi (`replay.ts`), không xin lại server. Hoà là `places` toàn 1 và không ai được tính thắng.

Cầu lông: game `realtime`, đánh đơn hoặc đôi, thiếu người thì máy đánh cặp (`players[].seat` là `null`). `badminton/shuttle.ts`
tính đường cầu có lực cản lớn, `loft` và `strike` giải ngược để cầu rơi đúng chỗ ngắm. Bấm nút là mở `SWING_WINDOW` nhịp chờ
cầu vào tầm; đúng lúc và đứng gần thì `quality` cao, đánh nhanh và sát vạch hơn (`strokes.ts`). Đổi tốc độ hay tầm với thì
chạy lại cho máy đấu nhau: pha cầu trung bình nên khoảng 5–12 chạm, mức khó phải thắng mức dễ.

Đấu súng: game `realtime` góc nhìn sau lưng, đấu lẻ hoặc hai đội. `shootout/fighter.ts` tính một nhịp chạy, nhảy, lăn; server và
`boards/shootout/tracker.ts` chạy chung nên bấm là thấy ngay. Người khác vẽ trễ hai nhịp, nên lệnh bắn gửi kèm `at` (nhịp đang
thấy) và server lùi `history` về đúng lúc đó để xét trúng. Số liệu súng ở `guns.ts`, sân và chỗ nhặt đồ ở `maps.ts`, máy chơi ở
`brain.ts`, tìm đường ở `navigation.ts`, gói khung hình cho nhẹ ở `wire.ts`. Sửa súng hay sân thì cho máy đấu nhau lại: ba phút
sáu người nên khoảng 70–100 lần hạ, mức khó phải thắng mức dễ.

Xe tăng: game `realtime` nhìn từ trên xuống, đấu lẻ, hai đội hoặc giữ căn cứ. `tanks/tank.ts` tính một nhịp chạy và bắn, server
và `boards/tanks/tracker.ts` chạy chung. Sân vẽ bằng chữ trong `field.ts`, đạn và nảy ở `shells.ts`, đợt xe địch ở `waves.ts`,
máy chơi và xe địch ở `brain.ts`. Giữ căn cứ là chế độ cả phòng cùng phe: khai `coopWhen` trong `GAME_CATALOG`, trả `places`
toàn 1 (cùng thắng) hoặc toàn 2 (cùng thua), phòng tự lo phần kết quả, tỉ số và người bỏ cuộc; ván này không tính Elo. Ở chế độ
đó máy là đồng đội nên mức khó bị đảo: mức Dễ cho đồng đội giỏi. Sửa số liệu thì cho máy đấu nhau lại: một người mức vừa cùng
ba máy, ván 3 phút nên thắng khoảng 10/12 ở mức Vừa và 3/12 ở mức Khó.

Âm thanh: không có giọng đọc, không có tệp thu sẵn; mọi tiếng dựng bằng WebAudio trong `components/games/sound.ts`. Tiếng
khán đài (`cheer` reo, `aww` ồ tiếc, `ooh` trầm trồ, `applause` vỗ tay, `murmur` rì rầm nền) ở `crowd-voices.ts`, dựng một
lần lúc vào bàn (`prepareCrowd`). Bên mình được điểm thì `cheer`, mất điểm hay hỏng ăn thì `aww`.

**Vòng quay may mắn** (`/wheel`, `src/components/wheel/`) không phải game trong `GAME_CATALOG`: không phòng, không server.
Danh sách lưu ở `localStorage`, link chia sẻ để danh sách sau dấu `#` nên không bao giờ gửi lên máy chủ.

**Ném đồ, làm mặt**: có ở mọi game (`prank-bar.tsx`, `prank-layer.tsx`), server chỉ chuyển tiếp và giới hạn
số lần. Bàn chơi mới muốn đồ bay trúng chỗ nào thì đặt `data-seat-anchor={ghế}` ở đó. Thêm món: `THROWABLES`
hoặc `FACES` trong `src/games/protocol.ts`, rồi TypeScript chỉ ra những chỗ còn thiếu.

**Link mời**: gửi link phòng qua Zalo, Messenger… thì hiện ảnh kèm tên chủ phòng (`opengraph-image.tsx`
ở từng trang, vẽ bằng `components/games/share-image.tsx`). Cần đặt `APP_URL` đúng tên miền thật, nếu không
ảnh trỏ sai địa chỉ. Phòng còn ghế trống thì hiện mã QR.

**Tỉ số phòng**: đếm số ván thắng và chuỗi thắng liền của từng người (kể cả khách, máy) từ lúc mở phòng;
phòng đóng là mất. Hoà thì không ai được tính và chuỗi về 0.

**Hồ sơ** (`/profile`): đổi tên và chọn một trong 12 nhân vật, không tải ảnh lên. Danh sách ở
`src/lib/avatars.ts`, tranh ở `src/components/avatar.tsx`. Cột `user_profiles.avatar` trống thì lấy một con theo
id, nên khách và người chưa chọn vẫn có ảnh. App mobile đổi qua `PATCH /api/v1/users/{id}` (`fullName`, `avatar`).

**Bạn bè**: chỉ dành cho tài khoản. Quan hệ lưu ở bảng `friendships` (`friend.service.ts`); mọi trang giữ
một kết nối tới phòng Colyseus `presence` (`src/server/presence-room.ts`) để biết ai online và đẩy lời mời
xuống ngay. Giao diện ở `src/components/friends/`.

**Deploy không ngắt ván**: Docker báo tắt (SIGTERM) thì game server ngừng mở phòng và ván mới, báo cho người
trong phòng, chờ các ván đang chơi xong rồi mới thoát, tối đa `GAME_DRAIN_MINUTES` phút (mặc định 20, xem
`src/server/drain.ts`). Trong lúc chờ không ai mở được ván mới.

**Số liệu**: mỗi ván xong được cộng vào bảng `game_daily_stats` theo ngày, tính cả khách, không lưu ai đã chơi.
Đầu trang có số ván và số người đang chơi ngay lúc đó, để xem trước khi deploy. Xem ở trang quản trị `/stats` hoặc `GET /api/v1/stats/games?days=30` (quyền `stats:read`).

**Giới hạn**: ván đang chơi nằm trong RAM nên máy chủ sập đột ngột là mất; game server chỉ chạy
một bản. Tiến lên chưa có tới trắng và phạt thối 2.

---

## Mô hình bảo mật

Đọc phần này trước khi thêm tính năng — nó giải thích vì sao code được viết như vậy.

### Server Action là endpoint công khai

Đây là điểm dễ sai nhất của App Router. Mỗi Server Action là một HTTP endpoint
mà bất kỳ ai cũng POST tới được, **kể cả khi trang chứa nó nằm sau Proxy**.
Proxy chỉ chặn được người chưa đăng nhập; một tài khoản USER hợp lệ vẫn gửi
thẳng request tới action dành cho ADMIN được.

Vì vậy quyền được kiểm ở **nhiều lớp độc lập**:

| Lớp                           | Chặn được gì                         | Ở đâu                              |
| ----------------------------- | ------------------------------------ | ---------------------------------- |
| Proxy (chỉ trang, KHÔNG /api) | Người chưa đăng nhập vào trang       | `src/proxy.ts`                     |
| Trang (`requirePermission`)   | Người đăng nhập nhưng không đủ quyền | `src/app/(admin)/users/page.tsx`   |
| **Server Action (bắt buộc)**  | Request gửi thẳng tới action         | `src/app/(admin)/users/actions.ts` |
| **Route handler (bắt buộc)**  | Mọi request tới REST API             | `src/app/api/**`                   |

Thêm action mới thì **luôn** tự kiểm quyền trong action đó. Ràng buộc này được
khoá bằng test trong `src/app/(admin)/users/actions.test.ts`.

### Những điểm khác

- **Quyền lấy từ database, không lấy từ token.** Token sống 7 ngày; trong
  khoảng đó user có thể bị xoá hoặc hạ quyền. `getCurrentUser()` luôn đọc lại DB.
- **`role` không bao giờ đọc từ form.** Nếu đọc, người dùng tự phong ADMIN
  bằng một field ẩn.
- **Thông điệp đăng nhập sai luôn giống nhau** và tốn thời gian như nhau, kể cả
  khi email không tồn tại (`CryptoUtils.fakeCompare`) — không thì đo thời gian
  phản hồi là dò được email đã đăng ký.
- **`?next=` được lọc.** Chỉ nhận đường dẫn nội bộ; `//evil.com` bị chặn.
- **CSP có nonce sinh theo từng request**, dựng trong `src/proxy.ts`.
- **Biến môi trường validate lúc khởi động** — sai thì app không lên, thay vì
  chết ở request đầu tiên chạm tới nó.
- **Rate limit đăng nhập**: 5 lần / 5 phút mỗi IP. Store **cắm được**: có
  `REDIS_URL` thì đếm trên Redis (dùng chung giữa các instance, sống qua
  deploy), không có thì đếm trong RAM tiến trình kèm cảnh báo trong log. Bản
  RAM đủ cho một container, nhưng từ instance thứ hai trở đi mỗi bản đếm riêng
  nên ngưỡng thực tế bị nhân lên theo số instance.
  ⚠️ Redis chết thì rate limit **fail-open** (tạm cho qua) chứ không chặn hết —
  đánh đổi có chủ đích, xem ghi chú trong `src/lib/rate-limit.ts`.

---

## Mật khẩu, quyền hạn và xác thực email

### Băm mật khẩu — Argon2id, tự nâng cấp dần

Dùng `@node-rs/argon2` với tham số OWASP (19 MiB, 2 lượt, 1 luồng). Argon2id
tốn cả CPU lẫn **bộ nhớ**, nên dàn GPU dò offline bị chặn bởi băng thông bộ nhớ
— thứ đắt và khó mở rộng hơn số nhân.

Không có đường lui về bcrypt: hash `$2…` (dữ liệu nhập từ hệ thống cũ) bị coi
là sai mật khẩu — thất bại an toàn. Cách thêm lại nếu thật cần ghi trong
`src/lib/crypto.ts`.

Đổi tham số Argon2 trong `src/lib/crypto.ts` thì `verifyPassword` trả
`needsRehash: true`, và hash được băm lại bằng tham số mới ở lần đăng nhập
thành công kế tiếp — người dùng không thấy gì khác.

### Phân quyền — RBAC lai giữa code và database

Ba bảng: `roles`, `permissions`, `role_permissions`. Nhưng **không phải RBAC
thuần database** — phân công như sau:

|                            | Nơi giữ                         | Vì sao                                                                                                                                                           |
| -------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Danh mục quyền TỒN TẠI     | Code (`src/lib/permissions.ts`) | Một quyền chỉ có nghĩa khi có mã kiểm tra nó. Cho tạo quyền từ giao diện sẽ sinh ra những dòng không ràng buộc điều gì. TypeScript vẫn bắt lỗi gõ sai tên quyền. |
| Việc GÁN quyền cho vai trò | Database                        | "Kế toán được xem báo cáo nhưng không xoá đơn" là quyết định nghiệp vụ, khác nhau theo khách hàng, và không nên cần deploy.                                      |

```ts
// Trang / layout
await requirePermission("user:read");

// Route handler
await requireApiPermission(request, "user:delete");

// Server Action
export const deleteUserAction = defineAction("user:delete", async (ctx, id: string) => { … });

// Có xét quyền `:own`
await permissionService.canActOnResource(session.sub, ownerId, {
  any: "user:read",
  own: "profile:read:own",
});
```

**Thêm quyền mới**: khai báo trong `PERMISSIONS`, thêm mô tả vào
`PERMISSION_METADATA`, gán mặc định trong `DEFAULT_ROLE_PERMISSIONS`, thêm nhãn
dịch ở `src/i18n/messages/{vi,en}/permissions.json`, rồi `pnpm db:seed`. Không
cần viết migration.

Một người mang **nhiều vai trò**; quyền hiệu lực là HỢP quyền mọi vai trò.
`Role.level` chặn leo thang: không ai sửa/khoá/xoá được người có bậc ≥ mình.

**Thêm vai trò mới**: làm ngay trên giao diện `/roles`, hoặc qua
`POST /api/v1/roles`. Không cần deploy, không cần gõ SQL.

#### Màn hình quản trị `/roles`

Đây là nơi lời hứa "sửa được lúc chạy" trở thành thao tác thật:

- Tạo vai trò mới. Vai trò mới **bắt đầu với bộ quyền rỗng** — vừa tạo đã có
  sẵn quyền là cách nhanh nhất để cấp nhầm.
- Tick/bỏ tick quyền cho từng vai trò. Danh sách gửi lên mang ngữ nghĩa **thay
  thế toàn bộ**, nên bỏ tick thực sự gỡ được quyền.
- Xoá vai trò tự tạo.

Ba luật an toàn nằm trong `roleService`, không nằm ở giao diện — nút bị gọi
thẳng vẫn bị chặn:

1. **`key` không đổi được sau khi tạo.** Nó nằm trong mọi JWT đang lưu hành;
   đổi là vô hiệu hoá toàn bộ token còn hiệu lực, trong im lặng.
2. **Vai trò `isSystem` không xoá được.** Xoá nhầm ADMIN là khoá cửa cả hệ
   thống và không còn ai đủ quyền tạo lại.
3. **Vai trò còn người dùng không xoá được.** Khoá ngoại cũng chặn, nhưng bằng
   lỗi ràng buộc thô — chặn sớm để nói được câu người bấm nút hiểu được.

Bốn quyền điều khiển màn hình này: `role:read`, `role:create`, `role:update`,
`role:delete`. Tách `role:update` riêng vì nó **tự nâng quyền được** — ai sửa
được bảng phân quyền thì tự cấp cho mình mọi quyền còn lại bằng vài cú tick.

#### Cache — và hai giới hạn phải biết

`permissionService` cache quyền hiệu lực của từng người 60 giây qua
`src/lib/cache.ts`. Không có nó thì mỗi request là một lần join ba bảng chỉ để
đọc dữ liệu đổi vài lần một năm.

1. **Không có `REDIS_URL` thì cache nằm trong RAM từng tiến trình**: xoá cache
   chỉ có tác dụng ở tiến trình đang xử lý request, nơi khác tự làm mới sau TTL.
   Có Redis thì cache dùng chung và xoá là xoá thật cho mọi instance.
2. **Mọi thao tác ghi phân quyền BẮT BUỘC xoá cache**: `invalidateUser(id)` khi
   đổi vai trò của một người (`userService` làm ở create/update/softDelete),
   `invalidateAll()` khi sửa bảng quyền của vai trò (`roleService` làm ở
   create/update/remove). Quên thì người vừa bị tước quyền vẫn làm được thêm
   tối đa 60 giây.

Quyền luôn được tra lại từ database (qua cache), **không bao giờ đọc từ token**.

**Seed chỉ THÊM, không ghi đè.** Nếu seed áp lại `DEFAULT_ROLE_PERMISSIONS` thì
mỗi lần deploy sẽ xoá sạch cấu hình khách hàng đã chỉnh — và không ai hiểu vì
sao phân quyền "tự quay về như cũ".

### Danh tính người dùng — email, username, fullName

- `email` — bắt buộc, **luôn hạ về chữ thường** trước khi ghi và trước khi tra.
  Không chuẩn hoá thì `Loi@x.com` và `loi@x.com` thành hai tài khoản.
- `username` — tuỳ chọn, unique, chỉ `[a-z0-9_]{3,32}`. Cấm chữ hoa ngay từ
  đầu vào thay vì tự hạ xuống, để người dùng biết chính xác tên họ sẽ là gì.
- `fullName` — tên hiển thị. Tách bạch với `username`: một cái để người khác
  đọc, một cái để đăng nhập.

Đăng nhập nhận **cả hai** qua một trường `identifier`. Có ký tự `@` thì tra theo
email, không thì tra theo username — `usernameSchema` cấm `@` nên không nhập
nhằng.

⚠️ **Phá vỡ tương thích**: trường đăng nhập đổi từ `email` sang `identifier`.
Client mobile đang chạy phải cập nhật theo.

### Xác thực email và đặt lại mật khẩu

Token dùng một lần, lưu trong bảng `verification_tokens`:

- **Chỉ lưu SHA-256**, không lưu token gốc — rò database không mất tài khoản.
- **Dùng một lần thật sự**: đánh dấu bằng `updateMany` có điều kiện `usedAt:
null` rồi kiểm tra số dòng. Đọc-trước-ghi-sau sẽ để hai request song song
  dùng được cùng một token.
- **Cấp mới thì huỷ token cũ cùng loại**, trong cùng transaction.
- **Hạn khác nhau theo loại**: xác thực email 24 giờ, đặt lại mật khẩu 60 phút.
  Link đặt lại mật khẩu bị lộ là mất tài khoản, nên phải ngắn hơn.
- **Đổi mật khẩu thu hồi toàn bộ refresh token.** Luồng này thường xuất phát từ
  nghi ngờ bị chiếm tài khoản; để phiên cũ sống thì việc đổi gần như vô nghĩa.

`/api/v1/auth/forgot-password` **luôn trả 200**, kể cả khi email không tồn tại và
kể cả khi gửi thư thất bại. Bất kỳ khác biệt nào — mã lỗi, thời gian phản hồi —
đều biến nó thành công cụ dò danh sách người dùng. Lỗi thật vẫn vào log.

#### Trang web cho các luồng này

Link trong email trỏ tới đường dẫn của **web**, không phải REST API. Ba trang
tương ứng nằm trong `src/app/(auth)/`:

| Trang              | Vai trò                                                             |
| ------------------ | ------------------------------------------------------------------- |
| `/forgot-password` | Nhập email, luôn hiện cùng một thông điệp dù có tài khoản hay không |
| `/reset-password`  | Đọc `?token=` từ link, đặt mật khẩu mới rồi xoá cookie phiên        |
| `/verify-email`    | Đọc `?token=` từ link, xác thực khi người dùng BẤM NÚT              |

⚠️ `/verify-email` **không tự xác thực lúc mở trang**, và đó là điều cố ý. Token
chỉ dùng được một lần, mà bộ quét link của Gmail/Outlook tự mở mọi URL trong
thư để kiểm tra an toàn — tiêu thụ token ngay lúc GET là để nó bị đốt trước khi
người dùng kịp bấm, rồi họ nhận "liên kết đã hết hạn" cho một thư vừa gửi xong.

#### Dọn token định kỳ

`verification_tokens` và `refresh_tokens` là hai bảng **chỉ tăng**: mỗi lần
đăng nhập trên điện thoại là một dòng, mỗi lần bấm "quên mật khẩu" là một dòng —
kể cả khi người dùng không bao giờ mở email.

```bash
pnpm db:purge     # chạy tay
```

Trên máy chủ, gọi theo lịch bằng cron (dòng crontab ở [docs/DEPLOY_VPS.md](docs/DEPLOY_VPS.md)):

```bash
docker compose run --rm tools pnpm db:purge
```

### Gửi email

`src/lib/mailer.ts` định nghĩa interface `Mailer`. Đặt `SMTP_HOST` thì gửi qua
SMTP (nodemailer); cần nhà cung cấp khác (Resend, SES…) thì gọi `setMailer()`
lúc khởi động. Email gửi THẲNG trong request (`send()` trong `src/lib/emails.ts`),
không qua hàng đợi.

- **Dev, chưa có `SMTP_HOST`**: nội dung email ghi ra log — lấy link trong đó mà test.
- **Production**: bản mặc định **ném lỗi**, buộc phải cấu hình thật. Im lặng
  nuốt email nguy hiểm hơn nhiều: người dùng bấm "quên mật khẩu", hệ thống báo
  thành công, thư không bao giờ tới.

```ts
setMailer({
  async send({ to, subject, text }) {
    /* gọi nhà cung cấp */
  },
});
```

`APP_URL` (hoặc `NEXT_PUBLIC_APP_URL`, dùng khi `APP_URL` trống) là **bắt buộc**
khi bật luồng email — link trong thư dựng từ nó (`appUrl()`). Thiếu cả hai thì
việc gửi ném lỗi ngay, thay vì gửi đi một email chứa link localhost mà không rút
lại được.

---

## Các lệnh

```bash
# Phát triển
pnpm dev              # dev server (Turbopack đã là mặc định ở Next 16)
pnpm build            # build production
pnpm start            # chạy bản build

# Chất lượng — `pnpm check` chạy cả 4
pnpm typecheck
pnpm lint             # thêm :fix để tự sửa
pnpm format           # thêm :check để chỉ kiểm tra
pnpm test             # thêm :watch hoặc :coverage
pnpm test:e2e         # Playwright — tự build production rồi chạy trên trình duyệt thật
pnpm check

# Database
pnpm db:migrate       # tạo migration mới (dev)
pnpm db:deploy        # áp migration đã có (production)
pnpm db:generate
pnpm db:studio
pnpm db:seed          # quyền + vai trò + admin từ .env + tài khoản mẫu
pnpm db:seed:prod     # như trên, không có tài khoản mẫu
pnpm db:reset         # XOÁ SẠCH rồi tạo lại
pnpm db:purge         # dọn token hết hạn, nhật ký cũ, tệp mồ côi — gắn cron trên máy chủ
```

⚠️ `pnpm test:e2e` cần database đã chạy `pnpm db:seed`: bộ test đăng nhập
bằng tài khoản mẫu của bộ seed đó.

`make help` liệt kê các lệnh tương đương.

---

## Deploy

📘 **Hướng dẫn từng bước: [docs/DEPLOY_VPS.md](docs/DEPLOY_VPS.md).**

Chỉ có **một** cách: Docker Compose trên VPS, deploy **không gián đoạn**.

```bash
make docker-deploy      # pull → build image theo commit → sao lưu DB → migrate
                        # → chạy thử → bật bản mới song song bản cũ → tắt bản cũ
make docker-rollback    # quay về bản trước, không build lại, không gián đoạn
```

Proxy Caddy chạy trong container (`docker/Caddyfile`), tự xin và gia hạn chứng
chỉ Let's Encrypt — không certbot, không cron. Nó tìm `web` qua DNS
của Docker 5 giây/lần nên tự thấy container mới lúc deploy; bản cũ chỉ tắt khi
bản mới đã `healthy`. Image hỏng bị chặn ở bước chạy thử, trước khi nhận khách.

> **Bẫy chung cho mọi reverse proxy:** phải **ghi đè** `X-Forwarded-For` bằng
> IP thật (`header_up X-Forwarded-For {remote_host}` trong Caddyfile). Chỉ nối
> thêm vào header sẵn có thì client tự gửi header giả là né sạch rate limit.

- **Migration chạy khi bản cũ còn phục vụ → chỉ THÊM bảng/cột.** Xoá/đổi tên
  cột phải tách hai lần deploy.
- **`pnpm build` tự chép `public/` và `.next/static/` vào `.next/standalone/`**
  ([scripts/prepare-standalone.mjs](scripts/prepare-standalone.mjs)). Quên nó
  thì HTML trả 200 nhưng toàn bộ CSS/JS 404.
- Image runtime chạy bằng user không phải root, có `HEALTHCHECK` gọi `/api/health`.

---

## REST API cho mobile (Flutter)

Web và mobile dùng chung tầng service; chỉ khác cách mang danh tính:
**web dùng cookie, mobile dùng `Authorization: Bearer`**. Cùng một endpoint
phục vụ được cả hai — `getApiSession()` đọc header trước, không có thì fallback
cookie.

Quan trọng: **Proxy cố tình không chạy trên `/api`** ([src/proxy.ts](src/proxy.ts)).
Proxy nói chuyện bằng redirect và HTML, còn client mobile cần JSON kèm đúng
status code. Hệ quả: route handler là lớp kiểm quyền **duy nhất** của API, nên
mọi handler phải gọi `requireApiUser()` hoặc `requireApiPermission()`.

### Các endpoint có sẵn

Toàn bộ endpoint client nằm dưới **`/api/v1`** (xem "Vì sao có `/v1`"). Riêng
`/api/health` không versioned vì đó là healthcheck hạ tầng, không phải hợp đồng
dữ liệu cho client. "Đăng nhập" = `requireApiUser`; còn lại ghi tên quyền.

| Method                     | Đường dẫn                                    | Quyền                                                                                            |
| -------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `POST`                     | `/auth/register`, `/auth/login`              | công khai — login có thể trả `{ twoFactorRequired, challengeToken }`                             |
| `POST`                     | `/auth/2fa/verify`                           | công khai — đổi vé 2FA + mã lấy token                                                            |
| `POST`                     | `/auth/refresh`                              | refresh token                                                                                    |
| `POST`                     | `/auth/logout`                               | đăng nhập (`allDevices: true` = mọi thiết bị)                                                    |
| `GET`/`PATCH`              | `/auth/me`                                   | đăng nhập — PATCH sửa `locale`/`themeMode`/`accent`                                              |
| `POST`                     | `/auth/change-password`                      | đăng nhập                                                                                        |
| `POST`                     | `/auth/forgot-password`                      | công khai                                                                                        |
| `POST`                     | `/auth/reset-password`, `/auth/verify-email` | token trong email                                                                                |
| `POST`                     | `/auth/verify-email/request`                 | đăng nhập                                                                                        |
| `POST`                     | `/auth/change-email`                         | đăng nhập — gửi link tới địa chỉ MỚI                                                             |
| `POST`                     | `/auth/change-email/confirm`                 | token trong email                                                                                |
| `GET`/`DELETE`             | `/auth/sessions`                             | đăng nhập — DELETE đăng xuất mọi thiết bị KHÁC                                                   |
| `DELETE`                   | `/auth/sessions/{id}`                        | đăng nhập — chỉ phiên của chính mình                                                             |
| `GET`/`DELETE`             | `/auth/2fa`                                  | đăng nhập — trạng thái / tắt 2FA                                                                 |
| `POST`                     | `/auth/2fa/{setup,enable,recovery-codes}`    | đăng nhập — bật 2FA ba bước, cấp lại mã khôi phục                                                |
| `GET`                      | `/auth/oauth/providers`                      | công khai                                                                                        |
| `GET`                      | `/auth/oauth/linked`                         | đăng nhập                                                                                        |
| `DELETE`                   | `/auth/oauth/{provider}`                     | đăng nhập — gỡ liên kết                                                                          |
| `GET`                      | `/auth/oauth/{provider}/start`               | công khai (redirect, luồng trình duyệt)                                                          |
| `GET`/`POST`\*             | `/auth/oauth/{provider}/callback`            | công khai (redirect)                                                                             |
| `GET` / `POST`             | `/users`                                     | `user:read` / `user:create`                                                                      |
| `GET`                      | `/users/{id}`                                | chính mình `profile:read:own`, người khác `user:read`                                            |
| `PATCH`                    | `/users/{id}`                                | chính mình `profile:update:own`, người khác `user:update` — ⚠️ `roleKeys` LUÔN đòi `user:update` |
| `DELETE`                   | `/users/{id}`                                | `user:delete` (xoá mềm)                                                                          |
| `PATCH` / `POST` / `PUT`   | `/users/{id}/status`, `/unlock`, `/roles`    | `user:update` — `/roles` THAY toàn bộ danh sách vai trò                                          |
| `GET` / `POST`             | `/roles`                                     | `role:read` / `role:create`                                                                      |
| `GET` / `PATCH` / `DELETE` | `/roles/{key}`                               | `role:read` / `role:update` / `role:delete`                                                      |
| `GET`                      | `/permissions`                               | `role:read` — danh mục quyền (đến từ code)                                                       |
| `GET`                      | `/audit-logs`                                | `audit:read` — chỉ ĐỌC                                                                           |
| `GET`                      | `/stats/games`                               | `stats:read`                                                                                     |
| `GET` / `POST`             | `/files`                                     | `file:upload` (tệp của mình) hoặc `file:manage` (mọi tệp) / `file:upload`                        |
| `GET` / `PATCH` / `DELETE` | `/files/{id}`                                | như `GET /files`                                                                                 |
| `GET`                      | `/openapi.json`                              | công khai                                                                                        |
| `GET`                      | `/api/health` (không version)                | công khai                                                                                        |

\* Apple bắt buộc `POST` cho endpoint callback — xem `src/lib/oauth/`.

**Tài liệu tương tác**: `/api/v1/openapi.json` sinh tự động từ Zod schema thật
(`src/lib/openapi/registry.ts`) — dán URL này vào editor.swagger.io hoặc
Postman ("Import từ link") để có docs luôn khớp code, không lệch tay.

**Sinh client Flutter**: backend phục vụ luôn script sinh code ở `GET /api/flutter/gen_api.dart`
(Retrofit + Freezed, URL openapi.json điền sẵn). Đứng ở gốc app Flutter chạy
`curl -fsSL <APP_URL>/api/flutter/gen_api.dart -o .dart_tool/gen_api.dart && dart run .dart_tool/gen_api.dart`
— chi tiết ở [docs/OPENAPI.md](docs/OPENAPI.md).

### Vì sao có `/v1`

Mobile không deploy tức thời như web — app đã lên store không thể ép user
update ngay. Đổi hợp đồng API breaking mà không versioning sẽ làm bản cũ hỏng
ngay lập tức, không cách nào cứu. Thêm `/v1` từ đầu, trước khi có user thật,
để việc này không bao giờ phải làm trong hoảng loạn sau này.

### Định dạng response

Thành công `{ "data": ... }`, thất bại `{ "error": { "code", "message", "fields"? } }`.

Client nên switch-case theo **`code`**, không theo `message` — message là lời
văn hiển thị cho người dùng và có thể đổi bất cứ lúc nào.

`VALIDATION_ERROR` (422) · `UNAUTHENTICATED` (401) · `FORBIDDEN` (403) ·
`NOT_FOUND` (404) · `CONFLICT` (409) · `RATE_LIMITED` (429) ·
`ACCOUNT_BANNED` (403) · `ACCOUNT_LOCKED` (423) · `TWO_FACTOR_REQUIRED` (401) ·
`PROVIDER_ERROR` (502) · `INTERNAL_ERROR` (500)

### Mô hình token

`login`/`register` trả về:

```json
{
  "data": {
    "user": { "id": "...", "email": "...", "roles": ["USER"] },
    "accessToken": "eyJ...",
    "expiresIn": 900,
    "tokenType": "Bearer",
    "refreshToken": "hZ8...",
    "refreshExpiresAt": "2026-09-02T06:49:58.739Z",
    "sessionId": "..."
  }
}
```

- **Access token** — JWT, mặc định 15 phút, không thu hồi được. Hạn ngắn chính
  là thứ giới hạn thiệt hại khi bị lộ.
- **Refresh token** — chuỗi ngẫu nhiên, mặc định 30 ngày, **chỉ lưu SHA-256
  trong database**. Rò database không đồng nghĩa với rò phiên đăng nhập.
- **Xoay vòng mỗi lần refresh.** Token cũ bị thu hồi ngay khi cấp token mới.
- **Phát hiện dùng lại.** Nếu một token đã thu hồi lại được dùng, toàn bộ phiên
  của tài khoản đó bị huỷ — kể cả token mới vừa cấp. Token đã xoay vòng mà còn
  được dùng lại chỉ có một cách giải thích hợp lý là nó đã bị đánh cắp; lúc đó
  không phân biệt được bên nào là kẻ trộm nên đá cả hai ra là phản ứng đúng.

Phía Flutter: lưu cả hai bằng `flutter_secure_storage`, gắn interceptor để khi
gặp 401 thì gọi `/api/v1/auth/refresh` rồi thử lại request. **Không cần CORS** vì
app native không phải trình duyệt.

### Thêm endpoint mới

```ts
// src/app/api/v1/posts/route.ts
import { requireApiPermission } from "@/lib/api/auth";
import { apiOk, handleApiError, parseJsonBody } from "@/lib/api/response";
import { createPostSchema } from "@/schemas/post.schema";
import { postService } from "@/services/post.service";

export async function POST(request: Request) {
  try {
    await requireApiPermission(request, "post:create"); // BẮT BUỘC — proxy không bảo vệ /api
    const body = await parseJsonBody(request, createPostSchema);
    return apiOk({ post: await postService.create(body) }, 201);
  } catch (error) {
    return handleApiError(error, { route: "POST /api/v1/posts", request });
  }
}
```

`handleApiError` tự ánh xạ lỗi có kiểu ở tầng service (`DomainError`) sang
status tương ứng, dịch thông điệp theo người xem (vì thế **luôn truyền
`request`**), và nuốt mọi lỗi lạ thành 500 mà không để lộ nội dung ra ngoài.
Nhớ khai endpoint mới trong `src/lib/openapi/registry.ts` — `registry.test.ts`
so khớp hai chiều thư mục route với tài liệu.

---

## Việc còn để ngỏ

- **Error tracking**: điểm nối đã có (`setErrorReporter()` trong
  `src/lib/observability.ts`, `logger.error()` tự đẩy sang đó; mã request ở
  header `X-Request-Id`). Chỉ còn việc cắm Sentry/OpenTelemetry lúc khởi động.
- **Backup database ra ngoài máy**: `make docker-deploy` chỉ sao lưu lên CÙNG
  VPS — xem [docs/disaster-recovery.md](docs/disaster-recovery.md).
- **Form chưa chạy khi tắt JavaScript.** Next 16 không nhúng `$ACTION_ID` cho
  form dùng `useActionState`, nên submit cần JS. Không ảnh hưởng người dùng
  bình thường.
