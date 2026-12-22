"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { KATEGORIEN } from "@/lib/kategorien";
import { BESCHREIBUNG_MAX } from "@/lib/beschreibung";
import {
  ALLE_WAHLKREISE_WERT,
  WAHLKREIS_LABEL,
  wahlkreisIdFuerApi,
  wahlkreisOptionen,
} from "@/lib/wahlkreis-label";
import TeamAuswahl from "@/components/TeamAuswahl";
import PageHeader from "@/components/PageHeader";
import HeuteHinweis from "@/components/HeuteHinweis";
import {
  readJson,
  type ActionDetail,
  type District,
  type ErrorBody,
  type PublicActionDetail,
  type Team,
} from "@/lib/api";

export default function EditAktionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { data: session } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  const [wahlkreise, setWahlkreise] = useState<District[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Wer am Aktionstag nur Treffpunkt o. Ae. korrigiert, braucht den Hinweis nicht
  const [bisherigesDatum, setBisherigesDatum] = useState("");

  const [form, setForm] = useState({
    titel: "",
    beschreibung: "",
    datum: "",
    startzeit: "",
    endzeit: "",
    adresse: "",
    wahlkreisId: "",
    kategorie: "",
    ansprechpersonName: "",
    ansprechpersonEmail: "",
    ansprechpersonTelefon: "",
    maxTeilnehmer: "",
  });

  useEffect(() => {
    Promise.all([
      // Without access to the action the route sends the public view, without contact details
      fetch(`/api/actions/${id}`).then((r) => readJson<ActionDetail | PublicActionDetail>(r)),
      fetch("/api/districts").then((r) => readJson<District[]>(r)),
      fetch("/api/teams").then((r) => readJson<Team[]>(r)),
    ]).then(([aktion, wk, tm]) => {
      setWahlkreise(wk);
      setTeams(tm);
      setTeamIds((aktion.teams ?? []).map((t) => t.id));
      setBisherigesDatum(aktion.datum.split("T")[0]);
      setForm({
        titel: aktion.titel,
        beschreibung: aktion.beschreibung ?? "",
        datum: aktion.datum.split("T")[0],
        startzeit: aktion.startzeit,
        endzeit: aktion.endzeit,
        adresse: aktion.adresse,
        wahlkreisId: aktion.wahlkreisId ?? ALLE_WAHLKREISE_WERT,
        kategorie: aktion.kategorie ?? "",
        ansprechpersonName: aktion.ansprechpersonName,
        ansprechpersonEmail: "ansprechpersonEmail" in aktion ? aktion.ansprechpersonEmail : "",
        ansprechpersonTelefon: "ansprechpersonTelefon" in aktion ? aktion.ansprechpersonTelefon : "",
        maxTeilnehmer: aktion.maxTeilnehmer?.toString() || "",
      });
      setLoading(false);
    });
  }, [id]);

  function updateForm(field: string, value: string) {
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const body = {
      ...form,
      wahlkreisId: wahlkreisIdFuerApi(form.wahlkreisId),
      teamIds,
      maxTeilnehmer: form.maxTeilnehmer ? parseInt(form.maxTeilnehmer) : null,
    };

    const res = await fetch(`/api/actions/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      router.push("/manage/actions");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(data.error || "Fehler beim Speichern");
    }
    setSaving(false);
  }

  if (loading) {
    return <div className="text-gray-500">Lade Aktion...</div>;
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Aktion bearbeiten" />

      <Card>
        <CardHeader>
          <CardTitle>{form.titel}</CardTitle>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Titel"
            value={form.titel}
            onChange={(e) => updateForm("titel", e.target.value)}
            required
          />

          <Textarea
            label="Beschreibung"
            hint="optional, wird öffentlich bei der Aktion angezeigt"
            value={form.beschreibung}
            onChange={(e) => updateForm("beschreibung", e.target.value)}
            maxLength={BESCHREIBUNG_MAX}
            placeholder="z.B. Was passiert bei der Aktion und was sollen die Aktiven mitbringen?"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Datum"
              type="date"
              value={form.datum}
              onChange={(e) => updateForm("datum", e.target.value)}
              required
            />
            <Input
              label="Startzeit"
              type="time"
              value={form.startzeit}
              onChange={(e) => updateForm("startzeit", e.target.value)}
              required
            />
            <Input
              label="Endzeit"
              type="time"
              value={form.endzeit}
              onChange={(e) => updateForm("endzeit", e.target.value)}
              required
            />
          </div>

          {form.datum !== bisherigesDatum && <HeuteHinweis datum={form.datum} />}

          <Input
            label="Adresse"
            value={form.adresse}
            onChange={(e) => updateForm("adresse", e.target.value)}
            required
          />

          <Select
            label={WAHLKREIS_LABEL}
            value={form.wahlkreisId}
            onChange={(e) => updateForm("wahlkreisId", e.target.value)}
            options={wahlkreisOptionen(wahlkreise)}
          />

          <Select
            label="Art der Aktion"
            value={form.kategorie}
            onChange={(e) => updateForm("kategorie", e.target.value)}
            options={KATEGORIEN}
            placeholder="Bitte wählen"
            required
          />

          <TeamAuswahl
            teams={teams}
            value={teamIds}
            onChange={setTeamIds}
            ownTeamIds={session?.user.teamIds}
            isAdmin={isAdmin}
          />

          <div className="border-t border-gray-200 pt-4 mt-4">
            <h3 className="font-bold text-gray-700 mb-3">Ansprechperson</h3>
            <div className="space-y-4">
              <Input
                label="Name"
                value={form.ansprechpersonName}
                onChange={(e) => updateForm("ansprechpersonName", e.target.value)}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="E-Mail"
                  type="email"
                  value={form.ansprechpersonEmail}
                  onChange={(e) => updateForm("ansprechpersonEmail", e.target.value)}
                  required
                />
                <Input
                  label="Telefon"
                  type="tel"
                  value={form.ansprechpersonTelefon}
                  onChange={(e) => updateForm("ansprechpersonTelefon", e.target.value)}
                  required
                />
              </div>
              <p className="text-sm text-gray-600">
                An diese E-Mail-Adresse schicken wir jeden Tag eine Übersicht mit Namen und Kontaktdaten
                aller Angemeldeten. Bitte prüfe sie genau.
              </p>
            </div>
          </div>

          <Input
            label="Max. Teilnehmer (optional)"
            type="number"
            value={form.maxTeilnehmer}
            onChange={(e) => updateForm("maxTeilnehmer", e.target.value)}
            min="1"
            placeholder="Unbegrenzt"
          />

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 rounded-lg p-3 text-sm">
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={saving}>
              Änderungen speichern
            </Button>
            <Button variant="ghost" type="button" onClick={() => router.back()}>
              Abbrechen
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
