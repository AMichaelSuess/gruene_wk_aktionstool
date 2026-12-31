import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getPageSettings } from "@/lib/page-settings";
import Card from "@/components/ui/Card";
import TextLink from "@/components/ui/TextLink";

/** What an archived chapter shows instead of its pages, see src/proxy.ts */
export default async function ClosedPage() {
  const chapter = await getPageSettings();
  if (!chapter.archived) notFound();
  const t = await getTranslations("public.closed");
  return (
    <div className="max-w-2xl mx-auto px-4 py-12 text-center">
      <Card size="lg" elevation="brand">
        <h1 className="font-headline font-bold text-primary text-2xl case-ui mb-2">{t("title")}</h1>
        <p className="text-ink mt-2">{t("text", { chapter: chapter.fullName })}</p>
        <p className="text-ink mt-2">{t("unsubscribe")}</p>
        <p className="text-ink mt-2">
          {t.rich("contact", {
            email: chapter.contactEmail,
            mail: (text) => <TextLink href={`mailto:${chapter.contactEmail}`}>{text}</TextLink>,
          })}
        </p>
      </Card>
    </div>
  );
}
