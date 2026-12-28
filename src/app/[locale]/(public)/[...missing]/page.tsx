import { notFound } from "next/navigation";

/** Every address with a language but without a page of its own: shows not-found.tsx with the status 404 */
export default function MissingPage() {
  notFound();
}
