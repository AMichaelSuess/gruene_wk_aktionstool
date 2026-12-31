import Card from "@/components/ui/Card";
import TextLink from "@/components/ui/TextLink";
import type { ChapterInfo } from "@/lib/chapter";
import type { operatorOf, PLATFORM } from "@/lib/platform-config";
import { AccountCookies, AccountRetention, AccountSections } from "./account-sections-de";

const MAP_TILE_PROVIDER = "FOSSGIS e.V. (OpenStreetMap Deutschland), Server in Deutschland und Finnland";

export interface PrivacyPolicyProps {
  chapter: ChapterInfo;
  platform: Omit<typeof PLATFORM, "operator">;
  /** Who runs the app for the chapter; null if the chapter does it itself */
  operator: ReturnType<typeof operatorOf>;
  /** Month and year of the text */
  date: string;
}

/** Whoever changes this text has to change privacy-policy-en.tsx too */
export default function PrivacyPolicyDe({ chapter, platform, operator, date }: PrivacyPolicyProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12 hyphens-auto wrap-break-word">
      <h1 className="font-headline text-3xl font-bold text-primary case-ui mb-2">
        Datenschutzerklärung
      </h1>

      <Card size="lg" className="space-y-6 leading-relaxed">

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Verantwortliche Stelle
          </h2>
          <p>
            {chapter.legalName}<br />
            {chapter.addressStreet}<br />
            {chapter.addressPostalCode} {chapter.addressCity}<br />
            E-Mail: {chapter.contactEmail}
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Datenschutzbeauftragte*r
          </h2>
          <p className="mb-2">
            Den Datenschutzbeauftragten für {chapter.fullName} erreichst du unter:
          </p>
          <p>
            {chapter.dpo.name}<br />
            {chapter.dpo.street}<br />
            {chapter.dpo.postalCode} {chapter.dpo.city}
            {chapter.dpo.email && (
              <>
                <br />
                E-Mail:{" "}
                <TextLink href={`mailto:${chapter.dpo.email}`}>
                  {chapter.dpo.email}
                </TextLink>
              </>
            )}
            {chapter.dpo.phone && (
              <>
                <br />
                Tel.: {chapter.dpo.phone}
              </>
            )}
            {chapter.dpo.contactUrl && (
              <>
                <br />
                Kontakt:{" "}
                <TextLink
                  href={chapter.dpo.contactUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Kontaktformular
                </TextLink>
              </>
            )}
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Erhobene Daten und Zweck der Verarbeitung
          </h2>
          <p className="mb-2">
            Bei der Anmeldung zu Wahlkampfaktionen werden folgende personenbezogene Daten erhoben
            und ausschließlich zur Koordination dieser Aktionen genutzt:
          </p>
          <ul className="list-disc list-inside space-y-1 mb-3">
            <li>Vorname und Nachname</li>
            <li>E-Mail-Adresse</li>
            <li>Telefonnummer (alternativ: Signal-Nutzername)</li>
            <li>Signal-Name (optional)</li>
            <li>
              Sprache der Seite, auf der du dich anmeldest (Deutsch oder Englisch), damit wir dir in dieser Sprache
              schreiben
            </li>
          </ul>
          <p className="mb-2">Die Daten werden konkret verwendet für:</p>
          <ul className="list-disc list-inside space-y-1">
            <li>Bestätigung und Erinnerung der Anmeldung per E-Mail</li>
            <li>Benachrichtigung bei Änderungen oder Absagen von Aktionen</li>
            <li>Koordination der Aktionen durch die zuständigen Ansprechpersonen</li>
          </ul>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Rechtsgrundlage
          </h2>
          <p className="mb-3">
            Die Verarbeitung erfolgt auf Grundlage deiner Einwilligung gemäß Art. 6 Abs. 1 lit. a
            DSGVO, die du durch das Setzen des Häkchens im Anmeldeformular erteilst.
          </p>
          <p>
            Du kannst deine Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen – formlos
            per E-Mail an{" "}
            <TextLink href={`mailto:${chapter.contactEmail}`}>
              {chapter.contactEmail}
            </TextLink>{" "}
            oder über den Abmeldelink in deiner Bestätigungs-E-Mail. Mit einem Konto geht das auch unter
            „Meine Anmeldungen“. Der Widerruf berührt nicht die
            Rechtmäßigkeit der bis dahin erfolgten Verarbeitung (Art. 7 Abs. 3 DSGVO).
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Empfänger und Auftragsverarbeiter
          </h2>
          <p className="mb-3">
            Deine Daten werden nicht an Dritte verkauft oder zu anderen Zwecken weitergegeben. Zur
            technischen Bereitstellung dieser Plattform setzen wir folgende Dienstleister als
            Auftragsverarbeiter ein, mit denen Auftragsverarbeitungsverträge gemäß Art. 28 DSGVO
            geschlossen wurden:
          </p>
          {operator && (
            <>
              <p className="font-bold mb-1">Betrieb der Plattform</p>
              <p className="mb-3">
                {operator.name}<br />
                {operator.address}<br />
                Betreibt diese Plattform in unserem Auftrag gemeinsam für mehrere Kreisverbände. Wer dort die
                Plattform betreut, hat Zugriff auf alle Daten, um sie einzurichten, zu warten und uns zu helfen. Unsere
                E-Mails werden von der Adresse des Betreibers verschickt; kann eine nicht zugestellt werden, geht die
                Meldung darüber an sein Postfach.
              </p>
            </>
          )}
          <p className="font-bold mb-1">Hosting</p>
          <p className="mb-3">
            {platform.hostingProvider}<br />
            {platform.hostingAddress}<br />
            Serverstandort: {platform.hostingLocation}<br />
            <TextLink
              href={platform.hostingPrivacyUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {platform.hostingPrivacyUrl}
            </TextLink>
          </p>
          <p className="font-bold mb-1">Speicherung der Sicherungskopien</p>
          <p className="mb-3">
            {platform.backupProvider}<br />
            {platform.backupAddress}<br />
            Serverstandort: {platform.backupLocation}<br />
            <TextLink
              href={platform.backupPrivacyUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {platform.backupPrivacyUrl}
            </TextLink>
          </p>
          <p className="font-bold mb-1">E-Mail-Versand</p>
          <p>
            {platform.emailProvider}<br />
            <TextLink
              href={platform.emailProviderPrivacyUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {platform.emailProviderPrivacyUrl}
            </TextLink>
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Kartendarstellung
          </h2>
          <p className="mb-3">
            Auf der Startseite zeigen wir die Orte der Aktionen auf einer Karte. Die Kartenbilder
            lädt dein Browser direkt vom Kartendienst {MAP_TILE_PROVIDER}. Dabei
            erhält der Kartendienst deine IP-Adresse, Angaben zu deinem Browser, die Adresse
            unserer Website und den Zeitpunkt des Abrufs. Ohne diese Übermittlung kann die Karte
            nicht angezeigt werden. Der Kartendienst setzt keine Cookies.
          </p>
          <p className="mb-3">
            Rechtsgrundlage ist unser berechtigtes Interesse, die Orte der Aktionen anschaulich
            darzustellen (Art. 6 Abs. 1 lit. f DSGVO). Für die Verarbeitung beim Kartendienst ist
            dieser selbst verantwortlich. Näheres in seiner Datenschutzerklärung:
          </p>
          <p>
            <TextLink
              href={platform.mapTileProviderPrivacyUrl}
              className="break-all"
              target="_blank"
              rel="noopener noreferrer"
            >
              {platform.mapTileProviderPrivacyUrl}
            </TextLink>
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Kalendereintrag
          </h2>
          <p className="mb-3">
            Nach der Anmeldung und in der Bestätigungs-E-Mail bieten wir dir an, eine Aktion in
            deinen Kalender einzutragen. Die Kalenderdatei (Endung .ics) erstellt unser Server.
            Sie enthält nur Angaben zur Aktion (Titel, Beschreibung, Zeit, Ort; in der E-Mail
            zusätzlich die Kontaktdaten der Ansprechperson), keine Angaben zu dir. Dabei wird
            nichts an Dritte übermittelt.
          </p>
          <p>
            Wenn du auf „Google Kalender“ tippst, öffnet dein Browser die Seite von Google
            (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland) und übergibt
            ihr Titel, Beschreibung, Zeit und Ort der Aktion. Name und E-Mail-Adresse geben wir
            nicht weiter. Google erhält dabei aber deine IP-Adresse und kann den Termin deinem
            Google-Konto zuordnen; Daten können dabei auch in die USA übermittelt werden. Das
            geschieht nur, wenn du diesen Knopf selbst nutzt. Für die Verarbeitung bei Google ist
            Google verantwortlich:{" "}
            <TextLink
              href="https://policies.google.com/privacy"
              className="break-all"
              target="_blank"
              rel="noopener noreferrer"
            >
              https://policies.google.com/privacy
            </TextLink>
          </p>
        </section>

        <AccountSections contactEmail={chapter.contactEmail} />

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Übermittlung in Drittländer
          </h2>
          <p>
            Eine Übermittlung deiner Daten in Länder außerhalb der Europäischen Union oder des
            Europäischen Wirtschaftsraums findet durch uns nicht statt. Nur wenn du selbst den
            Knopf „Google Kalender“ nutzt, kann Google Daten in die USA übermitteln (siehe
            „Kalendereintrag“).
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Speicherdauer und Löschung
          </h2>
          <p className="mb-3">
            Deine Anmeldedaten (Vorname, Nachname, E-Mail-Adresse, Telefonnummer, Signal-Name, Sprache)
            werden <strong>72 Stunden nach Ende der jeweiligen Aktion automatisch gelöscht</strong>.
            Anschließend werden ausschließlich anonymisierte Gesamtzahlen (Anzahl der Anmeldungen
            pro Aktion) zu statistischen Zwecken gespeichert. Aus diesen Zahlen ist kein Rückschluss
            auf einzelne Personen möglich.
          </p>
          <p className="mb-3">
            Zu jeder E-Mail, die wir verschicken, speichern wir ein kurzes Versandprotokoll
            (E-Mail-Adresse, Art der Nachricht, Zeitpunkt; bei einer Abmeldung auch deinen Namen).
            Diese Versandprotokolle werden <strong>nach 7 Tagen automatisch gelöscht</strong>.
          </p>
          <p className="mb-3">
            Die Protokolle unseres Servers, zum Beispiel über Anmeldungen bei Konten mit der IP-Adresse,
            werden <strong>nach 90 Tagen automatisch gelöscht</strong>.
          </p>
          <AccountRetention />
          <p className="mt-3">
            Damit bei einer Störung nichts verloren geht, machen wir jeden Tag eine Sicherungskopie der Datenbank. Gelöschte
            Daten, auch die aus einem gelöschten Konto, stehen deshalb noch eine Zeit lang in älteren Sicherungskopien.
            Diese werden <strong>nach rund 30 Tagen automatisch gelöscht</strong>. Wir benutzen sie nur, um die Datenbank
            wiederherzustellen. Daten, die bis dahin schon gelöscht waren, löschen wir danach erneut.
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Automatisierte Entscheidungsfindung
          </h2>
          <p>
            Es findet keine automatisierte Entscheidungsfindung einschließlich Profiling im Sinne
            von Art. 22 DSGVO statt.
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Cookies
          </h2>
          <AccountCookies />
          <p className="mt-3">
            Wer beim Login „Auf diesem Gerät 30 Tage lang nur nach dem Passwort fragen“ ankreuzt,
            bekommt ein weiteres Cookie. Es enthält die Nummer des Kontos und ein Ablaufdatum und
            ist gegen Fälschung geschützt. Damit entfällt auf diesem Gerät 30 Tage lang die E-Mail
            beim Login. Es bleibt auch nach dem Abmelden erhalten und gilt nicht mehr, sobald das
            Passwort oder die E-Mail-Adresse des Kontos geändert wird.
          </p>
          <p className="mt-3">
            Im internen Bereich merkt sich
            dein Browser außerdem die gewählten Filter (im lokalen Speicher des Browsers); diese
            Angaben werden nicht an uns übertragen.
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Deine Rechte
          </h2>
          <p className="mb-2">
            Dir stehen gegenüber der verantwortlichen Stelle folgende Rechte zu:
          </p>
          <ul className="list-disc list-inside space-y-1 mb-3">
            <li>Auskunft (Art. 15 DSGVO)</li>
            <li>Berichtigung (Art. 16 DSGVO)</li>
            <li>Löschung (Art. 17 DSGVO)</li>
            <li>Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
            <li>Datenübertragbarkeit (Art. 20 DSGVO)</li>
            <li>Widerruf der Einwilligung (Art. 7 Abs. 3 DSGVO)</li>
            <li>Selbstabmeldung über den Link in der Bestätigungs-E-Mail oder unter „Meine Anmeldungen“</li>
            <li>Beschwerde bei einer Aufsichtsbehörde (Art. 77 DSGVO)</li>
          </ul>
          <p>
            Zur Ausübung deiner Rechte wende dich an:{" "}
            <TextLink href={`mailto:${chapter.contactEmail}`}>
              {chapter.contactEmail}
            </TextLink>
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Zuständige Aufsichtsbehörde
          </h2>
          <p className="mb-2">
            Du hast das Recht, dich bei der zuständigen Datenschutzaufsichtsbehörde zu beschweren:
          </p>
          <p>
            {chapter.supervisoryAuthorityName}<br />
            {chapter.supervisoryAuthorityStreet}<br />
            {chapter.supervisoryAuthorityPostalCode} {chapter.supervisoryAuthorityCity}<br />
            Telefon: {chapter.supervisoryAuthorityPhone}<br />
            E-Mail:{" "}
            <TextLink href={`mailto:${chapter.supervisoryAuthorityEmail}`}>
              {chapter.supervisoryAuthorityEmail}
            </TextLink>
            <br />
            <TextLink
              href={chapter.supervisoryAuthorityUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {chapter.supervisoryAuthorityUrl}
            </TextLink>
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Kontakt bei Datenschutzfragen
          </h2>
          <p>
            Bei Fragen zum Datenschutz wende dich an:{" "}
            <TextLink href={`mailto:${chapter.contactEmail}`}>
              {chapter.contactEmail}
            </TextLink>
          </p>
        </section>

        <p className="text-sm text-gray-500 border-t-ui border-line pt-4">
          {chapter.legalName} · Stand: {date}
        </p>
      </Card>
    </div>
  );
}
