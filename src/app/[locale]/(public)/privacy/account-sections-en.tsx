import { LANGUAGE_COOKIE_MONTHS } from "@/i18n/locales";
import { DELETION_NOTICE_DAYS, DELETION_REMINDER_DAYS, INACTIVE_MONTHS } from "@/lib/account-cleanup-config";
import { ACCOUNT_LINK_HOURS, INVITATION_DAYS, LOGIN_LINK_MINUTES, RESET_LINK_HOURS } from "@/lib/login-link-config";
import { MailLink, Section } from "./parts";

/** Translation of account-sections-de.tsx, which is the binding version */
export function AccountSections({ contactEmail }: { contactEmail: string }) {
  return (
    <>
      <Section title="Accounts for volunteers">
        <p className="mb-3">
          You don&apos;t need an account to take part in an action. If you like, you can create one to see, change and
          cancel your signups. An account is only created if you tap “Create an account” yourself.
        </p>
        <p className="mb-2">In your account we store:</p>
        <ul className="list-disc list-inside space-y-1 mb-3">
          <li>your name and your email address</li>
          <li>your phone number and your Signal username, if you enter them (optional)</li>
          <li>the language we write to you in (German or English)</li>
          <li>when you created the account and when you last logged in</li>
          <li>when you gave your consent, and to which text</li>
        </ul>
        <p className="mb-3">
          We use your name, email address, phone number and Signal username to fill in the signup form for actions for
          you. Under “My account” you can change or remove these details at any time, except for the email address.
        </p>
        <p className="mb-3">
          In your account we show you the signups made with the same email address. We don&apos;t store which actions you
          took part in earlier: we still delete signups 72 hours after the end of the action.
        </p>
        <p>
          You don&apos;t have a password. Each time you log in, we send you a link by email. Only our admins can see the
          name and email address of your account. Only you can see the phone number and the Signal username in the
          account. If you sign up for an action, the same applies to the details in the form as without an account.
        </p>
      </Section>

      <Section title="Accounts for experts and admins">
        <p>
          People who manage actions have an account with the same details, plus their role, their teams and a password,
          which is stored in encrypted form. When they log in, we ask for the password as well as the link from the
          email. We send a similar link when an account is created (it is valid for {INVITATION_DAYS} days) or when
          someone needs a new password ({RESET_LINK_HOURS} hours). We also let the person know by email when the password
          or the email address of an account has been changed.
        </p>
      </Section>

      <Section title="One account for several local chapters">
        <p className="mb-3">
          Other local chapters can use this application too, each on its own website. If you take part in several of them,
          you have the same account everywhere. It only becomes part of another chapter when you log in on its website and
          agree, or when its admins invite you.
        </p>
        <p>
          Each chapter only sees that you belong to it, and only the signups for its own actions. Only you can see which
          other chapters your account belongs to. If you delete your account, it is gone everywhere. If one chapter removes
          you, it stays in place at the others.
        </p>
      </Section>

      <Section title="Consent to having an account">
        <p className="mb-3">
          An account shows that you support our party. That is information about your political opinions, which has
          special protection. So we only store an account with your explicit consent (Art. 6(1)(a) and Art. 9(2)(a)
          GDPR). You give it by ticking the box when you create the account or the next time you log in. This applies to
          all accounts, including those of experts and admins.
        </p>
        <p>
          Your consent is voluntary, and you can withdraw it at any time. As a volunteer, you do this by deleting your
          account yourself: under “My account” with the button “Delete account”. As an expert or admin, write to us at{" "}
          <MailLink email={contactEmail} />. Without an account you can no longer manage actions, but you can still take
          part in them. The processing up to the withdrawal remains lawful (Art. 7(3) GDPR).
        </p>
      </Section>

      <Section title="Emails and logs when you log in">
        <p className="mb-3">
          Anyone who enters an email address on the page “Log in” gets a link sent to it, even if there is no account for
          that address yet. The link is valid for {LOGIN_LINK_MINUTES} minutes. For this we store the email address and a
          checksum of the link. We delete both when you log in, or else automatically after the link has expired. If
          someone else entered your address, you can ignore the email: no account is created.
        </p>
        <p className="mb-3">
          If you sign up for an action without an account, the confirmation email also contains a link you can use to
          create one. It is valid for {ACCOUNT_LINK_HOURS} hours, and we store the same data for it. When you open it, the
          details from your signup are already filled in. We only copy them to an account when you tap “Create an
          account”.
        </p>
        <p>
          To protect against misuse, our server logs when and from which IP address links were requested, and when
          someone logged in or tried to without success. It also logs which account exported data or changed something,
          for example actions, teams or accounts. The log contains the number of the account, not the name. The legal
          basis is our legitimate interest in protecting the accounts and the data of the volunteers from unauthorized access (Art. 6(1)(f) GDPR).
        </p>
      </Section>
    </>
  );
}

export function AccountRetention() {
  return (
    <>
      <p className="mb-3">
        <strong>Your account as a volunteer</strong> is stored until you delete it. All details in it are then gone
        immediately. Your signups for actions stay in place until you cancel them or they are deleted 72 hours after the
        action. If you used to be an expert and created actions, those actions are kept without your name; if you are
        named there as the contact person, that entry stays. Write to us if you would like us to change it.
      </p>
      <p className="mb-2">
        <strong>We delete accounts that nobody uses any more.</strong> This never happens without notice:
      </p>
      <ul className="list-disc list-inside space-y-1 mb-3">
        <li>
          If you haven&apos;t logged in for {INACTIVE_MONTHS} months, we send you an email. It tells you the day on which
          we will delete your account: {DELETION_NOTICE_DAYS} days later.
        </li>
        <li>We remind you once more {DELETION_REMINDER_DAYS} days before that day.</li>
        <li>
          If you would like to keep the account, tap “Keep my account” in the email or simply log in. We then keep it for
          another {INACTIVE_MONTHS} months.
        </li>
        <li>If we don&apos;t hear from you, we delete the account on the day we named.</li>
      </ul>
      <p>
        <strong>Your account as an expert or admin</strong> is deleted together with your team memberships as soon as you
        no longer manage actions with us, or earlier if you ask us to. Actions you created are kept without your name.
      </p>
    </>
  );
}

export function AccountCookies() {
  return (
    <>
      <p>
        This website doesn&apos;t use tracking cookies. If you take part without an account, we don&apos;t set any cookies
        at all.
      </p>
      <p className="mt-3">
        Only when you log in to your account do we set cookies that are technically necessary: a session cookie with your
        encrypted login and, while you are logging in, cookies that protect against forged requests. They are not used
        for tracking. The session cookie is kept even after you close the browser: you stay logged in for 7 days. When
        you log out, the cookie is deleted.
      </p>
      <p className="mt-3">
        If you choose a language for this website under “My account”, we also remember it in a cookie. It contains only
        the language you chose and is kept for {LANGUAGE_COOKIE_MONTHS} months, even after you log out.
      </p>
    </>
  );
}
