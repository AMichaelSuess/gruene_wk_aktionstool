import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import { districtConfig } from "@/lib/district-config";
import { theme } from "@/lib/theme";

interface AktionInfo {
  /** Set only where the card offers calendar links (confirmation email) */
  id?: string;
  titel: string;
  beschreibung?: string | null;
  datum: Date;
  startzeit: string;
  endzeit: string;
  adresse: string;
  ansprechpersonName: string;
  ansprechpersonEmail: string;
  ansprechpersonTelefon: string;
}

// Required in production (checked at startup in src/instrumentation.ts)
const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3200";

/**
 * Maskiert Werte für HTML. Namen, Titel und Adressen stammen aus Formularen –
 * ohne Maskierung könnte z. B. ein Vorname Links oder Markup in Mails einschleusen.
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
 * Telefonnummer als antippbarer Link. Die Nummern sind Freitext ("030/123 456",
 * "+49 (0)170 …"), für tel: zählen nur Ziffern und ein führendes "+".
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
  return `${baseUrl}/unsubscribe?token=${encodeURIComponent(token)}`;
}

// Farben und Formen kommen aus dem aktiven Theme (src/lib/theme.ts)
const t = theme.email;
/** Laufweite nur bei Versalien – ohne Uppercase sieht Sperrung falsch aus */
const ls = (em: string) => (t.textTransform === "uppercase" ? em : "0");
const ctaStyle = `display:inline-block;background-color:${t.primary};color:${t.primaryText};font-weight:700;text-transform:${t.textTransform};letter-spacing:${ls("0.08em")};font-size:14px;padding:12px 24px;text-decoration:none;border:${t.cardBorder};border-radius:${t.buttonRadius};box-shadow:${t.buttonShadow};margin-top:8px;`;

