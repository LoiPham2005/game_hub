# Deploy lên VPS — Docker Compose, không gián đoạn

Dự án chỉ có **một** cách deploy: Docker Compose trên VPS, bằng
`make docker-deploy`. PM2 và systemd đã bị gỡ: nhiều đường deploy
song song thì đường nào cũng nửa vời. Riêng `docker-compose.dokploy.yml` được
giữ cho server test chạy Dokploy — file đó Dokploy tự build và tự đổi container,
không đi qua script ở đây.

```
Internet ──> proxy (Caddy, 80/443, tự cấp HTTPS)
               └─> web (Next.js, 3000)   lúc deploy chạy HAI bản cùng lúc,
                                         bản cũ chỉ tắt khi bản mới đã khoẻ
               └─> /gs/* → game (Colyseus, 2567)   LUÔN một bản, giữ ván đang chơi trong RAM;
                                         chỉ bị thay khi code game đổi, chờ ván đang chơi xong
             postgres · redis            (không cổng nào mở ra Internet)
```

---

## 1. Chuẩn bị máy chủ

Cấu hình tối thiểu: **2GB RAM** (Postgres + Redis chạy trong container, và lúc
deploy có hai bản web cùng lúc), **ổ 30GB+** (mỗi bản build giữ lại để
rollback chiếm vài trăm MB).

```bash
# Trên VPS, với quyền root
adduser deploy
usermod -aG sudo deploy
ssh-copy-id deploy@<ip-server>     # chạy từ máy bạn — làm TRƯỚC khi khoá mật khẩu
```

Trong `/etc/ssh/sshd_config`: `PasswordAuthentication no`, `PermitRootLogin no`.

```bash
sudo systemctl restart ssh

# Tường lửa: chỉ mở SSH và HTTP(S).
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw allow 443/udp     # HTTP/3
sudo ufw enable

# Docker + Compose v2 (Docker Engine 25+ — healthcheck `start_interval` cần nó)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker deploy     # đăng xuất rồi vào lại để có hiệu lực
```

⚠️ **`ufw` KHÔNG chặn được cổng do Docker công bố.** Docker tự ghi luật vào
chuỗi `DOCKER` của iptables, nằm TRƯỚC luật của ufw — `ufw deny 5432` xong vẫn
kết nối từ ngoài vào được. Cách chặn duy nhất đáng tin: bind `127.0.0.1:` ngay
trong compose. `docker-compose.yml` đã làm vậy cho Postgres; web không mở
cổng nào ra máy chủ — chỉ `proxy` mở 80/443.

Kiểm tra sau khi deploy — chạy TỪ MÁY BẠN:

```bash
nc -zv <ip-server> 5432    # mong đợi: refused / timeout
nc -zv <ip-server> 3000    # mong đợi: refused / timeout
```

⚠️ VPS đã cài Caddy/nginx trên máy (cách deploy cũ)? Tắt trước, vì container
`proxy` cần cổng 80/443: `sudo systemctl disable --now caddy` (hoặc nginx).

---

## 2. Lấy mã nguồn và file môi trường

```bash
sudo mkdir -p /srv/game-hub && sudo chown deploy:deploy /srv/game-hub
git clone <repo-url> /srv/game-hub
cd /srv/game-hub
cp .env.example .env && chmod 600 .env && nano .env
```

`src/lib/env.ts` validate toàn bộ biến lúc khởi động; thiếu là container dừng,
kèm tên biến — và vì script deploy chạy thử image trước, bản hỏng không bao giờ
nhận khách.

