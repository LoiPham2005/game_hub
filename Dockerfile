# Alpine dùng được kể từ khi lên Prisma 7.
#
# Trước đây phải dùng Debian slim vì Prisma 6 nạp query engine viết bằng Rust,
# và bản dựng sẵn cho musl hay thiếu/lệch — phải khai báo thêm binaryTargets mà
# vẫn gặp lỗi lúc chạy. Prisma 7 bỏ hẳn engine đó, kết nối qua driver adapter
# thuần Node, nên ràng buộc glibc biến mất.
#
# Đổi base: 349MB → 135MB, áp dụng cho MỌI stage.
FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

# ---------------------------------------------------------------------------
# deps — cài dependency. Tách riêng để layer cache chỉ vỡ khi lockfile đổi.
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
# prisma.config.ts là bắt buộc từ Prisma 7: `postinstall` chạy `prisma generate`,
# mà lệnh đó nạp file config này để biết schema nằm ở đâu.
COPY prisma.config.ts ./
COPY prisma ./prisma/
# Config đọc DATABASE_URL ngay lúc nạp. `generate` không hề kết nối database,
# nhưng vẫn cần biến tồn tại — nên đặt giá trị giả CHỈ cho bước build.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
# Cố tình KHÔNG dùng `--mount=type=cache`: nó bắt buộc phải có BuildKit, mà
# BuildKit lại cần plugin buildx — không phải máy nào cũng có (Colima chẳng
# hạn). Layer cache theo package.json + lockfile đã đủ nhanh cho hầu hết thay đổi.
RUN pnpm install --frozen-lockfile

# ---------------------------------------------------------------------------
# builder — build Next.js
# ---------------------------------------------------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Lúc build không có secret thật, và cũng không cần: không dòng code nào đọc
# giá trị env ở thời điểm này. Bỏ qua validation để build không đòi .env.
# LOW_MEMORY_BUILD: xem next.config.mjs — để build được trên server 2GB RAM.
ENV SKIP_ENV_VALIDATION=1 \
    LOW_MEMORY_BUILD=1 \
    DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN pnpm db:generate && pnpm build

# ---------------------------------------------------------------------------
# migrator — image một-lần-chạy để apply migration trước khi web khởi động.
# Image runtime không có Prisma CLI nên cần stage riêng.
# ---------------------------------------------------------------------------
FROM base AS migrator
COPY prisma.config.ts ./
COPY prisma ./prisma/

# Cố tình KHÔNG chép node_modules từ stage deps: bộ đó chứa cả next,
# typescript, vitest, sharp... — hơn 1.5GB cho một image chỉ chạy đúng một câu
# lệnh. `migrate deploy` chỉ cần Prisma CLI và dotenv (prisma.config.ts import).
#
# package.json của dự án được đặt ở /tmp chứ KHÔNG phải /app, vì
# `npm install <pkg>` cài luôn mọi dependency khai báo trong package.json ở
# thư mục hiện tại — chỉ cần nó nằm cạnh là cả cây next/eslint/vite chui vào
# image. `npm init -y` tạo một package.json rỗng để npm không có gì để kéo theo.
#
# THỬ LẠI tối đa 4 lần: `npm install prisma` chạy postinstall của `@prisma/engines`, tải engine từ máy
# chủ RIÊNG của Prisma (không phải registry npm). Từ VPS trong nước đường đó hay bị reset (ECONNRESET
# — gặp thật trên Dokploy 10/10/2026, hai lần liền, trong khi `pnpm install` cùng lúc vẫn chạy được
# vì pnpm bỏ qua script này). Lỗi chập chờn kiểu đó thử lại là qua; hỏng cả 4 lần thì build vẫn đỏ.
# `--fetch-retries`: npm tự thử lại khi tải chính các gói bị rớt.
COPY package.json /tmp/app-package.json
RUN npm init -y > /dev/null \
 && for attempt in 1 2 3 4; do \
      npm install --no-save --loglevel=error --fetch-retries=5 \
        "prisma@$(node -p "require('/tmp/app-package.json').devDependencies.prisma")" \
        "dotenv@$(node -p "require('/tmp/app-package.json').devDependencies.dotenv")" \
      && break; \
      [ "$attempt" = 4 ] && exit 1; \
      echo "npm install thất bại (lần $attempt) — thử lại sau $((attempt * 10)) giây"; \
      sleep $((attempt * 10)); \
    done \
 && npm cache clean --force \
 && rm /tmp/app-package.json

# Cố tình KHÔNG kế thừa DATABASE_URL giả của stage deps: stage này chạy thật,
# nên thiếu biến phải báo lỗi ngay chứ không được âm thầm trỏ vào localhost.
ENV NODE_ENV=production
CMD ["npx", "prisma", "migrate", "deploy"]

# ---------------------------------------------------------------------------
# runner — image production, chỉ chứa output standalone
# ---------------------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    # server.js của standalone mặc định bind vào localhost. Trong container
    # điều đó nghĩa là không nhận được request nào từ bên ngoài.
    HOSTNAME=0.0.0.0

# Cú pháp busybox của Alpine, không phải groupadd/useradd của Debian.
RUN addgroup -g 1001 -S nodejs \
 && adduser -u 1001 -S -G nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Seed đã gom sẵn, chạy bằng `node seed.mjs` trong chính image web (service `seed` ở bản Dokploy).
COPY --from=builder --chown=nextjs:nodejs /app/dist/seed/seed.mjs ./seed.mjs

# Không chạy bằng root: một lỗ RCE trong app không kéo theo quyền root container.
USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]

# ---------------------------------------------------------------------------
# game — tiến trình Colyseus. esbuild đã gom hết thư viện nên không cần node_modules.
# ---------------------------------------------------------------------------
FROM node:24-alpine AS game
ENV NODE_ENV=production \
    GAME_SERVER_PORT=2567
WORKDIR /app
COPY --from=builder /app/dist/game-server ./
USER node
EXPOSE 2567
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:2567/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "index.mjs"]
