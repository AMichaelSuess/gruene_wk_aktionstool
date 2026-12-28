"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import TeamSelection from "@/components/TeamSelection";
import { categoryLabel } from "@/lib/categories";
import { useChapter } from "@/components/ChapterProvider";
import { districtWords } from "@/lib/district-label";
import { toast } from "@/components/ui/Toaster";
import { readJson, type ErrorBody, type ImportDone, type ImportPreview } from "@/lib/api";

type ValidationResult = ImportPreview["results"][number];

interface ExcelUploadProps {
  teams: { id: string; name: string }[];
  // Teams for all rows without their own entry in the "Teams" column
  teamIds: string[];
  onTeamIdsChange: (teamIds: string[]) => void;
  ownTeamIds?: string[];
  isAdmin?: boolean;
}

/** "3 Aktion(en) importiert.", with a notice when some have no map point yet */
function importedText({ created, withoutCoordinates, geocodeLimit }: ImportDone): string {
  const notice =
    withoutCoordinates > 0
      ? ` ${withoutCoordinates} Aktion(en) haben noch keinen Kartenpunkt, weil höchstens ${geocodeLimit} verschiedene Adressen pro Import gesucht werden. Er wird ergänzt, sobald die Aktion bearbeitet und gespeichert wird.`
      : "";
  return `${created} Aktion(en) importiert.${notice}`;
}