| Biến                             | Ghi chú                                                                                                                                |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `SESSION_SECRET`                 | **Bắt buộc.** `openssl rand -base64 48`. Đổi nó là mọi phiên đăng nhập mất hiệu lực.                                                   |
| `POSTGRES_PASSWORD`              | Đừng để mặc định `postgres`. `DATABASE_URL` do compose tự dựng, không cần đặt.                                                         |
| `SITE_ADDRESS`                   | `"example.com, www.example.com"` — Caddy tự cấp HTTPS. Domain phải trỏ về IP máy trước.                                                |
| `GAME_SERVER_PUBLIC_URL`         | `https://example.com/gs` — địa chỉ trình duyệt nối tới game server. Thiếu là `deploy.sh` dừng ngay.                                    |
| `APP_URL`                        | `https://example.com`. Link email + OAuth dựng từ đây (trống thì lùi về `NEXT_PUBLIC_APP_URL`) — thiếu cả hai là **gửi mail ném lỗi**. |
| `ADMIN_EMAIL` + `ADMIN_PASSWORD` | Để seed tài khoản quản trị đầu tiên. Thiếu thì seed production **dừng**, không tạo mặc định.                                           |

`REDIS_URL` do compose đặt sẵn (`redis://redis:6379`) — không cần ghi.

---

## 3. Deploy

```bash
make docker-deploy
```

Lần đầu cũng chạy đúng lệnh này. Script ([docker/deploy.sh](../docker/deploy.sh)):

1. `git pull --ff-only` — lịch sử rẽ nhánh thì dừng, không tự merge trên production.
2. Build 3 image (web, migrator, tools) gắn tag **mã commit** (`game-hub-web:abc1234`…). Web vẫn chạy bản cũ.
3. **Sao lưu DB** vào `backups/predeploy-<giờ>-<mã>.sql.gz` (giữ 10 file gần nhất).
4. **Migrate** bằng image mới, trong lúc bản cũ vẫn phục vụ.
5. **Chạy thử** image mới bằng `compose run` — chưa có tên trong DNS nên proxy
   không chia khách tới. Không khoẻ trong 120 giây → dừng, không đổi gì.
6. Gắn tag `current` cho bản mới, **bật container mới song song bản cũ**, chờ
   `healthy`, đợi 8 giây cho proxy thấy nó (Caddy hỏi lại DNS 5 giây/lần), rồi
   mới tắt bản cũ, nạp lại Caddyfile.
   Riêng `game` chỉ có một bản: bản cũ ngừng mở ván mới, chờ ván đang chơi xong (tối đa
   `GAME_DRAIN_MINUTES`, mặc định 20 phút) rồi mới nhường chỗ, nên deploy có thể đứng ở
   đây khá lâu. Cần thay ngay thì `docker kill --signal=INT <container game>`: ván đang chơi mất.
7. Dọn image cũ, giữ 5 bản gần nhất để rollback.

Hỏng ở bất kỳ bước nào trước khi tắt bản cũ thì web **vẫn chạy nguyên bản cũ**.
Container cũ vừa tắt mà proxy còn nhớ IP của nó thì Caddy chờ tối đa 1 giây rồi
chuyển yêu cầu sang container còn sống — không có lúc nào trả 502.

⚠️ **Migration chạy khi bản CŨ còn phục vụ → chỉ được THÊM bảng/cột.** Xoá hoặc
đổi tên cột: tách hai lần deploy (lần 1 code thôi dùng cột, lần 2 mới xoá).
Rollback cũng không lùi migration, nên quy tắc này là thứ giữ cho rollback chạy được.

⚠️ Lần đầu chuyển từ cách deploy cũ (container `game_hub_web` có
`container_name`/cổng cố định) sang cách này sẽ gián đoạn một lần, vài giây.

### Tài khoản quản trị (một lần, sau lần deploy đầu)

```bash
docker compose run --rm tools pnpm db:seed:prod
```

`tools` là container dùng-một-lần (sau profile `tools`, `up` không đụng tới) —
nơi chạy mọi tác vụ vận hành: `pnpm db:purge`, `npx prisma migrate status`…

### Lệnh hằng ngày

| Lệnh                             | Việc                                                       |
| -------------------------------- | ---------------------------------------------------------- |
| `make docker-deploy`             | Lên bản mới nhất của nhánh đang đứng                       |
| `make docker-rollback`           | Quay về bản trước — không build, ~20 giây, không gián đoạn |
| `make docker-rollback TO=abc12`  | Quay về đúng bản đó (nếu image còn trên máy)               |
| `make docker-images`             | Các bản còn giữ (▶ đang chạy · ↩ bản trước)                |
| `make docker-ps` / `docker-logs` | Trạng thái / log                                           |
| `make docker-up`                 | Bật lại toàn bộ bằng bản `current` (vd sau khi reboot máy) |

