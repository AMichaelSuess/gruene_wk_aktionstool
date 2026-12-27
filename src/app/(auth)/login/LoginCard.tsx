import type { ReactNode } from "react";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";

/** Frame of the login pages: logo, chapter, a card with `title`, link back */
export default function LoginCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mb-4 flex justify-center"><BrandLogo variant="onLight" size={64} /></div>
          <h1 className="font-headline text-3xl font-bold text-primary case-ui tracking-ui">
            {process.env.NEXT_PUBLIC_ORG_SHORT_NAME || "B90/GRÜNE Berlin-Mitte"}
          </h1>
          <p className="text-gray-600 mt-2">Wahlkampf-Aktionsportal</p>
        </div>

        <div className="bg-white rounded-card border-ui border-line p-6 sm:p-8 shadow-ui-lg">
          <h2 className="font-headline text-xl font-bold text-primary case-ui mb-6">{title}</h2>
          {children}
        </div>

        <p className="text-center text-sm text-gray-500 mt-6">
          Nur für Wahlkampfexpert*innen und Administrator*innen.
        </p>
        <div className="text-center mt-3">
          <Link href="/" className="text-sm text-gray-500 hover:text-primary transition-colors">
            ← Zurück zur Übersicht
          </Link>
        </div>
      </div>
    </div>
  );
}

export function LoginError({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="bg-white rounded-control border-ui border-danger text-ink p-3 text-sm font-bold">
      {children}
    </div>
  );
}