export default function ExcelUpload({
  teams,
  teamIds,
  onTeamIdsChange,
  ownTeamIds,
  isAdmin = false,
}: ExcelUploadProps) {
  const { apiErrorText, issueText } = useErrorText();
  const chapter = useChapter();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [results, setResults] = useState<ValidationResult[]>([]);
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState("");
  // Set only when the page stays open after the import, to list the addresses
  const [done, setDone] = useState<ImportDone | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  async function handleFile(file: File) {
    setFileName(file.name);
    setSelectedFile(file);
    setUploading(true);

    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/actions/import", {
      method: "POST",
      body: formData,
    });

    const data = await readJson<ImportPreview | ErrorBody>(res);
    setResults("results" in data ? data.results : []);
    setUploading(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }

  async function handleImport() {
    // For experts, rows without their own "Teams" entry need a selection
    const rowsWithoutTeams = results.some(
      (r) => r.valid && !(Array.isArray(r.row.teams) && r.row.teams.length > 0)
    );
    if (!isAdmin && teams.length > 0 && teamIds.length === 0 && rowsWithoutTeams) {
      toast.warning("Bitte wähle mindestens ein Team aus.");
      return;
    }

    setImporting(true);

    const formData = new FormData();
    const file = selectedFile ?? fileInputRef.current?.files?.[0];
    if (!file) {
      setImporting(false);
      return;
    }

    formData.append("file", file);
    formData.append("import", "true");
    for (const teamId of teamIds) {
      formData.append("teamIds", teamId);
    }

    const res = await fetch("/api/actions/import", {
      method: "POST",
      body: formData,
    });

    if (res.ok) {
      // Notice when not all actions got a map point
      const data = await readJson<ImportDone>(res).catch(() => null);
      if (data && data.notFound.length > 0) {
        // Too much for a toast, and each one needs a correction
        setDone(data);
        setImporting(false);
        return;
      }
      if (!data) toast.success("Der Import ist abgeschlossen.");
      else if (data.withoutCoordinates > 0) toast.warning(importedText(data));
      else toast.success(importedText(data));
      router.push("/manage/actions");
    } else {
      // Show the server's reason (e.g. unknown team), if any
      const data = await readJson<ErrorBody>(res).catch(() => null);
      toast.error("Der Import ist fehlgeschlagen.", { description: apiErrorText(data, "") || undefined });
    }
    setImporting(false);
  }

  if (done) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Import abgeschlossen</CardTitle>
        </CardHeader>
        <div role="status" className="space-y-3">
          <p>{importedText(done)}</p>
          <p>
            <strong>Diese Aktionen erscheinen nicht auf der Karte</strong>, weil ihre Adresse nicht gefunden wurde.
            Bitte prüfe die Schreibweise. Stimmt sie, speichere die Aktion später noch einmal.
          </p>
        </div>
        <ul className="my-4 border-ui border-line rounded-card divide-y-ui divide-line">
          {done.notFound.map((action) => (
            <li key={action.id} className="p-3">
              <Link
                href={`/manage/actions/${action.id}`}
                aria-label={`${action.title} bearbeiten`}
                className="font-bold text-primary underline break-words"
              >
                {action.title}
              </Link>
              <p className="text-sm break-words">{action.address}</p>
            </li>
          ))}
        </ul>
        <Button onClick={() => router.push("/manage/actions")}>Zu den Aktionen</Button>
      </Card>
    );
  }

  const validCount = results.filter((r) => r.valid).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Excel-Import</CardTitle>
      </CardHeader>

      <div className="mb-4">
        <a
          href="/api/actions/import-template"
          download
          className="text-primary hover:underline text-sm font-medium"
        >
          📥 Vorlage herunterladen
        </a>
      </div>

      <div className="mb-4">
        <TeamSelection
          teams={teams}
          value={teamIds}
          onChange={onTeamIdsChange}
          ownTeamIds={ownTeamIds}
          isAdmin={isAdmin}
          hint="Die Auswahl gilt für alle Zeilen, bei denen die Spalte „Teams“ in der Excel-Datei leer ist."
        />
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`border-ui border-dashed rounded-xl p-8 text-center transition-colors ${
          dragOver ? "border-success bg-success/5" : "border-gray-300"
        }`}
      >
        <p className="text-gray-500 mb-3">
          Excel-Datei hierher ziehen oder
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx"
          onChange={handleFileInput}
          className="hidden"
        />
        <Button
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          loading={uploading}
        >
          Datei wählen
        </Button>
        {fileName && (
          <p className="text-sm text-gray-600 mt-2">📄 {fileName}</p>
        )}
      </div>

      {results.length > 0 && (
        <div className="mt-6">
          <h3 className="font-bold text-gray-700 mb-3">
            Vorschau: {validCount} von {results.length} Zeilen gültig
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[600px]">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-2 px-2">#</th>
                  <th className="text-left py-2 px-2">Status</th>
                  <th className="text-left py-2 px-2">Titel</th>
                  <th className="text-left py-2 px-2">Datum</th>
                  <th className="text-left py-2 px-2">Adresse</th>
                  <th className="text-left py-2 px-2">{districtWords(chapter).short}</th>
                  <th className="text-left py-2 px-2">Kategorie</th>
                  <th className="text-left py-2 px-2">Teams</th>
                  <th className="text-left py-2 px-2">Fehler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {results.map((r) => (
                  <tr
                    key={r.index}
                    className={r.valid ? "bg-green-50" : "bg-red-50"}
                  >
                    <td className="py-2 px-2">{r.index + 1}</td>
                    <td className="py-2 px-2">
                      <Badge variant={r.valid ? "success" : "danger"}>
                        {r.valid ? "OK" : "Fehler"}
                      </Badge>
                    </td>
                    <td className="py-2 px-2">{String(r.row.title || "")}</td>
                    <td className="py-2 px-2">{String(r.row.date || "")}</td>
                    <td className="py-2 px-2">{String(r.row.address || "")}</td>
                    <td className="py-2 px-2">{String(r.row.district || "")}</td>
                    <td className="py-2 px-2">
                      {categoryLabel(String(r.row.category || ""))}
                    </td>
                    <td className="py-2 px-2">
                      {Array.isArray(r.row.teams) && r.row.teams.length > 0
                        ? r.row.teams.join(", ")
                        : "–"}
                    </td>
                    <td className="py-2 px-2 text-red-600">
                      {r.errors.map((issue) => issueText(issue, { context: "excel" })).join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <Button
              onClick={handleImport}
              disabled={validCount === 0}
              loading={importing}
            >
              {validCount} Aktion{validCount !== 1 ? "en" : ""} importieren
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