⚠️ Đừng gõ `docker compose build` — compose không còn `build:`, cố ý: mọi bản
mới phải đi qua script (chạy thử, migrate, đổi không gián đoạn).

### Dọn token định kỳ

Docker không tự chạy việc này. `crontab -e`:

```
0 3 * * * cd /srv/game-hub && docker compose run --rm tools pnpm db:purge >/dev/null 2>&1
```

Bảng `refresh_tokens`/`verification_tokens` chỉ tăng nếu thiếu bước này.

---

## 4. Sau khi deploy — kiểm tra

```bash
# 1. Mọi container khoẻ (web: "healthy")
docker compose ps

# 2. Web sống và nối được database
curl -s https://example.com/api/health
# mong đợi: {"status":"ok","database":"up",...}

# 3. API trả JSON, không phải HTML chuyển hướng
curl -s -i https://example.com/api/v1/users | head -3     # mong đợi: 401 + application/json

# 5. HTTPS và header bảo mật
curl -sI https://example.com | grep -i "strict-transport\|content-security"

# 6. Rate limit: sai mật khẩu 6 lần liên tiếp phải nhận 429
for i in $(seq 1 6); do
  curl -s -o /dev/null -w "%{http_code} " -X POST https://example.com/api/v1/auth/login \
    -H 'content-type: application/json' \
    -d '{"identifier":"khong-ton-tai@example.com","password":"sai"}'
done; echo
# mong đợi: 401 401 401 401 401 429
```

Bước 6 hỏng (không có 429) thường là proxy không ghi đè `X-Forwarded-For` —
xem `header_up` trong [docker/Caddyfile](../docker/Caddyfile).

---

## 5. Sao lưu database

Script deploy chỉ dump **trước mỗi lần deploy**, và file nằm **cùng máy** — mất
VPS là mất. Thêm dump hằng ngày và đẩy ra ngoài (S3/R2/máy khác):

```
0 2 * * * cd /srv/game-hub && docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip > backups/daily-$(date +\%F).sql.gz
0 4 * * * find /srv/game-hub/backups -name 'daily-*.sql.gz' -mtime +14 -delete
```

**Thử khôi phục ít nhất một lần** để biết bản dump dùng được. Chi tiết:
[disaster-recovery.md](disaster-recovery.md).

---

## 6. Sự cố thường gặp

| Triệu chứng                                 | Nguyên nhân hay gặp                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Deploy dừng ở "Chạy thử … KHÔNG khoẻ"       | Image mới hỏng — log in ngay bên dưới. Web vẫn chạy bản cũ, sửa rồi deploy lại.                      |
| Log ghi "Cấu hình môi trường không hợp lệ"  | Thiếu biến bắt buộc. Thông báo chỉ rõ tên biến.                                                      |
| `/api/health` trả 503                       | Web sống nhưng không nối được database.                                                              |
| Proxy không lấy được chứng chỉ              | Domain chưa trỏ về IP, cổng 80 bị chặn, hoặc Cloudflare mây cam mà SSL mode chưa là "Full (strict)". |
| `proxy` không lên: "address already in use" | Caddy/nginx cài trên máy vẫn giữ 80/443 — `systemctl disable --now caddy`.                           |
| Gửi email ném lỗi                           | Thiếu `APP_URL` (và `NEXT_PUBLIC_APP_URL`), hoặc chưa đặt `SMTP_HOST`/gọi `setMailer()`.             |
| Đăng nhập xong bị đá ra ngay                | `SESSION_SECRET` đổi giữa hai lần deploy.                                                            |
| Đầy đĩa                                     | `make docker-size`. Script đã dọn image cũ + build cache quá 7 ngày; `make docker-clean` dọn thêm.   |

Thêm các bẫy đã gặp thật: [GOTCHAS.md](GOTCHAS.md).
