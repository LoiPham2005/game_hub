import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations("common.notFound");

  return (
    <main className="container">
      <div className="card" style={{ textAlign: "center", padding: 48 }}>
        <div className="badge badge-primary" style={{ marginBottom: 16 }}>
          404
        </div>
        <h1 style={{ fontSize: "1.6rem", fontWeight: 700, marginBottom: 8 }}>{t("title")}</h1>
        <p style={{ color: "var(--text-muted)", marginBottom: 24 }}>{t("description")}</p>
        <Button asChild>
          <Link href="/">{t("backHome")}</Link>
        </Button>
      </div>
    </main>
  );
}
