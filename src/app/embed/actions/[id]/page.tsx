"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AnmeldeFormular, {
  BEREITS_ANGEMELDET_HINWEIS,
  fehlerText,
  type AnmeldeErgebnis,
} from "@/components/AnmeldeFormular";
import KalenderEintragen from "@/components/KalenderEintragen";
import { readJson, type ActionDetail, type PublicActionDetail } from "@/lib/api";

export default function EmbedAktionPage() {
  const params = useParams();
  const aktionId = params.id as string;

  const [aktionTitle, setAktionTitle] = useState<string>("");
  const [beschreibung, setBeschreibung] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [ergebnis, setErgebnis] = useState<AnmeldeErgebnis | null>(null);

  useEffect(() => {
    const sendHeight = () => {
      const h = document.documentElement.scrollHeight;
      window.parent.postMessage({ type: 'grn-actions-resize', height: h }, '*');
    };
    sendHeight();
    const ro = new ResizeObserver(sendHeight);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);


  useEffect(() => {
    if (!aktionId) return;

    fetch(`/api/actions/${aktionId}`)
      .then((res) => (res.ok ? readJson<ActionDetail | PublicActionDetail>(res) : null))
      .then((data) => {
        if (data?.titel) setAktionTitle(data.titel);
        if (data?.beschreibung) setBeschreibung(data.beschreibung);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [aktionId]);

  if (loading) {
    return (
      <div className="p-4 text-center text-sm text-gray-500">
        Aktion wird geladen…
      </div>
    );
  }

  if (!aktionTitle) {
    return (
      <div className="p-4 text-center text-red-600 font-bold case-ui text-sm">
        Aktion nicht gefunden
      </div>
    );
  }

  if (ergebnis?.success) {
    return (
      <div className="p-6 rounded-card bg-white text-ink border-ui border-line shadow-ui">
        <h2 className="font-headline text-xl font-bold case-ui text-primary mb-2">
          Anmeldung erfolgreich!
        </h2>
        <p>Vielen Dank für deine Anmeldung. Du erhältst in Kürze eine Bestätigungs-E-Mail.</p>
        <p className="mt-2">{BEREITS_ANGEMELDET_HINWEIS}</p>
        <KalenderEintragen aktionId={aktionId} className="mt-4" />
      </div>
    );
  }

  if (ergebnis) {
    return (
      <div role="alert" className="p-6 rounded-card bg-white text-ink border-ui border-line shadow-ui">
        <h2 className="font-headline text-xl font-bold case-ui text-danger mb-2">
          Anmeldung nicht möglich
        </h2>
        <p>{fehlerText(ergebnis.error)}</p>
      </div>
    );
  }


  return (
    <div className="p-4">
      <h2 className="font-headline text-xl md:text-2xl font-bold case-ui text-primary mb-4">
        Anmeldung
        <br />
        <span className="text-ink text-lg font-normal">{aktionTitle}</span>
      </h2>

      {beschreibung && (
        <p className="-mt-2 mb-4 text-base text-ink whitespace-pre-line break-words">
          {beschreibung}
        </p>
      )}

      <AnmeldeFormular
        selectedIds={[aktionId]}
        onSuccess={(ergebnisse) =>
          setErgebnis(ergebnisse[0] ?? { aktionId, success: true })
        }
      />
    </div>
  );
}
