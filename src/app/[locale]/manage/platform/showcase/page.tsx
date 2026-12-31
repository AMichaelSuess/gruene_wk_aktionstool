import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/ui/Card";
import { pageMessages } from "@/i18n/messages";
import { Link } from "@/i18n/navigation";
import Actions from "./Actions";
import Basics from "./Basics";
import Content from "./Content";
import Feedback from "./Feedback";
import Forms from "./Forms";
import ThemeSwitcher from "./ThemeSwitcher";

const SECTIONS = [
  { id: "basics", title: "Basics", Section: Basics },
  { id: "actions", title: "Buttons and choices", Section: Actions },
  { id: "forms", title: "Forms", Section: Forms },
  { id: "content", title: "Content", Section: Content },
  { id: "feedback", title: "Feedback", Section: Feedback },
];

/**
 * Every component of src/components/ui/ in every theme, for people who build
 * pages. A tool for developers, so it is in English only. Platform admins only,
 * like everything below /manage/platform (src/lib/roles.ts).
 */
export default async function ShowcasePage({ searchParams }: { searchParams: Promise<{ section?: string | string[] }> }) {
  const { section } = await searchParams;
  const { id: current, Section } = SECTIONS.find(({ id }) => id === section) ?? SECTIONS[0];
  return (
    <div lang="en">
      <PageHeader
        title="Showcase"
        description="Every component of the library, as the pages use it. Nothing here is saved or sent."
      />
      <div className="space-y-6">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <nav aria-label="Sections" className="flex flex-wrap gap-x-6 gap-y-2">
              {SECTIONS.map(({ id, title }) => (
                <Link
                  key={id}
                  href={`/manage/platform/showcase?section=${id}`}
                  aria-current={id === current ? "page" : undefined}
                  className={`border-b-[3px] py-1 font-bold text-ink focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
                    id === current ? "border-primary" : "border-transparent hover:border-line-strong"
                  }`}
                >
                  {title}
                </Link>
              ))}
            </nav>
            <ThemeSwitcher />
          </div>
        </Card>
        {/* The components of the public pages need their texts, too */}
        <NextIntlClientProvider messages={pageMessages(await getLocale(), "manage", "public")}>
          <Section />
        </NextIntlClientProvider>
      </div>
    </div>
  );
}
