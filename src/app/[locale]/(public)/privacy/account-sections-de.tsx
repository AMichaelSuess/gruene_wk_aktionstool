import TextLink from "@/components/ui/TextLink";
import { LANGUAGE_COOKIE_MONTHS } from "@/i18n/locales";
import { DELETION_NOTICE_DAYS, DELETION_REMINDER_DAYS, INACTIVE_MONTHS } from "@/lib/account-cleanup-config";
import { ACCOUNT_LINK_HOURS, INVITATION_DAYS, LOGIN_LINK_MINUTES, RESET_LINK_HOURS } from "@/lib/login-link-config";

/**
 * The parts of the privacy policy about accounts, used by
 * privacy-policy-de.tsx. In a file of their own, so a test can record their
 * text. Whoever changes what an account stores, or a deadline, has to change
 * them too, in both languages.
 */
const HEADING = "font-headline text-xl font-bold text-primary case-ui mb-3";

function ContactAddress({ email }: { email: string }) {
  return (
    <TextLink href={`mailto:${email}`}>
      {email}
    </TextLink>
  );
}

export function AccountSections({ contactEmail }: { contactEmail: string }) {
  return (
    <>
      <section>
        <h2 className={HEADING}>Konto für Freiwillige</h2>
        <p className="mb-3">
          Um bei einer Aktion mitzumachen, brauchst du kein Konto. Wenn du möchtest, kannst du eins anlegen und
          darin deine Anmeldungen ansehen, ändern und absagen. Ein Konto entsteht nur, wenn du selbst auf „Konto
          anlegen“ tippst.
        </p>
        <p className="mb-2">In deinem Konto speichern wir:</p>
        <ul className="list-disc list-inside space-y-1 mb-3">
          <li>deinen Namen und deine E-Mail-Adresse</li>
          <li>deine Telefonnummer und deinen Signal-Nutzernamen, wenn du sie einträgst (freiwillig)</li>
          <li>die Sprache, in der wir dir schreiben (Deutsch oder Englisch)</li>
          <li>wann du das Konto angelegt und dich zuletzt angemeldet hast</li>
          <li>wann du eingewilligt hast und in welchen Text</li>
        </ul>
        <p className="mb-3">
          Mit deinem Namen, deiner E-Mail-Adresse, der Telefonnummer und dem Signal-Nutzernamen füllen wir das
          Anmeldeformular für Aktionen für dich aus. Unter „Mein Konto“ kannst du diese Angaben außer der
          E-Mail-Adresse jederzeit ändern oder entfernen.
        </p>
        <p className="mb-3">
          Zu deinem Konto zeigen wir dir die Anmeldungen, die unter derselben E-Mail-Adresse gemacht wurden. Bei
          welchen Aktionen du früher mitgemacht hast, speichern wir nicht: Anmeldungen löschen wir weiterhin 72 Stunden
          nach dem Ende der Aktion.
        </p>
        <p>
          Ein Passwort hast du nicht. Zum Anmelden schicken wir dir jedes Mal einen Link per E-Mail. Name und
          E-Mail-Adresse deines Kontos sehen nur unsere Admins. Die Telefonnummer und den Signal-Nutzernamen im Konto
          sieht nur du. Meldest du dich für eine Aktion an, gilt für die Angaben im Formular das Gleiche wie ohne Konto.
        </p>
      </section>

      <section>
        <h2 className={HEADING}>Konto für Expert*innen und Admins</h2>
        <p>
          Wer Aktionen verwaltet, hat ein Konto mit denselben Angaben, dazu Rolle, Team-Zuordnung und ein verschlüsselt
          gespeichertes Passwort. Beim Anmelden fragen wir nach dem Link aus der E-Mail auch das Passwort ab. Einen
          ähnlichen Link schicken wir, wenn ein Konto angelegt wird (er gilt {INVITATION_DAYS} Tage) oder jemand ein
          neues Passwort braucht ({RESET_LINK_HOURS} Stunden). Auch wenn das Passwort oder die E-Mail-Adresse eines
          Kontos geändert wurde, informieren wir die Person per E-Mail.
        </p>
      </section>

      <section>
        <h2 className={HEADING}>Ein Konto für mehrere Kreisverbände</h2>
        <p className="mb-3">
          Auch andere Kreisverbände können diese Anwendung nutzen, jeder auf seiner eigenen Website. Machst du bei mehreren
          mit, hast du dort überall dasselbe Konto. Zu einem weiteren Kreisverband gehört es erst, wenn du dich auf dessen
          Website anmeldest und zustimmst oder wenn dessen Admins dich einladen.
        </p>
        <p>
          Jeder Kreisverband sieht nur, dass du zu ihm gehörst, und nur die Anmeldungen für seine eigenen Aktionen. Zu
          welchen anderen Kreisverbänden dein Konto gehört, siehst nur du. Löschst du dein Konto, ist es bei allen weg.
          Entfernt dich ein Kreisverband, bleibt es bei den anderen bestehen.
        </p>
      </section>

      <section>
        <h2 className={HEADING}>Einwilligung in das Konto</h2>
        <p className="mb-3">
          Ein Konto zeigt, dass du unsere Partei unterstützt. Das ist eine Angabe zu deiner politischen Meinung, und die
          ist besonders geschützt. Deshalb speichern wir ein Konto nur mit deiner ausdrücklichen Einwilligung (Art. 6
          Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO). Du gibst sie mit dem Häkchen beim Anlegen des Kontos oder beim
          nächsten Anmelden. Das gilt für alle Konten, auch für die von Expert*innen und Admins.
        </p>
        <p>
          Die Einwilligung ist freiwillig, und du kannst sie jederzeit widerrufen. Als Freiwillige*r löschst du dafür
          dein Konto selbst: unter „Mein Konto“ mit dem Knopf „Konto löschen“. Als Expert*in oder Admin schreibst du uns
          an <ContactAddress email={contactEmail} />. Ohne Konto kannst du keine Aktionen mehr verwalten, aber weiter bei Aktionen
          mitmachen. Bis zum Widerruf bleibt die Verarbeitung rechtmäßig (Art. 7 Abs. 3 DSGVO).
        </p>
      </section>

      <section>
        <h2 className={HEADING}>E-Mails und Protokolle beim Anmelden</h2>
        <p className="mb-3">
          Wer auf der Seite „Anmelden“ eine E-Mail-Adresse eingibt, bekommt dorthin einen Link, auch wenn es zu der
          Adresse noch kein Konto gibt. Der Link gilt {LOGIN_LINK_MINUTES} Minuten. Dafür speichern wir die E-Mail-Adresse
          und eine Prüfsumme des Links. Beides löschen wir beim Anmelden, sonst automatisch nach Ablauf des Links. Hat
          jemand anderes deine Adresse eingegeben, kannst du die E-Mail ignorieren: Es entsteht kein Konto.
        </p>
        <p className="mb-3">
          Meldest du dich ohne Konto für eine Aktion an, steht auch in der Bestätigungs-E-Mail ein Link, mit dem du ein
          Konto anlegen kannst. Er gilt {ACCOUNT_LINK_HOURS} Stunden, und wir speichern dafür dasselbe. Öffnest du ihn,
          sind die Angaben aus deiner Anmeldung schon eingetragen. In ein Konto übernehmen wir sie erst, wenn du auf
          „Konto anlegen“ tippst.
        </p>
        <p>
          Zum Schutz vor Missbrauch protokolliert unser Server, wann und von welcher IP-Adresse Links angefordert
          wurden und wann sich jemand angemeldet oder es vergeblich versucht hat. Er protokolliert auch, welches Konto
          Daten exportiert oder etwas geändert hat, zum Beispiel Aktionen, Teams oder Konten. Dabei steht im Protokoll die
          Nummer des Kontos, nicht der Name. Rechtsgrundlage ist unser berechtigtes Interesse, die Konten und die Daten der Freiwilligen vor unbefugtem Zugriff zu schützen (Art. 6 Abs. 1 lit. f
          DSGVO).
        </p>
      </section>
    </>
  );
}

