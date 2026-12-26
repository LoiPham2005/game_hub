import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WheelLoader } from "@/components/wheel/wheel-loader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("wheel");
  return { title: t("title"), description: t("tagline") };
}

export default async function WheelPage() {
  const t = await getTranslations("wheel");
  return (
    <main className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6 lg:px-8">
      <h1 className="mb-4 text-2xl font-extrabold">{t("title")}</h1>
      <WheelLoader />
    </main>
  );
}
