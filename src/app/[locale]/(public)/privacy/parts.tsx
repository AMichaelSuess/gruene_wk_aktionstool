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
    <a href={`mailto:${email}`} className="text-primary underline">
      {email}
    </a>
  );
}

export function ExternalLink({ href, children = href }: { href: string; children?: ReactNode }) {
  return (
    <a href={href} className="text-primary underline break-all" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
