import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFoundPage() {
  const t = await getTranslations("public.notFound");
  return (
    <div className="max-w-2xl mx-auto px-4 py-12 text-center">
      <div className="bg-white rounded-card border-ui border-line p-8 shadow-ui-brand-lg">
        <h1 className="font-headline font-bold text-primary text-2xl case-ui mb-2">{t("title")}</h1>
        <p className="text-ink mt-2">{t("text")}</p>
        <Link href="/" className="mt-6 inline-block text-primary hover:underline font-bold">
          {t("toStart")}
        </Link>
      </div>
    </div>
  );
}