export function AccountRetention() {
  return (
    <>
      <p className="mb-3">
        <strong>Dein Konto als Freiwillige*r</strong> speichern wir, bis du es löschst. Alle Angaben darin sind dann
        sofort weg. Deine Anmeldungen für Aktionen bleiben bestehen, bis du dich abmeldest oder sie 72 Stunden nach der
        Aktion gelöscht werden. Hast du früher als Expert*in Aktionen angelegt, bleiben diese Aktionen ohne deinen Namen
        erhalten; bist du dort als Ansprechperson eingetragen, bleibt dieser Eintrag stehen. Schreib uns, wenn wir ihn
        ändern sollen.
      </p>
      <p className="mb-2">
        <strong>Konten, die niemand mehr benutzt, löschen wir.</strong> Das geschieht nie ohne Ankündigung:
      </p>
      <ul className="list-disc list-inside space-y-1 mb-3">
        <li>
          Hast du dich {INACTIVE_MONTHS} Monate lang nicht angemeldet, schreiben wir dir eine E-Mail. Darin steht, an
          welchem Tag wir dein Konto löschen: {DELETION_NOTICE_DAYS} Tage später.
        </li>
        <li>{DELETION_REMINDER_DAYS} Tage vor diesem Tag erinnern wir dich noch einmal.</li>
        <li>
          Möchtest du das Konto behalten, tippst du in der E-Mail auf „Konto behalten“ oder meldest dich einfach an. Dann
          bleibt es weitere {INACTIVE_MONTHS} Monate.
        </li>
        <li>Hören wir nichts von dir, löschen wir das Konto an dem genannten Tag.</li>
      </ul>
      <p>
        <strong>Dein Konto als Expert*in oder Admin</strong> löschen wir mit deinen Team-Zuordnungen, sobald du bei uns
        keine Aktionen mehr verwaltest, oder früher, wenn du uns darum bittest. Aktionen, die du angelegt hast, bleiben ohne
        deinen Namen erhalten.
      </p>
    </>
  );
}

export function AccountCookies() {
  return (
    <>
      <p>
        Diese Website verwendet keine Tracking-Cookies. Wenn du ohne Konto mitmachst, setzen wir überhaupt keine Cookies.
      </p>
      <p className="mt-3">
        Nur wenn du dich bei deinem Konto anmeldest, setzen wir technisch notwendige Cookies: ein Sitzungs-Cookie mit der
        verschlüsselten Anmeldung und, während des Anmeldens, Cookies zum Schutz vor gefälschten Anfragen. Sie werden nicht
        zur Verfolgung genutzt. Das Sitzungs-Cookie bleibt auch nach dem Schließen des Browsers erhalten: Du bleibst 7 Tage
        angemeldet. Beim Abmelden wird das Cookie gelöscht.
      </p>
      <p className="mt-3">
        Wählst du unter „Mein Konto“ eine Sprache für diese Website, merken wir sie uns auch in einem Cookie. Es enthält nur
        die gewählte Sprache und bleibt {LANGUAGE_COOKIE_MONTHS} Monate erhalten, auch nach dem Abmelden.
      </p>
    </>
  );
}
