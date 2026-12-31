"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/** The buttons at the end of a dialog, the one that goes ahead last */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-3">{children}</div>;
}

export default function Dialog({ open, onClose, title, children }: DialogProps) {
  const t = useTranslations("common");
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      dialog.showModal();
    } else {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      // m-auto centers the dialog (Tailwind's reset takes the <dialog>'s margin: auto away);
      // the width leaves a 1rem margin on each side on phones
      className="backdrop:bg-ink/60 bg-white rounded-card border-ui border-line shadow-ui-xl p-0 m-auto w-[calc(100%-2rem)] max-w-lg"
    >
      <div className="p-6">
        <div className="flex items-center justify-between mb-4 border-b-ui border-line pb-4">
          <h2 className="font-headline font-bold text-xl case-ui text-primary">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-ink hover:bg-ink hover:text-white rounded-button w-8 h-8 flex items-center justify-center border-ui border-line text-xl leading-none font-bold transition-colors"
            aria-label={t("close")}
          >
            &times;
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
