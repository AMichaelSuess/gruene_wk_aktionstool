import { getTranslations } from "next-intl/server";
import Card from "@/components/ui/Card";
import TextLink from "@/components/ui/TextLink";

export default async function NotFoundPage() {
  const t = await getTranslations("public.notFound");
  return (
    <div className="max-w-2xl mx-auto px-4 py-12 text-center">
      <Card size="lg" elevation="brand">
        <h1 className="font-headline font-bold text-primary text-2xl case-ui mb-2">{t("title")}</h1>
        <p className="text-ink mt-2">{t("text")}</p>
        <TextLink href="/" strong className="mt-6 inline-block">
          {t("toStart")}
        </TextLink>
      </Card>
    </div>
  );
}
