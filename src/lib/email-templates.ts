/**
 * One template per email, in the language it is given first. The texts are in
 * messages/*.json, section "email"; values from forms go through escapeHtml().
 */
import { localePath, type Locale } from "@/i18n/locales";
import { translator, type Translate } from "@/i18n/messages";
import { INACTIVE_MONTHS } from "@/lib/account-cleanup-config";
import type { AccountLink } from "@/lib/account-link";
import type { ChapterInfo } from "@/lib/chapter";
import { formatDate } from "@/lib/dates";
import { downloadPath } from "@/lib/download-locale";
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

/** Address of a page, in the language of the email */
const pageUrl = ({ origin }: ChapterInfo, locale: Locale, path: string) => origin + localePath(locale, path);

/** Ready to send: sendEmail() takes it as it is */
export interface Email {
  subject: string;
  html: string;
  locale: Locale;
}

interface Texts {
  locale: Locale;
  t: Translate;
}

const textsIn = (locale: Locale): Texts => ({ locale, t: translator(locale) });

/** For the tag <strong> in messages */
const strong = (text: string) => `<strong>${text}</strong>`;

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
function cancelUrl(chapter: ChapterInfo, locale: Locale, token: string): string {
  return pageUrl(chapter, locale, `/unsubscribe?token=${encodeURIComponent(token)}`);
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

function greeting({ t }: Texts, name: string): string {
  return `<p class="greeting">${t("email.greeting", { name: e(name) })}</p>`;
}

/** Closing of the emails that the team signs */
function signature({ t }: Texts, chapter: ChapterInfo): string {
  return `<p>${t("email.regards")}<br>
    <strong>${e(chapter.teamNames)}</strong><br>
    ${e(chapter.responsibleBody)}</p>`;
}

/** Puts the content into the layout that all emails share */
function email(texts: Texts, chapter: ChapterInfo, subject: string, content: string): Email {
  return { subject, html: baseLayout(texts, chapter, content), locale: texts.locale };
}

function baseLayout({ locale, t: text }: Texts, chapter: ChapterInfo, content: string): string {
  const { t, logo, ls, ctaStyle } = emailStyle(chapter);
  return `<!DOCTYPE html>
<html lang="${locale}">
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
              <img src="${chapter.origin}${logo.onDark}" alt="${text("common.logo")}" width="48" height="48" style="display:block; border:0;" />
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
        <p>${text("email.footer.automatic")}</p>
        <div class="footer-links">
          <a href="${pageUrl(chapter, locale, "/privacy")}">${text("email.footer.privacy")}</a><span class="footer-separator">·</span><a href="${e(chapter.imprintUrl)}">${text("email.footer.imprint")}</a>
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
function calendarLinks({ locale, t }: Texts, chapter: ChapterInfo, actionId: string): string {
  const id = encodeURIComponent(actionId);
  const ics = chapter.origin + downloadPath(locale, `/api/actions/${id}/calendar`);
  const google = chapter.origin + downloadPath(locale, `/api/actions/${id}/calendar/google`);
  return `<p>📆 <a href="${e(ics)}">${t("email.action.addToCalendar")}</a> · <a href="${e(google)}">${t("email.action.google")}</a></p>`;
}

function formatActionCard(texts: Texts, chapter: ChapterInfo, action: ActionInfo, cancelToken?: string | null): string {
  const { locale, t } = texts;
  return `<div class="action-card">
    <div class="action-card-title">${e(action.title)}</div>
    ${action.description
      // Break even mid-word: pasted links would otherwise be wider than the card
      ? `<p style="overflow-wrap:anywhere;word-break:break-word;">${e(action.description).replace(/\n/g, "<br>")}</p>`
      : ""}
    <p>📅 ${formatDate(locale, action.date, "weekdayAndDate")}</p>
    <p>🕐 ${t("common.timeRange", { start: e(action.startTime), end: e(action.endTime) })}</p>
    <p>📍 ${e(action.address)}</p>
    <p>👋 ${t("email.action.contact")} ${e(action.contactName)} · <a href="mailto:${e(action.contactEmail)}">${e(action.contactEmail)}</a> · ${phoneLink(action.contactPhone)}</p>
    ${action.id ? calendarLinks(texts, chapter, action.id) : ""}
    ${cancelToken ? `<p><a href="${e(cancelUrl(chapter, locale, cancelToken))}" class="cancel-link">❌ ${t("email.action.cancelSignup")} →</a></p>` : ""}
  </div>`;
}

/** Button in the confirmation of a signup, see accountLinkFor() in account-link.ts */
function accountOffer({ t }: Texts, chapter: ChapterInfo, { kind, url }: AccountLink): string {
  const button = (label: string) => `<p>${ctaButton(chapter, url, label)}</p>`;
  if (kind === "view") {
    return `<p>${t("email.account.viewText")}</p>
    ${button(t("email.account.view"))}`;
  }
  return `<p>${t.markup("email.account.createText", { strong })}</p>
    ${button(t("email.account.create"))}
    <p>${t("email.account.createHint", { hours: ACCOUNT_LINK_HOURS })}</p>`;
}

export function signupConfirmationEmail(
  locale: Locale,
  chapter: ChapterInfo,
  firstName: string,
  account: AccountLink | null,
  actions: ActionInfo[],
  cancelTokens?: string[]
): Email {
  const texts = textsIn(locale);
  const { t } = texts;
  const count = actions.length;

  const content = `
    ${greeting(texts, firstName)}
    <p>${t("email.confirmation.thanks")}</p>
    <p>${t("email.confirmation.changeOfPlans")}</p>
    <p>${t("email.confirmation.lookingForward")}</p>
    ${signature(texts, chapter)}
    <hr class="section-divider" />
    ${account ? `${accountOffer(texts, chapter, account)}
    <hr class="section-divider" />` : ""}
    <p>${t("email.confirmation.signedUpFor", { count })}</p>
    <p>${t("email.confirmation.attachment", { count })}</p>
    ${actions.map((a, i) => formatActionCard(texts, chapter, a, cancelTokens?.[i])).join("")}
  `;

  return email(texts, chapter, t("email.confirmation.subject", { chapter: chapter.shortName, count }), content);
}

/** What changed about an action: its fields before and after */
export type ActionChange =
  | { field: "date"; oldValue: Date; newValue: Date }
  | { field: "startTime" | "endTime" | "address"; oldValue: string; newValue: string };

export function changeEmail(
  locale: Locale,
  chapter: ChapterInfo,
  firstName: string,
  action: ActionInfo,
  changes: ActionChange[],
  cancelToken?: string
): Email {
  const texts = textsIn(locale);
  const { t } = texts;
  const show = (value: Date | string) => e(typeof value === "string" ? value : formatDate(locale, value, "date"));

  const changesList = changes
    .map(
      (c) =>
        `<div class="change-row">
          <strong>${t(`fields.${c.field}`)}</strong>
          <span class="change-old">${show(c.oldValue)}</span>
          <span class="change-arrow">→</span>
          <span class="change-new">${show(c.newValue)}</span>
        </div>`
    )
    .join("");

  const content = `
    ${greeting(texts, firstName)}
    <span class="badge-changed">${t("email.change.badge")}</span>
    <h2 style="margin-top: 12px;">${t("email.change.title")}</h2>
    <p>${t("email.change.intro")}</p>
    ${changesList}
    <hr class="section-divider" />
    <h3>${t("email.change.details")}</h3>
    ${formatActionCard(texts, chapter, action, cancelToken)}
    <p>${t("email.change.questions")}</p>
  `;

  return email(texts, chapter, t("email.change.subject", { title: action.title }), content);
}

export function cancellationEmail(locale: Locale, chapter: ChapterInfo, firstName: string, action: ActionInfo): Email {
  const texts = textsIn(locale);
  const { t } = texts;

  const content = `
    ${greeting(texts, firstName)}
    <span class="badge-cancelled">${t("email.cancellation.badge")}</span>
    <h2 style="margin-top: 12px;">${t("email.cancellation.title")}</h2>
    <p>${t("email.cancellation.intro")}</p>
    ${formatActionCard(texts, chapter, action)}
    <hr class="section-divider" />
    <p>${t.markup("email.cancellation.others", { link: (text) => `<a href="${pageUrl(chapter, locale, "/")}">${text}</a>` })}</p>
  `;

  const date = formatDate(locale, action.date, "date");
  return email(texts, chapter, t("email.cancellation.subject", { title: action.title, date }), content);
}

/** The signups of a cancelled action count again, so everyone gets the details and the link to withdraw */
export function reactivationEmail(locale: Locale, chapter: ChapterInfo, firstName: string, action: ActionInfo, cancelToken?: string): Email {
  const texts = textsIn(locale);
  const { t } = texts;

  const content = `
    ${greeting(texts, firstName)}
    <span class="badge-changed">${t("email.reactivation.badge")}</span>
    <h2 style="margin-top: 12px;">${t("email.reactivation.title")}</h2>
    <p>${t("email.reactivation.intro")}</p>
    ${formatActionCard(texts, chapter, action, cancelToken)}
    <hr class="section-divider" />
    <p>${t.markup("email.reactivation.signedUp", { strong })}</p>
    <p>${t("email.change.questions")}</p>
  `;

  const date = formatDate(locale, action.date, "date");
  return email(texts, chapter, t("email.reactivation.subject", { title: action.title, date }), content);
}

export function reminderEmail(
  locale: Locale,
  chapter: ChapterInfo,
  firstName: string,
  actions: (ActionInfo & { cancelToken?: string | null })[]
): Email {
  const texts = textsIn(locale);
  const { t } = texts;

  const content = `
    ${greeting(texts, firstName)}
    <p>${t("email.reminder.intro", { count: actions.length })}</p>
    ${actions.map((a) => formatActionCard(texts, chapter, a, a.cancelToken)).join("")}
    <hr class="section-divider" />
    <p>${t("email.reminder.cannotCome")}</p>
    ${signature(texts, chapter)}
  `;

  return email(texts, chapter, t("email.reminder.subject", { chapter: chapter.shortName }), content);
}

/** What the link in a login email will lead to, as far as known when it is sent */
export type LoginLinkRecipient = "staff" | "volunteer" | "newAccount" | "join";

/** Opening the link changes nothing yet: the page asks for the password or a click. */
export function loginLinkEmail(locale: Locale, chapter: ChapterInfo, link: string, recipient: LoginLinkRecipient): Email {
  const texts = textsIn(locale);
  const { t } = texts;
  const minutes = LOGIN_LINK_MINUTES;

  if (recipient === "join") {
    return email(texts, chapter, t("email.loginLink.subject", { chapter: chapter.shortName }), `
    <h2>${t("email.loginLink.join.title")}</h2>
    <p>${t("email.loginLink.join.intro", { chapter: e(chapter.fullName) })}</p>
    <p>${ctaButton(chapter, link, t("email.loginLink.newAccount.button"))}</p>
    <p>${t("email.loginLink.join.next", { minutes })}</p>
    <hr class="section-divider" />
    <p>${t.markup("email.loginLink.notYou", { strong })}</p>
    <p>${t("email.doNotForwardAccount")}</p>
  `);
  }

  if (recipient === "newAccount") {
    return email(texts, chapter, t("email.loginLink.newAccount.subject", { chapter: chapter.shortName }), `
    <h2>${t("email.loginLink.newAccount.title")}</h2>
    <p>${t("email.loginLink.newAccount.intro")}</p>
    <p>${ctaButton(chapter, link, t("email.loginLink.newAccount.button"))}</p>
    <p>${t("email.loginLink.newAccount.next", { minutes })}</p>
    <p><strong>${t("email.loginLink.newAccount.notNeeded")}</strong></p>
    <p>${t.markup("email.loginLink.newAccount.staff", { strong })}</p>
    <hr class="section-divider" />
    <p>${t.markup("email.loginLink.newAccount.unexpected", { strong })}</p>
    <p>${t("email.doNotForward")}</p>
  `);
  }

  return email(texts, chapter, t("email.loginLink.subject", { chapter: chapter.shortName }), `
    <h2>${t(`email.loginLink.${recipient}.title`)}</h2>
    <p>${t(`email.loginLink.${recipient}.intro`)}</p>
    <p>${ctaButton(chapter, link, t("email.loginLink.button"))}</p>
    <p>${t(`email.loginLink.${recipient}.next`, { minutes })}</p>
    <hr class="section-divider" />
    <p>${t.markup("email.loginLink.notYou", { strong })}</p>
    <p>${t(recipient === "staff" ? "email.doNotForward" : "email.doNotForwardAccount")}</p>
  `);
}

const unexpectedNotice = ({ t }: Texts, chapter: ChapterInfo) =>
  `<p>${t.markup("email.unexpected", {
    strong,
    email: e(chapter.contactEmail),
    link: (text) => `<a href="mailto:${e(chapter.contactEmail)}">${text}</a>`,
  })}</p>`;

/** To someone an admin has created an account for. The link opens a page to choose a password. */
export function invitationEmail(locale: Locale, chapter: ChapterInfo, firstName: string, link: string): Email {
  const texts = textsIn(locale);
  const { t } = texts;

  const content = `
    ${greeting(texts, firstName)}
    <p>${t("email.invitation.intro")}</p>
    <p>${t("email.invitation.open")}</p>
    <p>${ctaButton(chapter, link, t("email.invitation.button"))}</p>
    <p>${t("email.invitation.next", { days: INVITATION_DAYS })}</p>
    <hr class="section-divider" />
    <p>${t("email.doNotForwardAccount")}</p>
    ${unexpectedNotice(texts, chapter)}
  `;

  return email(texts, chapter, t("email.invitation.subject", { chapter: chapter.shortName }), content);
}

/** To someone who became an expert or admin and already has a password, from another chapter. */
export function membershipEmail(locale: Locale, chapter: ChapterInfo, firstName: string, address: string): Email {
  const texts = textsIn(locale);
  const { t } = texts;
  const link = `${pageUrl(chapter, locale, "/login")}?${new URLSearchParams({ email: address }).toString()}`;

  const content = `
    ${greeting(texts, firstName)}
    <p>${t("email.membership.intro", { chapter: e(chapter.fullName) })}</p>
    <p>${t("email.membership.password")}</p>
    <p>${ctaButton(chapter, link, t("email.loginLink.button"))}</p>
    <hr class="section-divider" />
    ${unexpectedNotice(texts, chapter)}
  `;

  return email(texts, chapter, t("email.invitation.subject", { chapter: chapter.shortName }), content);
}

/** Sent by an admin to someone who forgot their password. */
export function passwordLinkEmail(locale: Locale, chapter: ChapterInfo, firstName: string, link: string): Email {
  const texts = textsIn(locale);
  const { t } = texts;

  const content = `
    ${greeting(texts, firstName)}
    <p>${t("email.passwordLink.intro")}</p>
    <p>${ctaButton(chapter, link, t("email.passwordLink.button"))}</p>
    <p>${t("email.passwordLink.next", { hours: RESET_LINK_HOURS })}</p>
    <hr class="section-divider" />
    <p>${t("email.doNotForwardAccount")}</p>
    ${unexpectedNotice(texts, chapter)}
  `;

  return email(texts, chapter, t("email.passwordLink.subject", { chapter: chapter.shortName }), content);
}

/** After a new password was set, with a link or on the account page. */
export function passwordChangedEmail(locale: Locale, chapter: ChapterInfo, firstName: string): Email {
  const texts = textsIn(locale);
  const { t } = texts;

  const content = `
    ${greeting(texts, firstName)}
    <p>${t("email.passwordChanged.text")}</p>
    <p>${t("email.passwordChanged.wasYou")}</p>
    <hr class="section-divider" />
    ${unexpectedNotice(texts, chapter)}
  `;

  return email(texts, chapter, t("email.passwordChanged.subject", { chapter: chapter.shortName }), content);
}

/** To the old address, after an admin changed the email address of an account. */
export function emailChangedEmail(locale: Locale, chapter: ChapterInfo, firstName: string): Email {
  const texts = textsIn(locale);
  const { t } = texts;

  const content = `
    ${greeting(texts, firstName)}
    <p>${t("email.emailChanged.text")}</p>
    <p>${t("email.emailChanged.next")}</p>
    <hr class="section-divider" />
    ${unexpectedNotice(texts, chapter)}
  `;

  return email(texts, chapter, t("email.emailChanged.subject", { chapter: chapter.shortName }), content);
}

export type PlatformAdminsChange = "added" | "removed" | "newAddress";

/** To all other platform admins, after the script changed who is one. */
export function platformAdminsEmail(
  locale: Locale,
  chapter: ChapterInfo,
  firstName: string,
  { change, name, email: address }: { change: PlatformAdminsChange; name: string; email: string }
): Email {
  const texts = textsIn(locale);
  const { t } = texts;

  const content = `
    ${greeting(texts, firstName)}
    <p>${t(`email.platformAdmins.${change}`, { name: e(name), email: e(address) })}</p>
    <p>${t("email.platformAdmins.list")}</p>
    <hr class="section-divider" />
    <p>${t("email.platformAdmins.unexpected")}</p>
  `;

  return email(texts, chapter, t("email.platformAdmins.subject"), content);
}

/**
 * An inactive volunteer account will be deleted on `day` ("YYYY-MM-DD"): the
 * first notice, or the reminder shortly before.
 */
export function accountDeletionEmail(
  locale: Locale,
  chapter: ChapterInfo,
  { firstName, day, link, reminder }: { firstName: string; day: string; link: string; reminder: boolean }
): Email {
  const texts = textsIn(locale);
  const { t } = texts;
  const months = INACTIVE_MONTHS;
  const date = formatDate(locale, day, "date");

  const content = `
    ${greeting(texts, firstName)}
    <p>${t("email.deletion.intro", { months })}</p>
    <p><strong>${t(reminder ? "email.deletion.reminderDate" : "email.deletion.date", { date })}</strong></p>
    <p>${t("email.deletion.keep", { months })}</p>
    <p>${ctaButton(chapter, link, t("email.deletion.button"))}</p>
    <p>${t("email.deletion.nothingToDo")}</p>
    <p>${t("email.deletion.withoutAccount")}</p>
    <hr class="section-divider" />
    <p>${t("email.deletion.questions")}</p>
  `;

  const subject = t(reminder ? "email.deletion.reminderSubject" : "email.deletion.subject", { chapter: chapter.shortName });
  return email(texts, chapter, subject, content);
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

interface TomorrowAction extends DailyAction {
  endTime: string;
  address: string;
}

interface DailyUnsubscribe {
  firstName: string;
  lastName: string;
  actionTitle: string;
  actionDate: Date;
}

function signupItem({ firstName, lastName, email, phone, signalName }: DailySignup): string {
  const contact = signalName ? `Signal: ${e(signalName)}` : phone ? phoneLink(phone) : "";
  return `<li>${e(firstName)} ${e(lastName)} · ${e(email)}${contact ? ` · ${contact}` : ""}</li>`;
}

export function dailySummaryEmail(
  locale: Locale,
  chapter: ChapterInfo,
  expertName: string,
  date: Date,
  actions: DailyAction[],
  actionsTomorrow: TomorrowAction[] = [],
  unsubscribes: DailyUnsubscribe[] = []
): Email {
  const texts = textsIn(locale);
  const { t } = texts;
  const dateStr = formatDate(locale, date, "date");

  const tomorrowHtml = actionsTomorrow.length > 0
    ? `
      <h2>${t("email.dailySummary.tomorrow")}</h2>
      ${actionsTomorrow.map((a) => {
      const when = { date: formatDate(locale, a.date, "weekdayAndDay"), start: e(a.startTime), end: e(a.endTime) };
      const signupsList = a.signups.length > 0
        ? `<ul>${a.signups.map(signupItem).join("")}</ul>`
        : `<p><em>${t("email.dailySummary.none")}</em></p>`;
      return `
          <div class="action-card">
            <div class="action-card-title">${e(a.title)}</div>
            <p>📅 ${t("email.dailySummary.period", when)}</p>
            <p>📍 ${e(a.address)}</p>
            <p><span class="count-badge">${t("email.dailySummary.signups", { count: a.signups.length })}</span></p>
            ${signupsList}
          </div>
        `;
    }).join("")}
    `
    : "";

  const newSignupsHtml = actions.length > 0
    ? `
      <h2>${t("email.dailySummary.newSignups")}</h2>
      ${actions.map((a) => {
      const when = { date: formatDate(locale, a.date, "day"), start: e(a.startTime) };
      return `
          <div class="action-card">
            <div class="action-card-title">${e(a.title)}</div>
            <p>📅 ${t("email.dailySummary.start", when)}</p>
            <p><span class="count-badge">${t("email.dailySummary.newCount", { count: a.signups.length })}</span></p>
            <ul>${a.signups.map(signupItem).join("")}</ul>
          </div>
        `;
    }).join("")}
    `
    : "";

  const unsubscribesHtml = unsubscribes.length > 0
    ? `
      <h2>${t("email.dailySummary.newCancellations")}</h2>
      <ul>
        ${unsubscribes.map((a) =>
      `<li>${e(a.firstName)} ${e(a.lastName)} — ${e(a.actionTitle)} (${formatDate(locale, a.actionDate, "day")})</li>`
    ).join("")}
      </ul>
    `
    : "";

  const content = `
    ${greeting(texts, expertName)}
    <p>${t.markup("email.dailySummary.intro", { date: dateStr, strong })}</p>
    ${tomorrowHtml}
    ${tomorrowHtml && (newSignupsHtml || unsubscribesHtml) ? '<hr class="section-divider" />' : ""}
    ${newSignupsHtml}
    ${newSignupsHtml && unsubscribesHtml ? '<hr class="section-divider" />' : ""}
    ${unsubscribesHtml}
    <hr class="section-divider" />
    <p>${ctaButton(chapter, pageUrl(chapter, locale, "/manage/actions"), t("email.dailySummary.button"))}</p>
  `;

  return email(texts, chapter, t("email.dailySummary.subject", { date: dateStr }), content);
}
