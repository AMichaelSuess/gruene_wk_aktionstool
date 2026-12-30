import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getPageSettings } from "@/lib/page-settings";

/** What an archived chapter shows instead of its pages, see src/proxy.ts */
export default async function ClosedPage() {
  const chapter = await getPageSettings();
  if (!chapter.archived) notFound();
  const t = await getTranslations("public.closed");
  return (
    <div className="max-w-2xl mx-auto px-4 py-12 text-center">
      <div className="bg-white rounded-card border-ui border-line p-8 shadow-ui-brand-lg">
        <h1 className="font-headline font-bold text-primary text-2xl case-ui mb-2">{t("title")}</h1>
        <p className="text-ink mt-2">{t("text", { chapter: chapter.fullName })}</p>
        <p className="text-ink mt-2">{t("unsubscribe")}</p>
        <p className="text-ink mt-2">
          {t.rich("contact", {
            email: chapter.contactEmail,
            mail: (text) => <a href={`mailto:${chapter.contactEmail}`} className="text-primary underline">{text}</a>,
          })}
        </p>
      </div>
    </div>
  );
}
