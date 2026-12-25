import Link from "next/link";
import { useTranslations } from "next-intl";

export function Footer() {
  const t = useTranslations("common");
  return (
    <footer className="mt-16 border-t border-line px-4 py-8 text-center text-sm text-muted">
      {/* Thanh điều hướng trên header ẩn ở màn hẹp, nên đây là lối vào trên điện thoại. */}
      <nav className="mb-3 flex justify-center gap-6 md:hidden">
        <Link href="/leaderboard" className="py-2 underline underline-offset-4">
          {t("nav.leaderboard")}
        </Link>
        <Link href="/history" prefetch={false} className="py-2 underline underline-offset-4">
          {t("nav.history")}
        </Link>
      </nav>
      {t("footer.copyright", { year: new Date().getFullYear() })}
    </footer>
  );
}
