import TextLink from "@/components/ui/TextLink";
import type { ReactNode } from "react";

/** Building blocks of the English privacy policy */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-headline text-xl font-bold text-primary case-ui mb-3">{title}</h2>
      {children}
    </section>
  );
}

export function MailLink({ email }: { email: string }) {
  return (
    <TextLink href={`mailto:${email}`}>
      {email}
    </TextLink>
  );
}

export function ExternalLink({ href, children = href }: { href: string; children?: ReactNode }) {
  return (
    <TextLink href={href} className="break-all" target="_blank" rel="noopener noreferrer">
      {children}
    </TextLink>
  );
}
