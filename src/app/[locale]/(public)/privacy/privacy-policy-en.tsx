import Card from "@/components/ui/Card";
import TranslationNote from "../TranslationNote";
import { AccountCookies, AccountRetention, AccountSections } from "./account-sections-en";
import { ExternalLink, MailLink, Section } from "./parts";
import type { PrivacyPolicyProps } from "./privacy-policy-de";

const MAP_TILE_PROVIDER = "FOSSGIS e.V. (OpenStreetMap Germany), servers in Germany and Finland";

/** Translation of privacy-policy-de.tsx, which is the binding version */
export default function PrivacyPolicyEn({ chapter, platform, operator, date }: PrivacyPolicyProps) {
  const { dpo } = chapter;
  return (
    <div className="max-w-3xl mx-auto px-4 py-12 hyphens-auto wrap-break-word">
      <h1 className="font-headline text-3xl font-bold text-primary case-ui mb-2">Privacy policy</h1>

      <Card size="lg" className="space-y-6 leading-relaxed">
        <TranslationNote page="/privacy" />

        <Section title="Who is responsible">
          <p>
            {chapter.legalName}<br />
            {chapter.addressStreet}<br />
            {chapter.addressPostalCode} {chapter.addressCity}<br />
            Email: {chapter.contactEmail}
          </p>
        </Section>

        <Section title="Data protection officer">
          <p className="mb-2">You can reach the data protection officer for {chapter.fullName} at:</p>
          <p>
            {dpo.name}<br />
            {dpo.street}<br />
            {dpo.postalCode} {dpo.city}
            {dpo.email && (
              <>
                <br />
                Email: <MailLink email={dpo.email} />
              </>
            )}
            {dpo.phone && (
              <>
                <br />
                Phone: {dpo.phone}
              </>
            )}
            {dpo.contactUrl && (
              <>
                <br />
                Contact: <ExternalLink href={dpo.contactUrl}>contact form</ExternalLink>
              </>
            )}
          </p>
        </Section>

        <Section title="What data we collect and why">
          <p className="mb-2">
            When you sign up for campaign actions, we collect the following personal data and use it only to coordinate
            these actions:
          </p>
          <ul className="list-disc list-inside space-y-1 mb-3">
            <li>First name and last name</li>
            <li>Email address</li>
            <li>Phone number (or a Signal username instead)</li>
            <li>Signal name (optional)</li>
            <li>
              Language of the page you sign up on (German or English), so that we can write to you in that language
            </li>
          </ul>
          <p className="mb-2">Specifically, we use the data to:</p>
          <ul className="list-disc list-inside space-y-1">
            <li>confirm your signup and remind you of it by email</li>
            <li>let you know when actions are changed or cancelled</li>
            <li>coordinate the actions through the contact persons in charge</li>
          </ul>
        </Section>

        <Section title="Legal basis">
          <p className="mb-3">
            We process the data on the basis of your consent under Art. 6(1)(a) GDPR, which you give by ticking the box in
            the signup form.
          </p>
          <p>
            You can withdraw your consent at any time with effect for the future: just send an email to{" "}
            <MailLink email={chapter.contactEmail} /> or use the link to cancel your signup in your confirmation email.
            With an account, you can also do this under “My signups”. The withdrawal does not affect the lawfulness of
            the processing up to that point (Art. 7(3) GDPR).
          </p>
        </Section>

        <Section title="Recipients and processors">
          <p className="mb-3">
            We don&apos;t sell your data to third parties or pass it on for other purposes. To run this platform, we use
            the following service providers as processors. We have data processing agreements with them under Art. 28
            GDPR:
          </p>
          {operator && (
            <>
              <p className="font-bold mb-1">Running the platform</p>
              <p className="mb-3">
                {operator.name}<br />
                {operator.address}<br />
                Runs this platform on our behalf, together for several local chapters. The people who look
                after the platform there can access all data, to set it up, maintain it and help us. Our emails are sent
                from the address of the operator; if one can&apos;t be delivered, the notice about it goes to its mailbox.
              </p>
            </>
          )}
          <p className="font-bold mb-1">Hosting</p>
          <p className="mb-3">
            {platform.hostingProvider}<br />
            {platform.hostingAddress}<br />
            Server location: {platform.hostingLocation}<br />
            <ExternalLink href={platform.hostingPrivacyUrl} />
          </p>
          <p className="font-bold mb-1">Storing the backup copies</p>
          <p className="mb-3">
            {platform.backupProvider}<br />
            {platform.backupAddress}<br />
            Server location: {platform.backupLocation}<br />
            <ExternalLink href={platform.backupPrivacyUrl} />
          </p>
          <p className="font-bold mb-1">Sending emails</p>
          <p>
            {platform.emailProvider}<br />
            <ExternalLink href={platform.emailProviderPrivacyUrl} />
          </p>
        </Section>

        <Section title="Map">
          <p className="mb-3">
            On the home page we show the places of the actions on a map. Your browser loads the map images directly from
            the map service {MAP_TILE_PROVIDER}. The map service then receives your
            IP address, information about your browser, the address of our website and the time of the request. The map
            can&apos;t be shown without this. The map service doesn&apos;t set any cookies.
          </p>
          <p className="mb-3">
            The legal basis is our legitimate interest in showing clearly where the actions take place (Art. 6(1)(f)
            GDPR). The map service itself is responsible for the processing on its side. You can find out more in its
            privacy policy:
          </p>
          <p>
            <ExternalLink href={platform.mapTileProviderPrivacyUrl} />
          </p>
        </Section>

        <Section title="Calendar entry">
          <p className="mb-3">
            After you sign up, and in the confirmation email, we offer to add an action to your calendar. Our server
            creates the calendar file (ending in .ics). It contains only information about the action (title,
            description, time, place; in the email also the contact details of the contact person) and nothing about you.
            No data is sent to third parties.
          </p>
          <p>
            If you tap “Google Calendar”, your browser opens Google&apos;s page (Google Ireland Limited, Gordon House,
            Barrow Street, Dublin 4, Ireland) and passes on the title, description, time and place of the action. We
            don&apos;t pass on your name or email address. However, Google receives your IP address and can link the event
            to your Google account; data may also be transferred to the USA. This only happens if you use this button
            yourself. Google is responsible for the processing at Google:{" "}
            <ExternalLink href="https://policies.google.com/privacy" />
          </p>
        </Section>

        <AccountSections contactEmail={chapter.contactEmail} />

        <Section title="Transfers to other countries">
          <p>
            We don&apos;t transfer your data to countries outside the European Union or the European Economic Area. Only if
            you use the button “Google Calendar” yourself can Google transfer data to the USA (see “Calendar entry”).
          </p>
        </Section>

        <Section title="How long we store data">
          <p className="mb-3">
            The data from your signup (first name, last name, email address, phone number, Signal name, language) is{" "}
            <strong>deleted automatically 72 hours after the end of the action</strong>. After that we only store
            anonymous totals (number of signups per action) for statistics. These numbers don&apos;t allow any conclusions
            about individual people.
          </p>
          <p className="mb-3">
            For every email we send, we store a short log entry (email address, type of message, time; if you cancel a
            signup, also your name). These entries are <strong>deleted automatically after 7 days</strong>.
          </p>
          <p className="mb-3">
            The logs of our server, for example about logins to accounts with the IP address, are{" "}
            <strong>deleted automatically after 90 days</strong>.
          </p>
          <AccountRetention />
          <p className="mt-3">
            So that nothing is lost if something breaks, we make a backup copy of the database every day. Deleted data,
            including data from a deleted account, therefore stays in older backup copies for a while. These are{" "}
            <strong>deleted automatically after about 30 days</strong>. We only use them to restore the database. Data
            that had already been deleted by then is deleted again afterwards.
          </p>
        </Section>

        <Section title="Automated decisions">
          <p>There is no automated decision-making, including profiling, within the meaning of Art. 22 GDPR.</p>
        </Section>

        <Section title="Cookies">
          <AccountCookies />
          <p className="mt-3">
            If you tick “On this device, ask only for the password for 30 days” when you log in, you get one more cookie.
            It contains the number of the account and an expiry date and is protected against forgery. For 30 days, you
            then don&apos;t need the email to log in on this device. The cookie stays after you log out, and stops working
            as soon as the password or the email address of the account is changed.
          </p>
          <p className="mt-3">
            In the internal area, your browser also remembers the filters you chose (in the browser&apos;s local storage);
            this information is not sent to us.
          </p>
        </Section>

        <Section title="Your rights">
          <p className="mb-2">You have the following rights towards us:</p>
          <ul className="list-disc list-inside space-y-1 mb-3">
            <li>Access to your data (Art. 15 GDPR)</li>
            <li>Correction (Art. 16 GDPR)</li>
            <li>Erasure (Art. 17 GDPR)</li>
            <li>Restriction of processing (Art. 18 GDPR)</li>
            <li>Data portability (Art. 20 GDPR)</li>
            <li>Withdrawal of your consent (Art. 7(3) GDPR)</li>
            <li>Cancelling your signup yourself, with the link in the confirmation email or under “My signups”</li>
            <li>Complaint to a supervisory authority (Art. 77 GDPR)</li>
          </ul>
          <p>
            To use your rights, write to: <MailLink email={chapter.contactEmail} />
          </p>
        </Section>

        <Section title="Supervisory authority">
          <p className="mb-2">You have the right to complain to the data protection authority in charge:</p>
          <p>
            {chapter.supervisoryAuthorityName}<br />
            {chapter.supervisoryAuthorityStreet}<br />
            {chapter.supervisoryAuthorityPostalCode} {chapter.supervisoryAuthorityCity}<br />
            Phone: {chapter.supervisoryAuthorityPhone}<br />
            Email: <MailLink email={chapter.supervisoryAuthorityEmail} />
            <br />
            <ExternalLink href={chapter.supervisoryAuthorityUrl} />
          </p>
        </Section>

        <Section title="Questions about data protection">
          <p>
            If you have questions about data protection, write to: <MailLink email={chapter.contactEmail} />
          </p>
        </Section>

        <p className="text-sm text-gray-500 border-t-ui border-line pt-4">
          {chapter.legalName} · Last updated: {date}
        </p>
      </Card>
    </div>
  );
}
