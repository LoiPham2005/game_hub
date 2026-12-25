import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * Chữ G đi như đường chạy trên bàn cờ, quân vàng đứng ở góc.
 *
 * Màu cố định, không theo màu chủ đạo người dùng chọn: logo phải giống hệt icon trên tab
 * (`src/app/icon.svg`). Sửa hình ở đây thì sửa cả file đó và các PNG trong `public/icons`.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#1d4ea8" />
      <path
        d="M33 17H26a9 9 0 0 0-9 9v12a9 9 0 0 0 9 9h12a9 9 0 0 0 9-9v-4H35"
        fill="none"
        stroke="#fff"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="47" cy="17" r="7" fill="#ffc42e" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex flex-none items-center gap-2.5 select-none", className)}>
      <LogoMark className="size-9" />
      <span className="font-display text-xl leading-none font-extrabold whitespace-nowrap text-content">
        Góc Chơi
      </span>
    </Link>
  );
}
