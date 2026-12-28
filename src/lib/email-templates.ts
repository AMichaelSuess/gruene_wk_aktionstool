import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import { FALLBACK_LOCALE, localePath } from "@/i18n/locales";
import { INACTIVE_MONTHS } from "@/lib/account-cleanup-config";
import type { AccountLink } from "@/lib/account-link";
import type { ChapterInfo } from "@/lib/chapter";
import { ACCOUNT_LINK_HOURS, INVITATION_DAYS, LOGIN_LINK_MINUTES, RESET_LINK_HOURS } from "@/lib/login-link-config";
import { themeConfig } from "@/lib/theme";

interface ActionInfo {
  /** Set only where the card offers calendar links (confirmation email) */
  id?: string;
  title: string;
  description?: string | null;
  date: Date;
  startTime: string;
  endTime: string;
  address: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}

// Required in production (checked at startup in src/instrumentation.ts)
const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3200";

/** Address of a page, in the language of the email */
const pageUrl = (path: string) => baseUrl + localePath(FALLBACK_LOCALE, path);

/**
 * Escapes values for HTML. Names, titles and addresses come from forms –
 * without escaping, e.g. a first name could inject links or markup into emails.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
const e = escapeHtml;

/**
 * Phone number as a tappable link. The numbers are free text ("030/123 456",
 * "+49 (0)170 …"); for tel: only digits and a leading "+" count.
 */
export function phoneLink(phone: string): string {
  const dialable = phone
    .trim()
    .replace(/^(\+\d+)\s*\(0\)/, "$1") // +49 (0)30 → +4930
    .replace(/(?!^\+)\D/g, "");
  if (dialable.replace("+", "").length < 3) return e(phone);
  return `<a href="tel:${dialable}">${e(phone)}</a>`;
}

// Opens the confirmation page; only its button unsubscribes. Mail link
// scanners (e.g. Outlook Safe Links) open every link, so the link itself must
// not change anything.
function cancelUrl(token: string): string {
  return pageUrl(`/unsubscribe?token=${encodeURIComponent(token)}`);
}

/** Colors and shapes of the chapter's theme (src/lib/theme.ts) */
function emailStyle(chapter: ChapterInfo) {
  const { email: t, logo } = themeConfig(chapter.theme);
  /** Letter spacing only with capitals – without uppercase, spacing looks wrong */
  const ls = (em: string) => (t.textTransform === "uppercase" ? em : "0");
  const ctaStyle = `display:inline-block;background-color:${t.primary};color:${t.primaryText};font-weight:700;text-transform:${t.textTransform};letter-spacing:${ls("0.08em")};font-size:14px;padding:12px 24px;text-decoration:none;border:${t.cardBorder};border-radius:${t.buttonRadius};box-shadow:${t.buttonShadow};margin-top:8px;`;
  return { t, logo, ls, ctaStyle };
}

/** Button that leads to `url` */
function ctaButton(chapter: ChapterInfo, url: string, label: string): string {
  return `<a href="${e(url)}" class="cta-button" style="${emailStyle(chapter).ctaStyle}">${label} →</a>`;
}

/** Closing of the emails that the team signs */
function signature(chapter: ChapterInfo): string {
  return `<p>Viele Grüße<br>
    <strong>${e(chapter.teamNames)}</strong><br>
    ${e(chapter.responsibleBody)}</p>`;
}

