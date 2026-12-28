import type { ChapterInfo } from "@/lib/chapter";

/** Whoever changes this text has to change imprint-en.tsx too */
export default function ImprintDe({ chapter }: { chapter: ChapterInfo }) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="font-headline text-3xl font-bold text-primary case-ui mb-8">
        Impressum
      </h1>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 md:p-8 space-y-6 text-gray-700 leading-relaxed">
        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Angaben gemäß § 5 TMG
          </h2>
          <p>
            {chapter.legalName}<br />
            {chapter.addressStreet}<br />
            {chapter.addressPostalCode} {chapter.addressCity} <br />
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Kontakt
          </h2>
          <p>
            E-Mail: {chapter.contactEmail}<br />
            Website: {chapter.websiteUrl}
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Verantwortlich für den Inhalt nach § 55 Abs. 2 RStV
          </h2>
          <p>
            {chapter.responsibleBody}<br />
            {chapter.addressStreet}<br />
            {chapter.addressPostalCode} {chapter.addressCity}
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Haftungsausschluss
          </h2>
          <p>
            Trotz sorgfältiger inhaltlicher Kontrolle übernehmen wir keine Haftung
            für die Inhalte externer Links. Für den Inhalt der verlinkten Seiten sind
            ausschließlich deren Betreiber verantwortlich.
          </p>
        </section>
      </div>
    </div>
  );
}
