import TextLink from "@/components/ui/TextLink";

/** On top of an English legal text; `page` is the same page in both languages */
export default function TranslationNote({ page }: { page: "/privacy" | "/imprint" }) {
  return (
    <p>
      This is a translation. Only the{" "}
      <TextLink href={page} locale="de">
        German version
      </TextLink>{" "}
      is legally binding.
    </p>
  );
}
