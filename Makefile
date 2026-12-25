.PHONY: help setup install dev build start check lint lint-fix typecheck test test-watch \
        test-coverage format format-check \
        db-generate db-migrate db-migrate-create db-migrate-diff db-push db-deploy db-studio db-seed db-seed-prod db-init db-reset db-purge \
        docker-up docker-down docker-logs docker-ps \
        docker-deploy docker-rollback docker-images docker-size docker-clean

help:
	@echo "========================================================================"
	@echo "                      BẢNG HƯỚNG DẪN CÁC LỆNH MAKE                      "
	@echo "========================================================================"
	@echo "--- BẮT ĐẦU ---"
	@echo "  make setup           - Cài deps + tạo .env + dựng Postgres Docker + db-init (chạy 1 lần)"
	@echo "  make db-init         - DB mới tinh đã có sẵn: generate + áp migration + seed"
	@echo ""
	@echo "--- PHÁT TRIỂN ---"
	@echo "  make install         - Cài đặt dependencies"
	@echo "  make dev             - Chạy dev server (http://localhost:3000)"
	@echo "  make start           - Chạy bản build production"
	@echo "  make build           - Build production"
	@echo ""
	@echo "--- CHẤT LƯỢNG ---"
	@echo "  make check           - Chạy tất cả: typecheck + lint + format + test"
	@echo "  make typecheck       - Kiểm tra kiểu TypeScript"
	@echo "  make lint            - ESLint (make lint-fix để tự sửa)"
	@echo "  make test            - Unit test (test-watch / test-coverage)"
	@echo "  make format          - Prettier (format-check để chỉ kiểm tra)"
	@echo ""
	@echo "--- DATABASE ---"
	@echo "  make db-migrate      - Tạo migration mới và áp dụng (dev)"
	@echo "  make db-migrate-create - Tự sinh file SQL migration (không chạm vào DB)"
	@echo "  make db-migrate-diff - Xem trước mã SQL khác biệt giữa Database và schema.prisma"
	@echo "  make db-push         - Đẩy trực tiếp schema lên database (không tạo migration)"
	@echo "  make db-deploy       - Áp migration đã có (production)"
	@echo "  make db-generate     - Sinh Prisma Client"
	@echo "  make db-studio       - Mở Prisma Studio"
	@echo "  make db-seed         - Nạp dữ liệu mẫu"
	@echo "  make db-seed-prod    - Chỉ tạo tài khoản admin nền"
	@echo "  make db-reset        - XOÁ SẠCH database rồi tạo lại"
	@echo "  make db-purge        - Dọn refresh/verification token đã hết hạn"
	@echo ""
	@echo "--- HƯỚNG DẪN DEPLOY ĐẦY ĐỦ: docs/DEPLOY_VPS.md ---"
	@echo ""
	@echo "--- DEPLOY (Docker, không gián đoạn — chạy TRÊN VPS) ---"
	@echo "  make docker-deploy   - Pull, build image theo commit, sao lưu DB, migrate, đổi container"
	@echo "  make docker-rollback - Quay về bản trước (TO=<mã> để chọn bản), không build lại"
	@echo "  make docker-images   - Các bản còn giữ trên máy để rollback"
	@echo "  make docker-up       - Bật lại toàn bộ bằng bản đang chạy (sau khi reboot...)"
	@echo "  make docker-down     - Dừng và xoá container (data vẫn còn trong volume)"
	@echo "  make docker-logs     - Xem log"
	@echo "  make docker-ps       - Trạng thái container"
	@echo "  make docker-size     - Dung lượng image và rác build"
	@echo "  make docker-clean    - Xoá image mồ côi (an toàn)"
	@echo "========================================================================"

# Một lệnh duy nhất để có môi trường chạy được từ repo vừa clone.
setup:
	pnpm install
	@test -f .env || ( \
		cp .env.example .env && \
		secret=$$(openssl rand -base64 48 | tr -d '\n/+=') && \
		sed -i.bak "s|^SESSION_SECRET=.*|SESSION_SECRET=\"$$secret\"|" .env && rm -f .env.bak && \
		echo "→ Đã tạo .env từ .env.example, SESSION_SECRET sinh ngẫu nhiên" )
	docker compose up -d postgres
	@echo "→ Đợi Postgres sẵn sàng..."
	@until docker compose exec -T postgres pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
	@$(MAKE) --no-print-directory db-init
	@echo "→ Xong. Chạy 'make dev'."

# Database mới tinh (Docker hay tự dựng đều được) — DATABASE_URL trong .env phải trỏ đúng.
# Dùng migrate deploy, KHÔNG phải migrate dev: chỉ áp migration có sẵn trong repo,
# không sinh migration mới hay đòi reset nếu schema lệch.
db-init:
	pnpm db:init

install:
	pnpm install

dev:
	pnpm dev

start:
	pnpm start

build:
	pnpm build

check:
	pnpm check

lint:
	pnpm lint

lint-fix:
	pnpm lint:fix

typecheck:
	pnpm typecheck

test:
	pnpm test

test-watch:
	pnpm test:watch

test-coverage:
	pnpm test:coverage

format:
	pnpm format

format-check:
	pnpm format:check

db-generate:
	pnpm db:generate

db-migrate:
	pnpm db:migrate

db-migrate-create:
	pnpm db:migrate:create

db-migrate-diff:
	pnpm db:migrate:diff

db-push:
	pnpm db:push

db-deploy:
	pnpm db:deploy

db-studio:
	pnpm db:studio

db-seed:
	pnpm db:seed

db-seed-prod:
	pnpm db:seed:prod

db-reset:
	pnpm db:reset

db-purge:
	pnpm db:purge

docker-up:
	docker compose up -d

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f

docker-ps:
	docker compose ps

docker-deploy:
	./docker/deploy.sh

docker-rollback:
	./docker/deploy.sh rollback $(TO)

docker-images:
	./docker/deploy.sh images

docker-size:
	@echo "── Image của dự án:"
	@docker images --format '   {{.Repository}}:{{.Tag}}\t{{.Size}}' | grep game-hub || echo "   (chưa build)"
	@echo "── Image mồ côi (mỗi lần build lỗi để lại một bản):"
	@echo "   số lượng: $$(docker images -f 'dangling=true' -q | wc -l | tr -d ' ')"
	@docker system df

# Mỗi lần `docker build` thất bại giữa chừng, các layer đã tạo trở thành image
# không tên (<none>) và nằm lại vĩnh viễn. Vài lần build lỗi là mất chục GB.
# Lệnh này CHỈ xoá image không được tag và không container nào dùng — image
# đang chạy và image có tên đều an toàn.
docker-clean:
	docker image prune -f
	docker builder prune -f