function baseLayout(chapter: ChapterInfo, content: string): string {
  const { t, logo, ls, ctaStyle } = emailStyle(chapter);
  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; font-family: ${t.fontFamily}; background-color: ${t.canvas}; color: ${t.ink}; }
    .container { max-width: 600px; width: 100%; background: ${t.canvas}; border: ${t.containerBorder}; border-radius: ${t.radius}; overflow: hidden; }
    .header { background-color: ${t.headerBg}; padding: 24px 32px; border-bottom: ${t.headerBorder}; }
    .header h1 { color: ${t.headerText}; font-size: 20px; margin: 0; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.08em")}; line-height: 1.2; }
    .header .subtitle { color: ${t.headerSubtitle}; font-size: 16px; letter-spacing: ${ls("0.2em")}; text-transform: ${t.textTransform}; margin: 0 0 4px 0; font-weight: 700; }
    .content { padding: 32px; text-align: left; }
    .content p { font-size: 16px; line-height: 1.6; margin: 0 0 12px 0; text-align: left; }
    .content h2 { font-size: 20px; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.04em")}; margin: 0 0 20px 0; border-bottom: ${t.dividerBorder}; padding-bottom: 8px; }
    .content h3 { font-size: 16px; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.04em")}; margin: 24px 0 8px 0; }
    .content ul { margin: 0 0 16px 0; padding-left: 20px; }
    .content li { font-size: 15px; line-height: 1.6; margin-bottom: 4px; }
    .content a { color: ${t.primary}; font-weight: 700; text-decoration: underline; }
    .action-card { background: ${t.canvas}; border: ${t.cardBorder}; border-radius: ${t.radius}; padding: 20px; margin-bottom: 16px; box-shadow: ${t.cardShadow}; }
    .action-card-title { font-size: 17px; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.04em")}; margin: 0 0 12px 0; color: ${t.ink}; border-bottom: ${t.cardBorder}; padding-bottom: 8px; }
    .action-card p { margin: 5px 0; font-size: 15px; color: ${t.ink}; line-height: 1.5; text-align: left; }
    .action-card a { color: ${t.primary}; font-weight: 700; }
    .action-card .cancel-link { display: inline-block; margin-top: 12px; font-size: 15px; color: ${t.danger}; text-decoration: underline; font-weight: 700; }
    .change-row { border: ${t.cardBorder}; border-radius: ${t.radius}; padding: 12px 16px; margin-bottom: 8px; background: ${t.canvas}; }
    .change-row strong { font-weight: 700; text-transform: ${t.textTransform}; font-size: 12px; letter-spacing: ${ls("0.08em")}; display: block; margin-bottom: 4px; }
    .change-old { background: ${t.muted}; color: ${t.ink}; padding: 2px 6px; font-size: 14px; text-decoration: line-through; border: ${t.badgeBorder}; display: inline-block; }
    .change-arrow { font-size: 18px; font-weight: 700; margin: 0 6px; }
    .change-new { background: ${t.warning}; color: ${t.warningText}; padding: 2px 6px; font-size: 14px; font-weight: 700; border: ${t.badgeBorder}; display: inline-block; }
    .cta-button { ${ctaStyle} }
    .greeting { font-size: 24px; font-weight: 700; margin: 0 0 16px 0; text-align: left; }
    .section-divider { border: none; border-top: ${t.dividerBorder}; margin: 24px 0; }
    .badge-changed { background: ${t.warning}; color: ${t.warningText}; border: ${t.badgeBorder}; border-radius: ${t.buttonRadius}; padding: 2px 6px; font-size: 12px; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.06em")}; display: inline-block; }
    .badge-cancelled { background: ${t.danger}; color: ${t.dangerText}; border: ${t.badgeBorder}; border-radius: ${t.buttonRadius}; padding: 2px 6px; font-size: 12px; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.06em")}; display: inline-block; }
    .count-badge { background: ${t.primary}; color: ${t.primaryText}; border: ${t.badgeBorder}; border-radius: ${t.buttonRadius}; padding: 2px 8px; font-size: 12px; font-weight: 700; display: inline-block; }
    .footer { background-color: ${t.footerBg}; padding: 20px 32px; font-size: 12px; color: ${t.footerText}; }
    .footer p { margin: 4px 0; line-height: 1.5; }
    .footer a { color: ${t.footerLink}; text-decoration: none; font-weight: 700; }
    .footer-links { margin-top: 8px; }
    .footer-separator { margin: 0 8px; }
  </style>
</head>
<body>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
  <tr><td align="center" style="padding: 24px 16px; background-color: ${t.canvas};">
  <div class="container">
      <div class="header">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            ${logo ? `<td width="64" valign="middle" style="padding-right: 16px;">
              <img src="${baseUrl}${logo.onDark}" alt="Sonnenblume" width="48" height="48" style="display:block; border:0;" />
            </td>` : ""}
            <td valign="middle">
              <p class="subtitle" style="color: ${t.headerSubtitle}; font-size: 16px; letter-spacing: ${ls("0.2em")}; text-transform: ${t.textTransform}; margin: 0 0 4px 0; font-weight: 700;">${e(chapter.subtitle)}</p>
              <h1 style="color: ${t.headerText}; font-size: 20px; margin: 0; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.08em")}; line-height: 1.2;">${e(chapter.fullName)}</h1>
            </td>
          </tr>
        </table>
      </div>
      <div class="content" style="text-align: left;">
        ${content}
      </div>
      <div class="footer">
        <p>${e(chapter.fullName)}</p>
        <p>Diese E-Mail wurde automatisch versendet. Bitte antworte nicht auf diese E-Mail.</p>
        <div class="footer-links">
          <a href="${pageUrl("/privacy")}">Datenschutzerklärung</a><span class="footer-separator">·</span><a href="${e(chapter.imprintUrl)}">Impressum</a>
        </div>
      </div>
    </div>
  </td></tr>
  </table>
</body>
</html>`;
}

// Calendar links lead through our own routes, which build the file or the
// Google URL from the current state of the action
function calendarLinks(actionId: string): string {
  const id = encodeURIComponent(actionId);
  const ics = `${baseUrl}/api/actions/${id}/calendar`;
  const google = `${baseUrl}/api/actions/${id}/calendar/google`;
  return `<p>📆 <a href="${e(ics)}">In den Kalender eintragen</a> · <a href="${e(google)}">Google Kalender</a></p>`;
}

function formatActionCard(action: ActionInfo, cancelLink?: string): string {
  const dateStr = format(action.date, "EEEE, d. MMMM yyyy", { locale: de });
  return `<div class="action-card">
    <div class="action-card-title">${e(action.title)}</div>
    ${action.description
      // Break even mid-word: pasted links would otherwise be wider than the card
      ? `<p style="overflow-wrap:anywhere;word-break:break-word;">${e(action.description).replace(/\n/g, "<br>")}</p>`
      : ""}
    <p>📅 ${dateStr}</p>
    <p>🕐 ${e(action.startTime)} – ${e(action.endTime)} Uhr</p>
    <p>📍 ${e(action.address)}</p>
    <p>👋 Ansprechperson: ${e(action.contactName)} · <a href="mailto:${e(action.contactEmail)}">${e(action.contactEmail)}</a> · ${phoneLink(action.contactPhone)}</p>
    ${action.id ? calendarLinks(action.id) : ""}
    ${cancelLink ? `<p><a href="${e(cancelLink)}" class="cancel-link">❌ Von dieser Aktion abmelden →</a></p>` : ""}
  </div>`;
}

/** Button in the confirmation of a signup, see accountLinkFor() in account-link.ts */
function accountOffer(chapter: ChapterInfo, { kind, url }: AccountLink): string {
  const button = (label: string) => `<p>${ctaButton(chapter, url, label)}</p>`;
  if (kind === "view") {
    return `<p>In deinem Konto kannst du alle deine Anmeldungen ansehen, ändern und absagen.</p>
    ${button("Meine Anmeldungen ansehen")}`;
  }
  return `<p><strong>Möchtest du deine Anmeldungen später ansehen oder ändern?</strong> Dann leg dir ein Konto an. Das ist freiwillig, und du brauchst kein Passwort. Deine Angaben sind schon eingetragen.</p>
    ${button("Konto anlegen")}
    <p>Der Link gilt ${ACCOUNT_LINK_HOURS} Stunden und ist nur für dich. Leite diese E-Mail deshalb bitte nicht weiter.</p>`;
}

export function signupConfirmationEmail(
  chapter: ChapterInfo,
  firstName: string,
  account: AccountLink | null,
  actions: ActionInfo[],
  cancelTokens?: string[]
): { subject: string; html: string } {
  const subject = `Deine Anmeldung bei ${chapter.shortName} – ${actions.length} Aktion${actions.length > 1 ? "en" : ""}`;

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <p>vielen Dank für deine Anmeldung und deine Unterstützung im Wahlkampf.</p>
    <p>Wenn sich deine Pläne ändern, kannst du dich jederzeit über den Link in der jeweiligen Aktion von der Teilnahme abmelden.</p>
    <p>Wir freuen uns auf dich! 💚</p>
    ${signature(chapter)}
    <hr class="section-divider" />
    ${account ? `${accountOffer(chapter, account)}
    <hr class="section-divider" />` : ""}
    <p>Du hast dich für ${actions.length > 1 ? "folgende Aktionen" : "folgende Aktion"} angemeldet:</p>
    <p>Im Anhang dieser E-Mail ${actions.length > 1 ? "findest du jede Aktion als Kalendereintrag" : "findest du die Aktion als Kalendereintrag"} (Datei mit der Endung .ics). Öffne die Datei oder tippe bei der Aktion auf „In den Kalender eintragen“.</p>
    ${actions.map((a, i) => {
    const cancelLink = cancelTokens?.[i]
      ? cancelUrl(cancelTokens[i])
      : undefined;
    return formatActionCard(a, cancelLink);
  }).join("")}
  `;

  return { subject, html: baseLayout(chapter, content) };
}

export function changeEmail(
  chapter: ChapterInfo,
  firstName: string,
  action: ActionInfo,
  changes: { field: string; oldValue: string; newValue: string }[],
  cancelToken?: string
): { subject: string; html: string } {
  const subject = `Änderung an Wahlkampfaktion: ${action.title}`;
  const cancelLink = cancelToken
    ? cancelUrl(cancelToken)
    : undefined;

  const changesList = changes
    .map(
      (c) =>
        `<div class="change-row">
          <strong>${e(c.field)}</strong>
          <span class="change-old">${e(c.oldValue)}</span>
          <span class="change-arrow">→</span>
          <span class="change-new">${e(c.newValue)}</span>
        </div>`
    )
    .join("");

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <span class="badge-changed">Geändert</span>
    <h2 style="margin-top: 12px;">Änderung an deiner Aktion</h2>
    <p>Eine Aktion, für die du dich angemeldet hast, wurde geändert:</p>
    ${changesList}
    <hr class="section-divider" />
    <h3>Aktualisierte Details</h3>
    ${formatActionCard(action, cancelLink)}
    <p>Bei Fragen wende dich bitte an die Ansprechperson der Aktion.</p>
  `;

  return { subject, html: baseLayout(chapter, content) };
}

export function cancellationEmail(
  chapter: ChapterInfo,
  firstName: string,
  action: ActionInfo
): { subject: string; html: string } {
  const dateStr = format(action.date, "d. MMMM yyyy", { locale: de });
  const subject = `Absage: ${action.title} am ${dateStr}`;

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <span class="badge-cancelled">Abgesagt</span>
    <h2 style="margin-top: 12px;">Aktion abgesagt</h2>
    <p>Leider wurde die folgende Aktion abgesagt:</p>
    ${formatActionCard(action)}
    <hr class="section-divider" />
    <p>Wir bedauern die Unannehmlichkeiten. Schau gerne auf <a href="${pageUrl("/")}">unserer Seite</a> nach weiteren Aktionen, bei denen du mitmachen kannst!</p>
  `;

  return { subject, html: baseLayout(chapter, content) };
}

export function reminderEmail(
  chapter: ChapterInfo,
  firstName: string,
  actions: (ActionInfo & { cancelToken?: string | null })[],
): { subject: string; html: string } {
  const subject = `Erinnerung: Deine Aktionen morgen – ${chapter.shortName}`;

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <p>morgen ist es so weit! Morgen ${actions.length > 1 ? "finden folgende Aktionen" : "findet folgende Aktion"} statt:</p>
    ${actions.map((a) => {
    const cancelLink = a.cancelToken
      ? cancelUrl(a.cancelToken)
      : undefined;
    return formatActionCard(a, cancelLink);
  }).join("")}
    <hr class="section-divider" />
    <p>Falls du doch nicht kommen kannst, melde dich bitte rechtzeitig über den Abmelde-Link in der jeweiligen Aktion ab und schreibe der Ansprechperson eine kurze Nachricht.</p>
    ${signature(chapter)}
  `;

  return { subject, html: baseLayout(chapter, content) };
}

/** What the link in a login email will lead to, as far as known when it is sent */
export type LoginLinkRecipient = "staff" | "volunteer" | "newAccount";

/** Opening the link changes nothing yet: the page asks for the password or a click. */
export function loginLinkEmail(
  chapter: ChapterInfo,
  link: string,
  recipient: LoginLinkRecipient
): { subject: string; html: string } {
  const button = (label: string) => `<p>${ctaButton(chapter, link, label)}</p>`;
  const notYou = "<p><strong>Du wolltest dich nicht anmelden?</strong> Dann kannst du diese E-Mail ignorieren.</p>";

  const texts: Record<LoginLinkRecipient, { subject: string; content: string }> = {
    staff: {
      subject: "Dein Link zum Anmelden",
      content: `
    <h2>Anmelden im internen Bereich</h2>
    <p>Du möchtest dich anmelden? Dann öffne diesen Link:</p>
    ${button("Weiter zur Anmeldung")}
    <p>Danach gibst du noch dein Passwort ein. Der Link gilt ${LOGIN_LINK_MINUTES} Minuten und nur für eine Anmeldung.</p>
    <hr class="section-divider" />
    ${notYou}
    <p>Bitte leite diese E-Mail nicht weiter.</p>
  `,
    },
    volunteer: {
      subject: "Dein Link zum Anmelden",
      content: `
    <h2>Anmelden bei deinem Konto</h2>
    <p>Du möchtest deine Anmeldungen für Aktionen ansehen oder ändern? Dann öffne diesen Link:</p>
    ${button("Weiter zur Anmeldung")}
    <p>Ein Passwort brauchst du nicht. Der Link gilt ${LOGIN_LINK_MINUTES} Minuten und nur für eine Anmeldung.</p>
    <hr class="section-divider" />
    ${notYou}
    <p>Bitte leite diese E-Mail nicht weiter: Mit dem Link kommt man in dein Konto.</p>
  `,
    },
    newAccount: {
      subject: "Dein Link zum Anlegen eines Kontos",
      content: `
    <h2>Konto anlegen</h2>
    <p>Du möchtest dich bei unserer Aktionskoordination anmelden? Zu dieser E-Mail-Adresse gibt es noch kein Konto. Wenn du möchtest, kannst du eins anlegen. Darin kannst du deine Anmeldungen für Aktionen ansehen, ändern und absagen:</p>
    ${button("Weiter")}
    <p>Der Link gilt ${LOGIN_LINK_MINUTES} Minuten. Er legt noch nichts an: Auf der Seite entscheidest du selbst.</p>
    <p><strong>Um bei einer Aktion mitzumachen, brauchst du kein Konto.</strong></p>
    <p><strong>Du bist Expert*in oder Admin?</strong> Dann melde dich bitte mit der Adresse an, die bei uns hinterlegt ist.</p>
    <hr class="section-divider" />
    <p><strong>Du weißt nichts davon?</strong> Dann hat vermutlich jemand deine Adresse aus Versehen eingegeben. Du kannst diese E-Mail ignorieren, es entsteht kein Konto.</p>
    <p>Bitte leite diese E-Mail nicht weiter.</p>
  `,
    },
  };
  const { subject, content } = texts[recipient];
  return { subject: `${subject} – ${chapter.shortName}`, html: baseLayout(chapter, content) };
}

const unexpectedNotice = (chapter: ChapterInfo) =>
  `<p><strong>Du weißt nichts davon?</strong> Dann melde dich bitte gleich bei uns: <a href="mailto:${e(chapter.contactEmail)}">${e(chapter.contactEmail)}</a></p>`;

/** To someone an admin has created an account for. The link opens a page to choose a password. */
export function invitationEmail(chapter: ChapterInfo, firstName: string, link: string): { subject: string; html: string } {
  const subject = `Dein Konto für den internen Bereich – ${chapter.shortName}`;

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <p>für dich gibt es jetzt ein Konto im internen Bereich unserer Aktionskoordination. Dort kannst du Aktionen anlegen und verwalten.</p>
    <p>Bitte öffne diesen Link und wähle ein Passwort:</p>
    <p>${ctaButton(chapter, link, "Passwort wählen")}</p>
    <p>Danach bist du gleich angemeldet. Der Link gilt ${INVITATION_DAYS} Tage. Wenn er abgelaufen ist, kann dir ein Admin einen neuen schicken.</p>
    <hr class="section-divider" />
    <p>Bitte leite diese E-Mail nicht weiter: Mit dem Link kommt man in dein Konto.</p>
    ${unexpectedNotice(chapter)}
  `;

  return { subject, html: baseLayout(chapter, content) };
}

/** Sent by an admin to someone who forgot their password. */
export function passwordLinkEmail(chapter: ChapterInfo, firstName: string, link: string): { subject: string; html: string } {
  const subject = `Wähle ein neues Passwort – ${chapter.shortName}`;

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <p>du brauchst ein neues Passwort? Ein Admin hat diesen Link für dich angefordert:</p>
    <p>${ctaButton(chapter, link, "Neues Passwort wählen")}</p>
    <p>Danach bist du gleich angemeldet. Der Link gilt ${RESET_LINK_HOURS} Stunden. Bis du ein neues Passwort gewählt hast, gilt dein altes weiter.</p>
    <hr class="section-divider" />
    <p>Bitte leite diese E-Mail nicht weiter: Mit dem Link kommt man in dein Konto.</p>
    ${unexpectedNotice(chapter)}
  `;

  return { subject, html: baseLayout(chapter, content) };
}

/** After a new password was set, with a link or on the account page. */
export function passwordChangedEmail(chapter: ChapterInfo, firstName: string): { subject: string; html: string } {
  const subject = `Dein Passwort wurde geändert – ${chapter.shortName}`;

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <p>für dein Konto wurde gerade ein neues Passwort gewählt. Dein altes Passwort gilt nicht mehr, und du wurdest auf allen anderen Geräten abgemeldet.</p>
    <p>Du warst das selbst? Dann musst du nichts tun.</p>
    <hr class="section-divider" />
    ${unexpectedNotice(chapter)}
  `;

  return { subject, html: baseLayout(chapter, content) };
}

/** To the old address, after an admin changed the email address of an account. */
export function emailChangedEmail(chapter: ChapterInfo, firstName: string): { subject: string; html: string } {
  const subject = `Die E-Mail-Adresse deines Kontos wurde geändert – ${chapter.shortName}`;

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <p>ein Admin hat die E-Mail-Adresse deines Kontos geändert. Mit dieser Adresse kannst du dich nicht mehr anmelden, und du wurdest überall abgemeldet.</p>
    <p>Bitte melde dich ab jetzt mit deiner neuen Adresse an. Dein Passwort hat sich dadurch nicht geändert.</p>
    <hr class="section-divider" />
    ${unexpectedNotice(chapter)}
  `;

  return { subject, html: baseLayout(chapter, content) };
}

interface DailySignup {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  signalName?: string | null;
}

interface DailyAction {
  title: string;
  date: Date;
  startTime: string;
  signups: DailySignup[];
}

interface TomorrowAction {
  title: string;
  date: Date;
  startTime: string;
  endTime: string;
  address: string;
  signups: DailySignup[];
}

interface DailyUnsubscribe {
  firstName: string;
  lastName: string;
  actionTitle: string;
  actionDate: Date;
}

/**
 * An inactive volunteer account will be deleted on `day` ("YYYY-MM-DD"): the
 * first notice, or the reminder shortly before.
 */
export function accountDeletionEmail(
  chapter: ChapterInfo,
  { firstName, day, link, reminder }: { firstName: string; day: string; link: string; reminder: boolean }
): { subject: string; html: string } {
  const date = format(new Date(`${day}T00:00:00`), "d. MMMM yyyy", { locale: de });
  const subject = `${reminder ? "Erinnerung: " : ""}Möchtest du dein Konto behalten? – ${chapter.shortName}`;

  const content = `
    <p class="greeting">Hallo ${e(firstName)},</p>
    <p>du hast ein Konto bei unserer Aktionskoordination, es aber seit über ${INACTIVE_MONTHS} Monaten nicht mehr benutzt. Konten, die niemand mehr benutzt, löschen wir.</p>
    <p><strong>${reminder ? "Wir haben noch nichts von dir gehört. Deshalb löschen wir" : "Wenn wir nichts von dir hören, löschen wir"} dein Konto am ${date}.</strong></p>
    <p>Möchtest du es behalten? Dann öffne diesen Link und bestätige es dort. Dein Konto bleibt dann weitere ${INACTIVE_MONTHS} Monate bestehen.</p>
    <p>${ctaButton(chapter, link, "Konto behalten")}</p>
    <p>Möchtest du es nicht behalten? Dann musst du nichts tun.</p>
    <p>Bei Aktionen kannst du auch ohne Konto mitmachen.</p>
    <hr class="section-divider" />
    <p>Bei Fragen wende dich gerne an uns.</p>
  `;

  return { subject, html: baseLayout(chapter, content) };
}

export function dailySummaryEmail(
  chapter: ChapterInfo,
  expertName: string,
  date: Date,
  actions: DailyAction[],
  actionsTomorrow: TomorrowAction[] = [],
  unsubscribes: DailyUnsubscribe[] = []
): { subject: string; html: string } {
  const dateStr = format(date, "d. MMMM yyyy", { locale: de });
  const subject = `Neue Anmeldungen – Tagesübersicht ${dateStr}`;

  const tomorrowHtml = actionsTomorrow.length > 0
    ? `
      <h2>Morgen findet statt</h2>
      ${actionsTomorrow.map((a) => {
      const actionDate = format(a.date, "EEEE, d. MMMM", { locale: de });
      const signupsList = a.signups.length > 0
        ? `<ul>${a.signups.map((an) => {
          const contact = an.signalName
            ? `Signal: ${e(an.signalName)}`
            : an.phone ? phoneLink(an.phone) : "";
          return `<li>${e(an.firstName)} ${e(an.lastName)} · ${e(an.email)}${contact ? ` · ${contact}` : ""}</li>`;
        }).join("")}</ul>`
        : `<p><em>Noch keine Anmeldungen.</em></p>`;
      return `
          <div class="action-card">
            <div class="action-card-title">${e(a.title)}</div>
            <p>📅 ${actionDate}, ${e(a.startTime)}–${e(a.endTime)} Uhr</p>
            <p>📍 ${e(a.address)}</p>
            <p><span class="count-badge">${a.signups.length} Anmeldung${a.signups.length !== 1 ? "en" : ""}</span></p>
            ${signupsList}
          </div>
        `;
    }).join("")}
    `
    : "";

  const newSignupsHtml = actions.length > 0
    ? `
      <h2>Neue Anmeldungen heute</h2>
      ${actions.map((a) => {
      const signupsList = a.signups
        .map((an) => {
          const contact = an.signalName
            ? `Signal: ${e(an.signalName)}`
            : an.phone ? phoneLink(an.phone) : "";
          return `<li>${e(an.firstName)} ${e(an.lastName)} · ${e(an.email)}${contact ? ` · ${contact}` : ""}</li>`;
        })
        .join("");
      const actionDate = format(a.date, "d. MMMM", { locale: de });
      return `
          <div class="action-card">
            <div class="action-card-title">${e(a.title)}</div>
            <p>📅 ${actionDate}, ${e(a.startTime)} Uhr</p>
            <p><span class="count-badge">${a.signups.length} neu</span></p>
            <ul>${signupsList}</ul>
          </div>
        `;
    }).join("")}
    `
    : "";

  const unsubscribesHtml = unsubscribes.length > 0
    ? `
      <h2>Abmeldungen heute</h2>
      <ul>
        ${unsubscribes.map((a) => {
      const actionDate = format(a.actionDate, "d. MMMM", { locale: de });
      return `<li>${e(a.firstName)} ${e(a.lastName)} — ${e(a.actionTitle)} (${actionDate})</li>`;
    }).join("")}
      </ul>
    `
    : "";

  const content = `
    <p class="greeting">Hallo ${e(expertName)},</p>
    <p>Tagesübersicht für <strong>${dateStr}</strong>.</p>
    ${tomorrowHtml}
    ${tomorrowHtml && (newSignupsHtml || unsubscribesHtml) ? '<hr class="section-divider" />' : ""}
    ${newSignupsHtml}
    ${newSignupsHtml && unsubscribesHtml ? '<hr class="section-divider" />' : ""}
    ${unsubscribesHtml}
    <hr class="section-divider" />
    <p>${ctaButton(chapter, pageUrl("/manage/actions"), "Zum internen Bereich")}</p>
  `;

  return { subject, html: baseLayout(chapter, content) };
}
