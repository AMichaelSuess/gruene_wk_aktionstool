import { districtConfig } from "@/lib/district-config";
import { INVITATION_DAYS, LOGIN_LINK_MINUTES, RESET_LINK_HOURS } from "@/lib/login-link-config";

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12 hyphens-auto wrap-break-word">
      <h1 className="font-headline text-3xl font-bold text-primary case-ui mb-2">
        Datenschutzerklärung
      </h1>

      <div className="bg-white rounded-card border-ui border-line p-6 md:p-8 space-y-6 shadow-ui leading-relaxed">

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Verantwortliche Stelle
          </h2>
          <p>
            {districtConfig.orgLegalName}<br />
            {districtConfig.addressStreet}<br />
            {districtConfig.addressPostalCode} {districtConfig.addressCity}<br />
            E-Mail: {districtConfig.contactEmail}
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Datenschutzbeauftragte*r
          </h2>
          <p className="mb-2">
            Den Datenschutzbeauftragten für {districtConfig.orgFullName} erreichst du unter:
          </p>
          <p>
            {districtConfig.dpoName}<br />
            {districtConfig.dpoStreet}<br />
            {districtConfig.dpoPostalCode} {districtConfig.dpoCity}
            {districtConfig.dpoEmail && (
              <>
                <br />
                E-Mail:{" "}
                <a href={`mailto:${districtConfig.dpoEmail}`} className="text-primary underline">
                  {districtConfig.dpoEmail}
                </a>
              </>
            )}
            {districtConfig.dpoPhone && (
              <>
                <br />
                Tel.: {districtConfig.dpoPhone}
              </>
            )}
            {districtConfig.dpoContactUrl && (
              <>
                <br />
                Kontakt:{" "}
                <a
                  href={districtConfig.dpoContactUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline"
                >
                  Kontaktformular
                </a>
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
            <a href={`mailto:${districtConfig.contactEmail}`} className="text-primary underline">
              {districtConfig.contactEmail}
            </a>{" "}
            oder über den Abmeldelink in deiner Bestätigungs-E-Mail. Der Widerruf berührt nicht die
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
          <p className="font-bold mb-1">Hosting</p>
          <p className="mb-3">
            {districtConfig.hostingProvider}<br />
            {districtConfig.hostingAddress}<br />
            Serverstandort: {districtConfig.hostingLocation}<br />
            <a
              href={districtConfig.hostingPrivacyUrl}
              className="text-primary underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {districtConfig.hostingPrivacyUrl}
            </a>
          </p>
          <p className="font-bold mb-1">E-Mail-Versand</p>
          <p>
            {districtConfig.emailProvider}<br />
            <a
              href={districtConfig.emailProviderPrivacyUrl}
              className="text-primary underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {districtConfig.emailProviderPrivacyUrl}
            </a>
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Kartendarstellung
          </h2>
          <p className="mb-3">
            Auf der Startseite zeigen wir die Orte der Aktionen auf einer Karte. Die Kartenbilder
            lädt dein Browser direkt vom Kartendienst {districtConfig.mapTileProvider}. Dabei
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
            <a
              href={districtConfig.mapTileProviderPrivacyUrl}
              className="text-primary underline break-all"
              target="_blank"
              rel="noopener noreferrer"
            >
              {districtConfig.mapTileProviderPrivacyUrl}
            </a>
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
            <a
              href="https://policies.google.com/privacy"
              className="text-primary underline break-all"
              target="_blank"
              rel="noopener noreferrer"
            >
              https://policies.google.com/privacy
            </a>
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Login von Expert*innen und Administrator*innen
          </h2>
          <p className="mb-3">
            Wer Aktionen verwaltet, hat ein Konto mit Name, E-Mail-Adresse, Rolle, Team-Zuordnung und
            einem verschlüsselt gespeicherten Passwort. Für den Login schicken wir eine E-Mail mit
            einem Link an diese Adresse; danach wird das Passwort abgefragt. Der Link
            gilt {LOGIN_LINK_MINUTES} Minuten. Die dafür gespeicherten Angaben (E-Mail-Adresse und eine
            Prüfsumme des Links) löschen wir beim Login, sonst automatisch nach Ablauf des Links.
            Einen ähnlichen Link schicken wir, wenn ein Konto angelegt wird (er gilt {INVITATION_DAYS} Tage)
            oder jemand ein neues Passwort braucht ({RESET_LINK_HOURS} Stunden). Auch wenn das Passwort oder
            die E-Mail-Adresse eines Kontos geändert wurde, informieren wir die Person per E-Mail.
          </p>
          <p>
            Zum Schutz vor Missbrauch protokolliert unser Server Logins und fehlgeschlagene
            Login-Versuche mit Zeitpunkt und IP-Adresse. Rechtsgrundlage ist unser berechtigtes
            Interesse, die Daten der Freiwilligen vor unbefugtem Zugriff zu schützen (Art. 6 Abs. 1
            lit. f DSGVO).
          </p>
        </section>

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
            Deine Anmeldedaten (Vorname, Nachname, E-Mail-Adresse, Telefonnummer, Signal-Name)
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
          <p>
            Nutzer-Accounts der Expert*innen und Administrator*innen sowie Team-Zuordnungen werden
            spätestens am {districtConfig.accountDeletionDate} gelöscht.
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
          <p>
            Diese Website verwendet keine Tracking-Cookies. Wenn du dich nur für Aktionen anmeldest,
            setzen wir überhaupt keine Cookies.
          </p>
          <p className="mt-3">
            Nur beim Login von Expert*innen und Administrator*innen setzen wir technisch
            notwendige Cookies: ein Sitzungs-Cookie mit der verschlüsselten Anmeldung und, während
            des Logins, Cookies zum Schutz vor gefälschten Anfragen. Sie werden nicht zur
            Verfolgung genutzt. Das Sitzungs-Cookie bleibt auch nach dem Schließen des Browsers
            erhalten: Eine Sitzung endet 7 Tage nach dem Login. Beim Abmelden wird das Cookie
            gelöscht.
          </p>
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
            <li>Selbstabmeldung über den Link in der Bestätigungs-E-Mail</li>
            <li>Beschwerde bei einer Aufsichtsbehörde (Art. 77 DSGVO)</li>
          </ul>
          <p>
            Zur Ausübung deiner Rechte wende dich an:{" "}
            <a href={`mailto:${districtConfig.contactEmail}`} className="text-primary underline">
              {districtConfig.contactEmail}
            </a>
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
            {districtConfig.supervisoryAuthorityName}<br />
            {districtConfig.supervisoryAuthorityStreet}<br />
            {districtConfig.supervisoryAuthorityPostalCode} {districtConfig.supervisoryAuthorityCity}<br />
            Telefon: {districtConfig.supervisoryAuthorityPhone}<br />
            E-Mail:{" "}
            <a href={`mailto:${districtConfig.supervisoryAuthorityEmail}`} className="text-primary underline">
              {districtConfig.supervisoryAuthorityEmail}
            </a>
            <br />
            <a
              href={districtConfig.supervisoryAuthorityUrl}
              className="text-primary underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {districtConfig.supervisoryAuthorityUrl}
            </a>
          </p>
        </section>

        <section>
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">
            Kontakt bei Datenschutzfragen
          </h2>
          <p>
            Bei Fragen zum Datenschutz wende dich an:{" "}
            <a href={`mailto:${districtConfig.contactEmail}`} className="text-primary underline">
              {districtConfig.contactEmail}
            </a>
          </p>
        </section>

        <p className="text-sm text-gray-500 border-t-ui border-line pt-4">
          {districtConfig.orgLegalName} · Stand: {districtConfig.privacyPolicyDate}
        </p>
      </div>
    </div>
  );
}
