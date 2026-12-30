import { useId, useState, type ChangeEvent, type ChangeEventHandler, type FormEvent, type FormEventHandler } from "react";
import { useTranslations } from "next-intl";
import { fieldErrorText } from "@/lib/error-text";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

interface Options<E extends Field> {
  /** Message from the page, e.g. after its own check. Comes before the browser's. */
  error?: string;
  /** Text for an empty required field, if the general one doesn't fit */
  requiredText?: string;
  /** ID of a hint that is not part of the label */
  hintId?: string;
  onChange?: ChangeEventHandler<E>;
  onInvalid?: FormEventHandler<E>;
}

/**
 * Shows what the browser finds wrong with a field (`required`, `minLength`,
 * `type="email"`, …) as a FieldError in the language of the page. Without it, the browser shows
 * its own bubble, in its own language and style. The browser still does the
 * check, so a form with an invalid field is not sent.
 *
 * Input, Select and Textarea use it. Any other field with such an attribute
 * needs it too: spread `fieldProps` and show `message` in a FieldError with `errorId`.
 */
export function useFieldError<E extends Field>({ error, requiredText, hintId, onChange, onInvalid }: Options<E>) {
  const t = useTranslations();
  const errorId = useId();
  const [found, setFound] = useState("");
  const message = error || found;

  return {
    message,
    errorId,
    fieldProps: {
      "aria-invalid": message ? true : undefined,
      "aria-describedby": [message && errorId, hintId].filter(Boolean).join(" ") || undefined,
      onInvalid(e: FormEvent<E>) {
        const field = e.currentTarget;
        // No bubble. Then the browser doesn't jump to the first field either
        e.preventDefault();
        setFound(fieldErrorText(t, field, requiredText));
        if (field.form?.querySelector(":is(input, select, textarea):invalid") === field) field.focus();
        onInvalid?.(e);
      },
      onChange(e: ChangeEvent<E>) {
        // Only updates a message that is already there: nobody is corrected while typing
        if (found) setFound(e.currentTarget.validity.valid ? "" : fieldErrorText(t, e.currentTarget, requiredText));
        onChange?.(e);
      },
    },
  };
}
