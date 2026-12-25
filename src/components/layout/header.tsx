import Link from "next/link";
import { Settings, Trophy } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth";
import { apiPath } from "@/lib/api/version";
import { Avatar } from "@/components/avatar";
import { Logo } from "@/components/layout/logo";
import { NavLink } from "@/components/layout/nav-link";
import { Button } from "@/components/ui/button";
import { permissionService } from "@/services/permission.service";

/**
 * Thanh điều hướng.
 *
 * Dùng token màu của dự án (`surface`, `line`, `muted`) thay cho cặp nền-trắng
 * kèm biến thể `dark:` như trước. Nhánh `dark:` đó không bao giờ được kích hoạt
 * — không chỗ nào đặt class `dark` lên `<html>` — nên header hiện màu trắng đè
 * lên nền tối của toàn trang.
 */
/** Các trang trong khu quản trị. Union để `typedRoutes` bắt lỗi đường dẫn sai. */
type AdminRoute = "/users" | "/roles";

export async function Header() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("common.nav")]);

  const displayName = user?.fullName ?? user?.email ?? user?.username ?? "";

  // Chỉ hiện mục quản trị cho người thật sự vào được. Link dẫn tới trang 404
  // không phải "bảo mật kém" (trang vẫn tự kiểm quyền), nhưng là giao diện tệ:
  // người dùng bấm vào thứ trông như dùng được rồi nhận trang không tìm thấy.
  const [canSeeUsers, canSeeRoles] = user
    ? await Promise.all([
        permissionService.can(user.id, "user:read"),
        permissionService.can(user.id, "role:read"),
      ])
    : [false, false];

  const adminEntry: AdminRoute | null = canSeeUsers ? "/users" : canSeeRoles ? "/roles" : null;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Logo />

          <nav className="flex items-center gap-1 max-md:hidden">
            <NavLink href="/">{t("home")}</NavLink>
            <NavLink href="/leaderboard">{t("leaderboard")}</NavLink>
            {user && <NavLink href="/history">{t("history")}</NavLink>}

            {/*
              MỘT lối vào khu quản trị, không liệt kê từng trang ở đây — việc đó
              do sidebar trong `(admin)/layout.tsx` lo. Bày cả hai chỗ cùng một
              danh sách chỉ tạo ra hai nơi phải sửa mỗi lần thêm trang.

              Trỏ tới trang ĐẦU TIÊN người này thật sự vào được: một người chỉ
              có `role:read` mà bị dẫn tới `/users` sẽ nhận 404 ngay ở cú bấm
              đầu tiên.
            */}
            {adminEntry && <NavLink href={adminEntry}>{t("admin")}</NavLink>}
          </nav>
        </div>

        <div className="flex items-center gap-1 sm:gap-3">
          <Button asChild size="icon-sm" variant="ghost" className="md:hidden">
            <Link href="/leaderboard" aria-label={t("leaderboard")} title={t("leaderboard")}>
              <Trophy className="size-5" aria-hidden />
            </Link>
          </Button>
          {user ? (
            <>
              <Link
                href="/profile"
                aria-label={t("profile")}
                className="flex flex-none items-center gap-2 text-sm font-medium text-content hover:text-brand"
              >
                <Avatar id={user.avatar} />
                <span className="max-w-32 truncate max-sm:hidden">{displayName}</span>
              </Link>
              {/* Màn hẹp: nút đăng xuất nằm ở trang hồ sơ. */}
              <form action={apiPath("/auth/logout")} method="POST" className="max-sm:hidden">
                <Button size="sm" variant="outline" type="submit">
                  {t("logout")}
                </Button>
              </form>
            </>
          ) : (
            <>
              {/* Người đã đăng nhập vào Cài đặt từ trang hồ sơ. */}
              <Button asChild size="icon-sm" variant="ghost">
                <Link href="/settings" aria-label={t("settings")} title={t("settings")}>
                  <Settings className="size-5" aria-hidden />
                </Link>
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link href="/login">{t("login")}</Link>
              </Button>
              {/* Màn hẹp không đủ chỗ; trang đăng nhập đã có link sang đăng ký. */}
              <Button asChild size="sm" className="max-sm:hidden">
                <Link href="/register">{t("register")}</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
