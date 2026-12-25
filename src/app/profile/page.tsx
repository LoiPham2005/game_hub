import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, History, MonitorSmartphone, Palette, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { apiPath } from "@/lib/api/version";
import { requireUser } from "@/lib/auth";
import { playerFromUser } from "@/lib/game-player";
import { ProfileForm } from "./profile-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.profile");
  return { title: t("title") };
}

const LINKS = [
  { href: "/history", label: "history", Icon: History },
  { href: "/security", label: "security", Icon: ShieldCheck },
  { href: "/sessions", label: "sessions", Icon: MonitorSmartphone },
  { href: "/settings", label: "settings", Icon: Palette },
] as const;

export default async function ProfilePage() {
  const user = await requireUser("/profile");
  const [t, tNav] = await Promise.all([
    getTranslations("account.profile"),
    getTranslations("common.nav"),
  ]);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <h1 className="mb-6 text-4xl font-extrabold">{t("title")}</h1>
      <ProfileForm initial={{ fullName: playerFromUser(user).name, avatar: user.avatar }} />

      <h2 className="mt-10 mb-4 text-2xl">{t("account")}</h2>
      <ul className="panel divide-y divide-line !py-1">
        {LINKS.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex items-center gap-3 py-3.5 font-semibold hover:text-brand"
            >
              <Icon className="size-5 flex-none text-muted" aria-hidden="true" />
              <span className="flex-1">{t(label)}</span>
              <ChevronRight className="size-4 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <form action={apiPath("/auth/logout")} method="POST" className="mt-4 sm:hidden">
        <Button type="submit" variant="outline" size="lg" className="w-full">
          {tNav("logout")}
        </Button>
      </form>
    </main>
  );
}
