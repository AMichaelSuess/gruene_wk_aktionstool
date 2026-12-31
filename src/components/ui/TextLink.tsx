import AnyLink, { type AnyLinkProps } from "@/components/AnyLink";

/** A link in a text or, with `strong`, by itself. Always underlined, so it is not recognized by its color alone. */
export default function TextLink({ strong = false, className = "", ...props }: AnyLinkProps & { strong?: boolean }) {
  return (
    <AnyLink
      className={`text-primary underline underline-offset-2 hover:decoration-2 ${strong ? "font-bold" : ""} ${className}`}
      {...props}
    />
  );
}
