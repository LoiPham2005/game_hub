#!/usr/bin/env bash
# =============================================================================
# Deploy / rollback game-hub bằng Docker Compose — KHÔNG GIÁN ĐOẠN.
# Chạy TRÊN VPS, trong thư mục repo:
#
#   ./docker/deploy.sh              lấy code mới nhất của nhánh đang đứng rồi deploy
#   ./docker/deploy.sh images       liệt kê các bản (image) còn giữ trên máy
#   ./docker/deploy.sh rollback     quay về bản trước (không build lại)
#   ./docker/deploy.sh rollback <mã>   quay về đúng bản đó nếu image còn trên máy
#   SKIP_BACKUP=1 ./docker/deploy.sh    bỏ bước sao lưu DB (chỉ khi thật cần)
#
# Thứ tự: lấy code -> build image (web vẫn chạy bản cũ) -> sao lưu DB -> migrate
# -> chạy thử image mới (chưa nhận khách) -> bật container MỚI song song bản cũ,
# chờ "healthy", đợi proxy thấy nó, rồi mới tắt bản cũ.
# Hỏng ở bất kỳ bước nào trước khi tắt bản cũ thì web vẫn chạy nguyên bản cũ.
#
# ⚠️ Migration chạy khi bản CŨ còn phục vụ -> chỉ THÊM bảng / cột. Xoá / đổi tên
# cột: tách hai lần deploy. Rollback KHÔNG lùi migration.
# =============================================================================
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE=(docker compose)
TAG_FILE=.deploy-tag
PREV_FILE=.deploy-tag-previous
KEEP_IMAGES=5        # số bản giữ lại để rollback không cần build
KEEP_BACKUPS=10      # số file sao lưu DB trước deploy giữ lại trong backups/
HEALTH_TIMEOUT=120   # giây chờ container mới "healthy"
PROXY_SETTLE=8       # giây chờ proxy hỏi lại DNS (refresh 5s) trước khi tắt bản cũ

# service:stage-trong-Dockerfile. Mỗi bản build ra 4 image cùng tag commit.
IMAGES=(web:runner game:game migrator:migrator tools:builder)

step() { printf '\n\033[1;34m▸ %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m✗ %s\033[0m\n' "$1" >&2; exit 1; }

command -v docker >/dev/null || fail "Không tìm thấy docker"
docker compose version >/dev/null 2>&1 || fail "Thiếu Docker Compose v2 (lệnh 'docker compose')"
[ -f .env ] || fail "Thiếu .env — cần ít nhất SESSION_SECRET, POSTGRES_PASSWORD, SITE_ADDRESS, GAME_SERVER_PUBLIC_URL"
grep -q '^GAME_SERVER_PUBLIC_URL=.' .env || fail "Thiếu GAME_SERVER_PUBLIC_URL trong .env (vd https://example.com/gs) — trình duyệt sẽ không vào được phòng"

running_ids() { "${COMPOSE[@]}" ps -q "$1" 2>/dev/null || true; }

# Chờ các container (ID) "healthy". 0 = ổn; 1 = hỏng / quá giờ.
wait_healthy() {
	local id status waited=0
	while :; do
		status=ok
		for id in "$@"; do
			case "$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id" 2>/dev/null || echo unhealthy)" in
				healthy) ;;
				unhealthy) status=bad ;;
				*) status=wait ;;
			esac
		done
		[ "$status" = ok ] && return 0
		if [ "$status" = bad ] || [ "$waited" -ge "$HEALTH_TIMEOUT" ]; then return 1; fi
		sleep 2; waited=$((waited + 2))
	done
}

# CHẠY THỬ image mới TRƯỚC khi cho nhận khách. `compose run` không gắn tên
# service vào DNS mạng, nên proxy không chia khách tới nó — mà vẫn nối được DB.
# Thiếu bước này thì image hỏng vẫn nhận khách vài chục giây trước khi bị gỡ.
preflight() {
	local svc=$1 tag=$2 id
	echo "🧪 Chạy thử $svc:$tag (chưa nhận khách)..."
	id="$(APP_TAG="$tag" "${COMPOSE[@]}" run -d --no-deps "$svc")"
	if wait_healthy "$id"; then
		docker rm -f "$id" >/dev/null; echo "   ✓ $svc chạy thử ổn"; return 0
	fi
	echo "❌ $svc:$tag KHÔNG khoẻ — không đổi gì, bản đang chạy giữ nguyên. Log:"
	docker logs --tail 40 "$id" 2>&1 || true
	docker rm -f "$id" >/dev/null
	return 1
}

