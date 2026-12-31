import AnyLink, { type AnyLinkProps } from "@/components/AnyLink";
import { buttonClassName, type ButtonSize, type ButtonVariant } from "./buttonStyles";

interface ButtonLinkProps extends AnyLinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** A link that looks like a Button. Never put a Button into a link: it would be two stops for the keyboard. */
export default function ButtonLink({ variant, size, className = "", ...props }: ButtonLinkProps) {
  return <AnyLink className={`${buttonClassName(variant, size)} ${className}`} {...props} />;
}
