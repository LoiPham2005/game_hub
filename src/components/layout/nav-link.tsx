"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavHref = "/" | "/leaderboard" | "/history" | "/users" | "/roles";

export function NavLink({ href, children }: { href: NavHref; children: React.ReactNode }) {
  const pathname = usePathname();
  // Trang của từng game thuộc về mục Trang chủ.
  const active =
    href === "/" ? pathname === "/" || pathname.startsWith("/games") : pathname === href;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className="rounded-token-md px-3 py-2 text-sm font-semibold text-muted transition-colors hover:text-content aria-[current]:bg-elevated aria-[current]:text-content"
    >
      {children}
    </Link>
  );
}