# Đổi container không gián đoạn: bản cũ vẫn phục vụ tới khi bản mới khoẻ và
# proxy đã thấy nó. Bản mới bật từ tag `current` (vừa trỏ sang image mới); bản
# cũ giữ image cũ theo ID nên `--no-recreate --scale` chỉ BẬT THÊM, không đụng bản cũ.
rollout() {
	local svc=$1 old new id n
	old="$(running_ids "$svc")"
	if [ -z "$old" ]; then
		"${COMPOSE[@]}" up -d --no-deps "$svc"
		# shellcheck disable=SC2046
		wait_healthy $(running_ids "$svc") || { echo "❌ $svc không khoẻ."; return 1; }
		return 0
	fi
	n=$(echo "$old" | wc -l | tr -d ' ')
	"${COMPOSE[@]}" up -d --no-deps --no-recreate --scale "$svc=$((n * 2))" "$svc"
	new="$(running_ids "$svc" | grep -v -x -F "$old" || true)"
	[ -n "$new" ] || { echo "❌ Không bật được container $svc mới."; return 1; }
	echo "⏳ Chờ $svc mới khoẻ (tối đa ${HEALTH_TIMEOUT}s)..."
	# shellcheck disable=SC2086
	if ! wait_healthy $new; then
		echo "❌ $svc mới KHÔNG khoẻ — gỡ bản mới, giữ nguyên bản cũ. Log:"
		for id in $new; do docker logs --tail 40 "$id" 2>&1 || true; docker rm -f "$id" >/dev/null; done
		return 1
	fi
	sleep "$PROXY_SETTLE"
	for id in $old; do docker stop "$id" >/dev/null; docker rm "$id" >/dev/null; done
	echo "🔁 $svc: đã chuyển sang container mới, tắt bản cũ."
}

tag_current() { # gắn tag current cho cả bộ image của bản $1
	local pair
	for pair in "${IMAGES[@]}"; do docker tag "game-hub-${pair%%:*}:$1" "game-hub-${pair%%:*}:current"; done
}

# Đổi toàn hệ thống sang bản $1.
switch_to() {
	local tag=$1 prev
	preflight web "$tag" || return 1
	preflight game "$tag" || return 1

	# Nhớ bản đang chạy: rollout hỏng giữa chừng thì trả tag current về đó, kẻo
	# lần `docker compose up -d` gõ tay về sau dựng lên bản lỗi.
	prev="$(cat "$TAG_FILE" 2>/dev/null || true)"
	tag_current "$tag"
	unset APP_TAG

	# Game server chỉ chạy một bản: bản cũ ngừng mở ván mới, chờ ván đang chơi xong rồi mới tắt
	# (src/server/drain.ts). `up` không đụng tới container khi image vẫn y nguyên, tức là lần deploy
	# chỉ sửa web không ảnh hưởng ai.
	echo "⏳ Thay game server. Đang có ván thì chờ chơi xong, tối đa 20 phút..."
	"${COMPOSE[@]}" up -d --no-deps game
	# shellcheck disable=SC2046
	if ! wait_healthy $(running_ids game); then
		echo "❌ game không khoẻ — trả lại bản cũ."
		if [ -n "$prev" ]; then tag_current "$prev"; "${COMPOSE[@]}" up -d --no-deps game; fi
		return 1
	fi

	if ! rollout web; then
		[ -z "$prev" ] || tag_current "$prev"
		return 1
	fi
	"${COMPOSE[@]}" up -d --no-deps proxy
	# Nạp lại Caddyfile (có thể vừa đổi trong commit mới). Không làm rớt kết nối.
	"${COMPOSE[@]}" exec -T proxy caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 \
		|| echo "⚠️  Không nạp lại được Caddyfile — kiểm tra: docker compose logs proxy"
}

kept_tags() {
	docker image ls game-hub-web --format '{{.CreatedAt}}\t{{.Tag}}' | sort -r | cut -f2 \
		| grep -v -x -e current -e '<none>' || true
}

# ---------------------------------------------------------------------------
if [ "${1:-}" = images ]; then
	CUR="$(cat "$TAG_FILE" 2>/dev/null || true)"; PREV="$(cat "$PREV_FILE" 2>/dev/null || true)"
	echo "Các bản còn trên máy (quay về không cần build: make docker-rollback TO=<mã>):"
	for t in $(kept_tags); do
		mark="  "; [ "$t" = "$CUR" ] && mark="▶ "; [ "$t" = "$PREV" ] && [ "$t" != "$CUR" ] && mark="↩ "
		when="$(docker image inspect -f '{{.Created}}' "game-hub-web:$t" | cut -c1-16 | tr T ' ')"
		msg="$(git log -1 --format='%s' "$t" 2>/dev/null | cut -c1-70 || true)"
		echo "${mark}${t}  ${when}  ${msg}"
	done
	echo "(▶ đang chạy · ↩ bản trước)"
	exit 0
