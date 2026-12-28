import TranslationNote from "../TranslationNote";
import type { ChapterInfo } from "@/lib/chapter";

/** Translation of imprint-de.tsx, which is the binding version */
export default function ImprintEn({ chapter }: { chapter: ChapterInfo }) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="font-headline text-3xl font-bold text-primary case-ui mb-8">
        Imprint
      </h1>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 md:p-8 space-y-6 text-gray-700 leading-relaxed">
        <TranslationNote page="/imprint" />

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Information required by § 5 of the German Digital Services Act (Digitale-Dienste-Gesetz, DDG)
          </h2>
          <p>
            {chapter.legalName}<br />
            {chapter.addressStreet}<br />
            {chapter.addressPostalCode} {chapter.addressCity} <br />
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Contact
          </h2>
          <p>
            Email: {chapter.contactEmail}<br />
            Website: {chapter.websiteUrl}
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Responsible for the content under § 18(2) of the German Interstate Media Treaty (Medienstaatsvertrag, MStV)
          </h2>
          <p>
            {chapter.responsibleBody}<br />
            {chapter.addressStreet}<br />
            {chapter.addressPostalCode} {chapter.addressCity}
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Disclaimer
          </h2>
          <p>
            Although we check content carefully, we accept no liability for the
            content of external links. Only the operators of the linked pages are
            responsible for the content of those pages.
          </p>
        </section>
      </div>
    </div>
  );
}
