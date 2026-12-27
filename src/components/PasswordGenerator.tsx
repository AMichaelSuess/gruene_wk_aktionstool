"use client";

import Button from "@/components/ui/Button";
import { toast } from "@/components/ui/Toaster";
import { generatePassword } from "@/lib/password";

interface PasswordGeneratorProps {
  /** The generated password, "" before the first click */
  value: string;
  onChange: (password: string) => void;
  /** Label of the button that saves it */
  saveLabel: string;
}

/**
 * Button for a random password, shown so the admin can pass it on. There is
 * no field to type one: nobody should invent a weak one for someone else.
 */
export default function PasswordGenerator({ value, onChange, saveLabel }: PasswordGeneratorProps) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Passwort kopiert");
    } catch {
      toast.error("Das Passwort konnte nicht kopiert werden.", { description: "Bitte schreibe es ab." });
    }
  }

  return (
    <div className="space-y-3">
      {value && (
        <div className="rounded-control border-ui border-line p-3 space-y-3">
          <p className="font-mono text-lg font-bold break-words" data-testid="generated-password">{value}</p>
          <Button type="button" size="sm" variant="secondary" onClick={copy}>
            Passwort kopieren
          </Button>
          <ul className="list-disc pl-5 text-sm text-gray-600 space-y-1">
            <li>Kopiere das Passwort jetzt. Es wird später nicht mehr angezeigt.</li>
            <li>Es gilt erst, wenn du auf „{saveLabel}“ klickst.</li>
            <li>
              Schicke es der Person über Signal. Schalte dort vorher „Verschwindende Nachrichten“ ein.
            </li>
            <li>Beim ersten Anmelden muss die Person ein eigenes Passwort wählen.</li>
          </ul>
        </div>
      )}
      <Button type="button" variant="secondary" onClick={() => onChange(generatePassword())}>
        {value ? "Anderes Passwort erzeugen" : "Neues Passwort erzeugen"}
      </Button>
    </div>
  );
}