function baseLayout(content: string): string {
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
    .aktion-card { background: ${t.canvas}; border: ${t.cardBorder}; border-radius: ${t.radius}; padding: 20px; margin-bottom: 16px; box-shadow: ${t.cardShadow}; }
    .aktion-card-title { font-size: 17px; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.04em")}; margin: 0 0 12px 0; color: ${t.ink}; border-bottom: ${t.cardBorder}; padding-bottom: 8px; }
    .aktion-card p { margin: 5px 0; font-size: 15px; color: ${t.ink}; line-height: 1.5; text-align: left; }
    .aktion-card a { color: ${t.primary}; font-weight: 700; }
    .aktion-card .cancel-link { display: inline-block; margin-top: 12px; font-size: 15px; color: ${t.danger}; text-decoration: underline; font-weight: 700; }
    .change-row { border: ${t.cardBorder}; border-radius: ${t.radius}; padding: 12px 16px; margin-bottom: 8px; background: ${t.canvas}; }
    .change-row strong { font-weight: 700; text-transform: ${t.textTransform}; font-size: 12px; letter-spacing: ${ls("0.08em")}; display: block; margin-bottom: 4px; }
    .change-old { background: ${t.muted}; color: ${t.ink}; padding: 2px 6px; font-size: 14px; text-decoration: line-through; border: ${t.badgeBorder}; display: inline-block; }
    .change-arrow { font-size: 18px; font-weight: 700; margin: 0 6px; }
    .change-new { background: ${t.warning}; color: ${t.warningText}; padding: 2px 6px; font-size: 14px; font-weight: 700; border: ${t.badgeBorder}; display: inline-block; }
    .cta-button { ${ctaStyle} }
    .greeting { font-size: 24px; font-weight: 700; margin: 0 0 16px 0; text-align: left; }
    .section-divider { border: none; border-top: ${t.dividerBorder}; margin: 24px 0; }
    .badge-geaendert { background: ${t.warning}; color: ${t.warningText}; border: ${t.badgeBorder}; border-radius: ${t.buttonRadius}; padding: 2px 6px; font-size: 12px; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.06em")}; display: inline-block; }
    .badge-absage { background: ${t.danger}; color: ${t.dangerText}; border: ${t.badgeBorder}; border-radius: ${t.buttonRadius}; padding: 2px 6px; font-size: 12px; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.06em")}; display: inline-block; }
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
            ${theme.logo ? `<td width="64" valign="middle" style="padding-right: 16px;">
              <img src="${baseUrl}${theme.logo.onDark}" alt="Sonnenblume" width="48" height="48" style="display:block; border:0;" />
            </td>` : ""}
            <td valign="middle">
              <p class="subtitle" style="color: ${t.headerSubtitle}; font-size: 16px; letter-spacing: ${ls("0.2em")}; text-transform: ${t.textTransform}; margin: 0 0 4px 0; font-weight: 700;">${districtConfig.orgSubtitle}</p>
              <h1 style="color: ${t.headerText}; font-size: 20px; margin: 0; font-weight: 700; text-transform: ${t.textTransform}; letter-spacing: ${ls("0.08em")}; line-height: 1.2;">${districtConfig.orgFullName}</h1>
            </td>
          </tr>
        </table>
      </div>
      <div class="content" style="text-align: left;">
        ${content}
      </div>
      <div class="footer">
        <p>${districtConfig.orgFullName}</p>
        <p>Diese E-Mail wurde automatisch versendet. Bitte antworte nicht auf diese E-Mail.</p>
        <div class="footer-links">
          <a href="${baseUrl}/privacy">Datenschutzerklärung</a><span class="footer-separator">·</span><a href="${districtConfig.impressumUrl}">Impressum</a>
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
function kalenderLinks(aktionId: string): string {
  const id = encodeURIComponent(aktionId);
  const ics = `${baseUrl}/api/actions/${id}/calendar`;
  const google = `${baseUrl}/api/actions/${id}/calendar/google`;
  return `<p>📆 <a href="${e(ics)}">In den Kalender eintragen</a> · <a href="${e(google)}">Google Kalender</a></p>`;
}

function formatAktionCard(aktion: AktionInfo, cancelLink?: string): string {
  const datumStr = format(aktion.datum, "EEEE, d. MMMM yyyy", { locale: de });
  return `<div class="aktion-card">
    <div class="aktion-card-title">${e(aktion.titel)}</div>
    ${aktion.beschreibung
      // Umbruch auch mitten im Wort: eingefügte Links sind sonst breiter als die Karte
      ? `<p style="overflow-wrap:anywhere;word-break:break-word;">${e(aktion.beschreibung).replace(/\n/g, "<br>")}</p>`
      : ""}
    <p>📅 ${datumStr}</p>
    <p>🕐 ${e(aktion.startzeit)} – ${e(aktion.endzeit)} Uhr</p>
    <p>📍 ${e(aktion.adresse)}</p>
    <p>👋 Ansprechperson: ${e(aktion.ansprechpersonName)} · <a href="mailto:${e(aktion.ansprechpersonEmail)}">${e(aktion.ansprechpersonEmail)}</a> · ${phoneLink(aktion.ansprechpersonTelefon)}</p>
    ${aktion.id ? kalenderLinks(aktion.id) : ""}
    ${cancelLink ? `<p><a href="${e(cancelLink)}" class="cancel-link">❌ Von dieser Aktion abmelden →</a></p>` : ""}
  </div>`;
}

export function anmeldebestaetigungEmail(
  vorname: string,
  email: string,
  aktionen: AktionInfo[],
  cancelTokens?: string[]
): { subject: string; html: string } {
  const subject = `Deine Anmeldung bei ${districtConfig.orgShortName} – ${aktionen.length} Aktion${aktionen.length > 1 ? "en" : ""}`;

  const content = `
    <p class="greeting">Hallo ${e(vorname)},</p>
    <p>vielen Dank für deine Anmeldung und deine Unterstützung im Wahlkampf.</p>
    <p>Wenn sich deine Pläne ändern, kannst du dich jederzeit über den Link in der jeweiligen Aktion von der Teilnahme abmelden.</p>
    <p>Wir freuen uns auf dich! 💚</p>
    <p>Viele Grüße<br>
    <strong>${districtConfig.orgTeamNames}</strong><br>
    ${districtConfig.orgResponsible}</p>
    <hr class="section-divider" />
    <p>Du kannst dir jederzeit eine Übersicht aller Aktionen, für die du angemeldet bist, per E-Mail zusenden lassen: <a href="${baseUrl}/my-signups?email=${encodeURIComponent(email)}">Meine Anmeldungen per E-Mail anfordern →</a></p>
    <p>Du hast dich für ${aktionen.length > 1 ? "folgende Aktionen" : "folgende Aktion"} angemeldet:</p>
    <p>Im Anhang dieser E-Mail ${aktionen.length > 1 ? "findest du jede Aktion als Kalendereintrag" : "findest du die Aktion als Kalendereintrag"} (Datei mit der Endung .ics). Öffne die Datei oder tippe bei der Aktion auf „In den Kalender eintragen“.</p>
    ${aktionen.map((a, i) => {
    const cancelLink = cancelTokens?.[i]
      ? cancelUrl(cancelTokens[i])
      : undefined;
    return formatAktionCard(a, cancelLink);
  }).join("")}
  `;

  return { subject, html: baseLayout(content) };
}

export function aenderungsEmail(
  aktion: AktionInfo,
  changes: { field: string; oldValue: string; newValue: string }[],
  cancelToken?: string
): { subject: string; html: string } {
  const subject = `Änderung an Wahlkampfaktion: ${aktion.titel}`;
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
    <span class="badge-geaendert">Geändert</span>
    <h2 style="margin-top: 12px;">Änderung an deiner Aktion</h2>
    <p>Eine Aktion, für die du dich angemeldet hast, wurde geändert:</p>
    ${changesList}
    <hr class="section-divider" />
    <h3>Aktualisierte Details</h3>
    ${formatAktionCard(aktion, cancelLink)}
    <p>Bei Fragen wende dich bitte an die Ansprechperson der Aktion.</p>
  `;

  return { subject, html: baseLayout(content) };
}

export function absageEmail(aktion: AktionInfo): { subject: string; html: string } {
  const datumStr = format(aktion.datum, "d. MMMM yyyy", { locale: de });
  const subject = `Absage: ${aktion.titel} am ${datumStr}`;

  const content = `
    <span class="badge-absage">Abgesagt</span>
    <h2 style="margin-top: 12px;">Aktion abgesagt</h2>
    <p>Leider wurde die folgende Aktion abgesagt:</p>
    ${formatAktionCard(aktion)}
    <hr class="section-divider" />
    <p>Wir bedauern die Unannehmlichkeiten. Schau gerne auf <a href="${baseUrl}">unserer Seite</a> nach weiteren Aktionen, bei denen du mitmachen kannst!</p>
  `;

  return { subject, html: baseLayout(content) };
}

interface AktionInfoWithToken extends AktionInfo {
  cancelToken?: string;
}

export function meineAktionenEmail(
  aktionen: AktionInfoWithToken[]
): { subject: string; html: string } {
  const subject = `Deine Anmeldungen bei ${districtConfig.orgShortName}`;

  const aktionenHtml = aktionen.length > 0
    ? `
      <p>Du bist aktuell für folgende ${aktionen.length > 1 ? "Aktionen" : "Aktion"} angemeldet:</p>
      ${aktionen.map((a) => {
      const cancelLink = a.cancelToken
        ? cancelUrl(a.cancelToken)
        : undefined;
      return formatAktionCard(a, cancelLink);
    }).join("")}
    `
    : `<p>Du hast aktuell keine offenen Anmeldungen.</p>`;

  const content = `
    <h2>Deine Anmeldungen</h2>
    <p>Du hast eine Übersicht deiner Anmeldungen angefordert.</p>
    ${aktionenHtml}
    <hr class="section-divider" />
    <p>Bei Fragen wende dich gerne an uns.</p>
  `;

  return { subject, html: baseLayout(content) };
}

export function erinnerungsEmail(
  vorname: string,
  aktionen: (AktionInfo & { cancelToken?: string | null })[],
): { subject: string; html: string } {
  const subject = `Erinnerung: Deine Aktionen morgen – ${districtConfig.orgShortName}`;

  const content = `
    <p class="greeting">Hallo ${e(vorname)},</p>
    <p>morgen ist es so weit! Morgen ${aktionen.length > 1 ? "finden folgende Aktionen" : "findet folgende Aktion"} statt:</p>
    ${aktionen.map((a) => {
    const cancelLink = a.cancelToken
      ? cancelUrl(a.cancelToken)
      : undefined;
    return formatAktionCard(a, cancelLink);
  }).join("")}
    <hr class="section-divider" />
    <p>Falls du doch nicht kommen kannst, melde dich bitte rechtzeitig über den Abmelde-Link in der jeweiligen Aktion ab und schreibe der Ansprechperson eine kurze Nachricht.</p>
    <p>Viele Grüße<br>
    <strong>${districtConfig.orgTeamNames}</strong><br>
    ${districtConfig.orgResponsible}</p>
  `;

  return { subject, html: baseLayout(content) };
}

interface TagesAnmeldung {
  vorname: string;
  nachname: string;
  email: string;
  telefon?: string | null;
  signalName?: string | null;
}

interface TagesAktion {
  titel: string;
  datum: Date;
  startzeit: string;
  anmeldungen: TagesAnmeldung[];
}

interface MorgenAktion {
  titel: string;
  datum: Date;
  startzeit: string;
  endzeit: string;
  adresse: string;
  anmeldungen: TagesAnmeldung[];
}

interface TagesAbmeldung {
  vorname: string;
  nachname: string;
  aktionTitel: string;
  aktionDatum: Date;
}

export function tagesUebersichtEmail(
  expertName: string,
  datum: Date,
  aktionen: TagesAktion[],
  aktionenMorgen: MorgenAktion[] = [],
  abmeldungen: TagesAbmeldung[] = []
): { subject: string; html: string } {
  const datumStr = format(datum, "d. MMMM yyyy", { locale: de });
  const subject = `Neue Anmeldungen – Tagesübersicht ${datumStr}`;

  const morgenHtml = aktionenMorgen.length > 0
    ? `
      <h2>Morgen findet statt</h2>
      ${aktionenMorgen.map((a) => {
      const aktionDatum = format(a.datum, "EEEE, d. MMMM", { locale: de });
      const anmeldungenList = a.anmeldungen.length > 0
        ? `<ul>${a.anmeldungen.map((an) => {
          const kontakt = an.signalName
            ? `Signal: ${e(an.signalName)}`
            : an.telefon ? phoneLink(an.telefon) : "";
          return `<li>${e(an.vorname)} ${e(an.nachname)} · ${e(an.email)}${kontakt ? ` · ${kontakt}` : ""}</li>`;
        }).join("")}</ul>`
        : `<p><em>Noch keine Anmeldungen.</em></p>`;
      return `
          <div class="aktion-card">
            <div class="aktion-card-title">${e(a.titel)}</div>
            <p>📅 ${aktionDatum}, ${e(a.startzeit)}–${e(a.endzeit)} Uhr</p>
            <p>📍 ${e(a.adresse)}</p>
            <p><span class="count-badge">${a.anmeldungen.length} Anmeldung${a.anmeldungen.length !== 1 ? "en" : ""}</span></p>
            ${anmeldungenList}
          </div>
        `;
    }).join("")}
    `
    : "";

  const neueAnmeldungenHtml = aktionen.length > 0
    ? `
      <h2>Neue Anmeldungen heute</h2>
      ${aktionen.map((a) => {
      const anmeldungenList = a.anmeldungen
        .map((an) => {
          const kontakt = an.signalName
            ? `Signal: ${e(an.signalName)}`
            : an.telefon ? phoneLink(an.telefon) : "";
          return `<li>${e(an.vorname)} ${e(an.nachname)} · ${e(an.email)}${kontakt ? ` · ${kontakt}` : ""}</li>`;
        })
        .join("");
      const aktionDatum = format(a.datum, "d. MMMM", { locale: de });
      return `
          <div class="aktion-card">
            <div class="aktion-card-title">${e(a.titel)}</div>
            <p>📅 ${aktionDatum}, ${e(a.startzeit)} Uhr</p>
            <p><span class="count-badge">${a.anmeldungen.length} neu</span></p>
            <ul>${anmeldungenList}</ul>
          </div>
        `;
    }).join("")}
    `
    : "";

  const abmeldungenHtml = abmeldungen.length > 0
    ? `
      <h2>Abmeldungen heute</h2>
      <ul>
        ${abmeldungen.map((a) => {
      const aktionDatum = format(a.aktionDatum, "d. MMMM", { locale: de });
      return `<li>${e(a.vorname)} ${e(a.nachname)} — ${e(a.aktionTitel)} (${aktionDatum})</li>`;
    }).join("")}
      </ul>
    `
    : "";

  const content = `
    <p class="greeting">Hallo ${e(expertName)}!</p>
    <p>Tagesübersicht für <strong>${datumStr}</strong>.</p>
    ${morgenHtml}
    ${morgenHtml && (neueAnmeldungenHtml || abmeldungenHtml) ? '<hr class="section-divider" />' : ""}
    ${neueAnmeldungenHtml}
    ${neueAnmeldungenHtml && abmeldungenHtml ? '<hr class="section-divider" />' : ""}
    ${abmeldungenHtml}
    <hr class="section-divider" />
    <p><a href="${baseUrl}/manage/actions" class="cta-button" style="${ctaStyle}">Zum internen Bereich →</a></p>
  `;

  return { subject, html: baseLayout(content) };
}
