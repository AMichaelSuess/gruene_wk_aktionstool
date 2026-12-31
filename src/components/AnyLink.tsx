import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";

export type AnyLinkProps = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/**
 * Link for pages, <a> for everything else: downloads and other files of the API,
 * email addresses and other websites. ButtonLink and TextLink are built on it.
 */
export default function AnyLink({ href, locale, prefetch, replace, scroll, ...props }: AnyLinkProps) {
  if (/^(\/api\/|[a-z]+:)/.test(href)) return <a href={href} {...props} />;
  return <Link href={href} locale={locale} prefetch={prefetch} replace={replace} scroll={scroll} {...props} />;
}
