/**
 * Builds a readable text version from the HTML of our email templates.
 * Emails with a text part land in spam less often and are readable in programs
 * that show only text. Deliberately simple – it only has to understand the HTML
 * from src/lib/email-templates.ts, not arbitrary HTML.
 */
export function htmlToText(html: string): string {
  let text = html
    // The head (styles, meta) and images have no text content
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<img[^>]*>/gi, "")
    // Line breaks in the source are only whitespace in HTML
    .replace(/\s+/g, " ")
    // Links: label plus address, because text can't be clicked
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, label: string) => {
      const cleanLabel = stripTags(label).replace(/\s*→\s*$/, "").trim();
      // Spaces around it so nothing sticks to the following text.
      // mailto:/tel: links already show the address or number as their label.
      if (/^(mailto|tel):/i.test(href)) return ` ${cleanLabel || href.replace(/^[a-z]+:/i, "")} `;
      return cleanLabel === href || cleanLabel === "" ? ` ${href} ` : ` ${cleanLabel}: ${href} `;
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<hr[^>]*>/gi, "\n\n----------\n\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|h[1-6]|ul|tr)>/gi, "\n\n")
    .replace(/<(h[1-6])[^>]*>/gi, "\n\n");

  text = decodeEntities(stripTags(text));

  return text
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // last, so that e.g. "&amp;lt;" becomes "&lt;" and not "<"
    .replace(/&amp;/g, "&");
}