fi

if [ "${1:-}" = rollback ]; then
	CUR="$(cat "$TAG_FILE" 2>/dev/null || true)"
	TO="${2:-${TO:-}}"
	if [ -n "$TO" ]; then
		PREV="$(kept_tags | grep "^${TO}" || true)"
		[ -n "$PREV" ] || fail "Không còn bản ${TO} trên máy (chỉ giữ ${KEEP_IMAGES} bản). Còn: $(kept_tags | tr '\n' ' ')"
		[ "$(printf '%s\n' "$PREV" | grep -c .)" -eq 1 ] || fail "Mã ${TO} khớp nhiều bản — ghi dài hơn."
	else
		PREV="$(cat "$PREV_FILE" 2>/dev/null || true)"
		[ -n "$PREV" ] || fail "Không có bản trước để quay về."
	fi
	[ "$PREV" != "$CUR" ] || { echo "ℹ️  Bản ${PREV} đang chạy rồi."; exit 0; }
	step "Quay về bản ${PREV} (đang chạy: ${CUR:-?})"
	switch_to "$PREV" || fail "Rollback thất bại — bản ${CUR:-cũ} vẫn đang chạy."
	echo "$CUR" >"$PREV_FILE"; echo "$PREV" >"$TAG_FILE"
	printf '\n\033[1;32m✓ Đã quay về %s.\033[0m CSDL KHÔNG lùi migration.\n' "$PREV"
	exit 0
fi

[ -z "${1:-}" ] || fail "Không hiểu tham số '$1'. Dùng: (trống) | images | rollback [mã]"

# ---------------------------------------------------------------------------
step "Lấy mã nguồn mới nhất"
# --ff-only: lịch sử đã rẽ nhánh thì dừng, đừng tự merge trên production.
git pull --ff-only
TAG="$(git rev-parse --short HEAD)"
echo "🚀 Deploy $(git log -1 --format='%h %s')"

step "Build image (bản đang chạy vẫn phục vụ bình thường)"
for pair in "${IMAGES[@]}"; do
	docker build --target "${pair##*:}" -t "game-hub-${pair%%:*}:${TAG}" . \
		|| fail "Build ${pair%%:*} hỏng — không đổi gì."
done

"${COMPOSE[@]}" up -d postgres redis
"${COMPOSE[@]}" up -d --wait postgres >/dev/null

if [ "${SKIP_BACKUP:-0}" != 1 ]; then
	step "Sao lưu DB trước khi migrate"
	mkdir -p backups
	out="backups/predeploy-$(date +%Y%m%d-%H%M%S)-${TAG}.sql.gz"
	# shellcheck disable=SC2016
	"${COMPOSE[@]}" exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip >"$out" \
		|| fail "Sao lưu hỏng — dừng deploy (bỏ qua bằng SKIP_BACKUP=1 nếu thật cần)."
	echo "   ✓ $out ($(du -h "$out" | cut -f1))"
	ls -1t backups/predeploy-*.sql.gz | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -f
	echo "   ⚠️  File này nằm CÙNG máy — mất VPS là mất. Chép ra ngoài định kỳ (docs/disaster-recovery.md)."
fi

step "Migrate bằng image mới (bản cũ vẫn đang phục vụ)"
APP_TAG="$TAG" "${COMPOSE[@]}" run --rm migrate || fail "Migration hỏng — bản cũ vẫn chạy, chưa đổi gì."

step "Đổi sang bản mới"
CUR="$(cat "$TAG_FILE" 2>/dev/null || true)"
switch_to "$TAG" || fail "Deploy thất bại — web vẫn chạy bản ${CUR:-cũ}."
if [ -n "$CUR" ] && [ "$CUR" != "$TAG" ]; then echo "$CUR" >"$PREV_FILE"; fi
echo "$TAG" >"$TAG_FILE"

step "Dọn image cũ (giữ ${KEEP_IMAGES} bản để rollback)"
PREV="$(cat "$PREV_FILE" 2>/dev/null || echo none)"
for t in $(kept_tags | grep -v -x -e "$TAG" -e "$PREV" | tail -n +"$KEEP_IMAGES"); do
	for pair in "${IMAGES[@]}"; do docker rmi "game-hub-${pair%%:*}:$t" >/dev/null 2>&1 || true; done
done
# Build cache tích dần mỗi lần deploy; VPS 20–40GB đầy đĩa là Docker hỏng không báo trước.
docker builder prune -f --filter until=168h >/dev/null 2>&1 || true
docker image prune -f >/dev/null 2>&1 || true

printf '\n\033[1;32m✓ Xong — đang chạy %s.\033[0m Bản trước: %s\n' "$TAG" "$(cat "$PREV_FILE" 2>/dev/null || echo 'không có')"
