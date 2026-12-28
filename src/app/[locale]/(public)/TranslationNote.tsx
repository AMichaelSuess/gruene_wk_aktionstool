import { Link } from "@/i18n/navigation";

/** On top of an English legal text; `page` is the same page in both languages */
export default function TranslationNote({ page }: { page: "/privacy" | "/imprint" }) {
  return (
    <p>
      This is a translation. Only the{" "}
      <Link href={page} locale="de" className="text-primary underline">
        German version
      </Link>{" "}
      is legally binding.
    </p>
  );
}
