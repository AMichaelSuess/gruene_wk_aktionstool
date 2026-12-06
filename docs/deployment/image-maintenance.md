# Wartung: Container-Images und Schwachstellen

Wie die Images dieser App aktuell und frei von bekannten Schwachstellen bleiben. Gilt nur für die
Ressourcen **dieser App** in Coolify (Anwendung und Datenbank). Server, Coolify selbst und der
Reverse-Proxy werden auf Server-Ebene gewartet und sind hier nicht Thema.

## Inhaltsverzeichnis

1. [Welche Images laufen](#1-welche-images-laufen)
2. [Wer was prüft](#2-wer-was-prüft)
3. [Image-Scan in Coolify](#3-image-scan-in-coolify)
4. [OS-Sicherheitsupdates im Dockerfile](#4-os-sicherheitsupdates-im-dockerfile)
5. [Monatlicher End-of-Life-Check](#5-monatlicher-end-of-life-check)
6. [Jährliche Aufgaben](#6-jährliche-aufgaben)
7. [Ignorierte Findings](#7-ignorierte-findings)

---

## 1. Welche Images laufen

| Coolify-Ressource | Image | Release-Serien | Support bis |
|---|---|---|---|
| Anwendung | `node:24-alpine` (`Dockerfile`, ohne Digest) | Node.js 24 LTS · Alpine 3.25 | 2028-04-30 · 2028-11-01 |
| Datenbank | `postgres:17-alpine` (in Coolify eingestellt) | PostgreSQL 17 · Alpine 3.24 | 2029-11-08 · 2028-06-01 |

Stand Dezember 2026, Quelle: [endoflife.date](https://endoflife.date). Alpine erscheint alle sechs
Monate in einer neuen Version (jeweils rund zwei Jahre unterstützt); `node:24-alpine` und
`postgres:17-alpine` wechseln beim nächsten Neubau auf Docker Hub von selbst dorthin.

**Ein Serien-Tag bekommt nur Patches, solange seine Serie unterstützt wird.** Docker Hub baut
Tags wie `node:24-alpine` oder `postgres:17-alpine` regelmäßig neu, solange Node 24,
PostgreSQL 17 usw. gepflegt werden. Endet die Serie, wird der Tag nicht mehr neu gebaut –
ohne Warnung. Jedes Deployment liefert dann dasselbe eingefrorene Image aus, und die Schwachstellen
darin sammeln sich unbemerkt an. Deshalb gibt es den End-of-Life-Check ([Abschnitt 5](#5-monatlicher-end-of-life-check))
und die jährlichen Aufgaben ([Abschnitt 6](#6-jährliche-aufgaben)).

Nie `latest` oder einen Tag ohne Versionsnummer deployen; nur Node.js-LTS-Versionen (gerade Major-Nummern).

## 2. Wer was prüft

| Werkzeug | Deckt ab | Deckt nicht ab |
|---|---|---|
| **Coolify Image-Scan** | bekannte Schwachstellen (CVEs) in OS-Paketen und mitgelieferten Programmen des laufenden Images | auslaufende Release-Serien |
| **End-of-Life-Check** (`.github/workflows/eol-check.yml`) | Release-Serien, die enden oder schon geendet haben | einzelne CVEs |
| **Dependabot** (`.github/dependabot.yml`) | CVE-Alerts und Update-PRs für npm-Pakete aus `package-lock.json` | Docker-Images: keine CVE-Alerts, und seine Update-PRs erkennen nicht, ob eine neue Major-Version LTS (Node) bzw. Stable (nginx) ist |

Dependabot ist deshalb nur für npm eingerichtet. Das Basis-Image aktualisiert sich über den Tag
([Abschnitt 4](#4-os-sicherheitsupdates-im-dockerfile)); den Wechsel auf eine neue Node-Major-Version
macht ein Mensch ([Abschnitt 6](#6-jährliche-aufgaben)).

## 3. Image-Scan in Coolify

Der Scan ist pro Ressource einzuschalten (Anwendung **und** Datenbank). Nach jedem Deployment und
nach jedem Update der Datenbank: **Scan now** und das Ergebnis durchsehen.

So ein Ergebnis einordnen:

- **OS-Pakete (`apk`)** stammen aus dem Basis-Image. Steht „Fix available“, behebt ein
  Deployment ohne Build-Cache sie ([Abschnitt 4](#4-os-sicherheitsupdates-im-dockerfile)). Bei der
  Datenbank muss erst Docker Hub das Image neu bauen (siehe unten).
- **npm-Pakete, die nicht in `package-lock.json` stehen,** gehören zu Werkzeugen im Basis-Image.
  npm, npx, corepack und Yarn werden deshalb im Laufzeit-Image gelöscht (siehe `Dockerfile`).
  Taucht dort trotzdem ein solches Paket auf, kommt es aus einem anderen mitgelieferten Werkzeug.
- **npm-Pakete aus `package-lock.json`:** zuerst einen Fix innerhalb des erlaubten Versionsbereichs
  suchen (`npm update <paket>`). Braucht der Fix ein Major-Update einer transitiven Abhängigkeit,
  prüfen, ob nicht vertrauenswürdige Eingaben den betroffenen Code überhaupt erreichen. Wenn nicht:
  das Finding in Coolify **pro Advisory-ID** ignorieren (so melden neue Advisories für dasselbe
  Paket sich weiterhin), den passenden Dependabot-Alert als „Risk is tolerable“ schließen und den
  Grund in [Abschnitt 7](#7-ignorierte-findings) eintragen.

### Datenbank-Image

Für die Datenbank gibt es kein eigenes Dockerfile; Coolify startet `postgres:17-alpine` direkt.
OS-Fixes kommen dort erst an, wenn Docker Hub den Tag neu baut. Zeigt der Scan Funde mit
„Fix available“: auf [Docker Hub](https://hub.docker.com/_/postgres/tags?name=17-alpine) das Datum
„Last pushed“ prüfen; ist es neuer als das laufende Image, die Datenbank in Coolify aktualisieren
(Image neu ziehen und neu starten), danach erneut scannen. Vorher ein Backup machen
([Abschnitt 12 der Deployment-Anleitung](coolify-deployment.md#12-datenbankzugriff-und-backups)).

## 4. OS-Sicherheitsupdates im Dockerfile

Das `Dockerfile` nennt nur den Serien-Tag `node:24-alpine`, ohne Digest. Bei jedem Build holt Docker
das neueste Image zu diesem Tag (im Build-Log von Coolify: `load metadata for
docker.io/library/node:24-alpine`). Node-Patch-Releases und neue Alpine-Versionen kommen so mit dem
nächsten Deployment, ohne Commit. Ändert sich das Basis-Image, baut Docker alle folgenden Schritte
neu, auch ohne „Disable build cache“.

Docker Hub baut die Basis-Images nur alle paar Wochen neu; Alpine veröffentlicht Sicherheitsupdates
laufend. Darum führt die `base`-Stage des `Dockerfile` als ersten Schritt `apk upgrade` aus.
Damit enthält jedes neu gebaute Image alle bis dahin veröffentlichten OS-Fixes, auch wenn Docker Hub
noch nicht nachgezogen hat.

Docker cached diesen Schritt. Ein normales Deployment übernimmt neue Fixes deshalb **nicht**.
Ablauf, wenn der Scan OS-Pakete mit „Fix available“ meldet:

1. Coolify → Anwendung → **Redeploy** mit **deaktiviertem Build-Cache** (Option „Force rebuild“
   bzw. „Disable build cache“).
2. Nach dem Deployment erneut **Scan now**. Die Funde sollten verschwunden sein.

Im Laufzeit-Image gibt es kein `npm` und kein `npx`. Wer im Container-Terminal Prisma braucht, ruft
es direkt auf: `node_modules/.bin/prisma migrate status`.

## 5. Monatlicher End-of-Life-Check

`.github/scripts/check-eol.mjs` läuft am 1. jedes Monats als GitHub Action (`.github/workflows/eol-check.yml`,
manuell startbar unter **Actions → Base image EOL check → Run workflow**). Er prüft:

- jedes Image aus einer `FROM`-Zeile der Dockerfiles im Repository,
- die Images aus `EXTRA_IMAGES` in `.github/scripts/check-eol.mjs` – die Images, die Coolify für diese App
  direkt startet (derzeit die Datenbank),
- und bei jedem dieser Images das Betriebssystem darin (Alpine, auch Debian und Ubuntu; gelesen aus `/etc/os-release`).

Er schlägt fehl, wenn eine Serie ihr Lebensende erreicht hat oder es in weniger als 60 Tagen
erreicht, wenn eine Node.js-Version kein LTS ist, wenn ein Tag keine Versionsserie nennt (z. B.
`latest`) oder wenn ein Image keinem endoflife.date-Produkt zugeordnet ist. Ein roter Lauf ist die
Warnung: GitHub schickt sie per E-Mail an die Person, die den Zeitplan zuletzt geändert hat.

Lokal ausführen (braucht Netzwerk und Docker):

```bash
npm run test:scripts          # Unit-Tests des Checks
node .github/scripts/check-eol.mjs
```

**Wenn der Check rot ist:**

- *End of life / endet bald:* auf die nächste unterstützte Serie wechseln – im `Dockerfile` den Tag
  ändern, bauen, testen, deployen. Bei der
  Datenbank siehe [Abschnitt 6](#6-jährliche-aufgaben).
- *Nicht LTS / Mainline:* auf die aktuelle LTS- bzw. Stable-Serie zurückgehen.
- *Kein Produkt zugeordnet:* das Image in `PRODUCTS` bzw. das Betriebssystem in `OS_PRODUCTS`
  eintragen (Slug wie in der URL auf endoflife.date).
- *Netzwerkfehler:* den Lauf über **Re-run jobs** wiederholen.

**`EXTRA_IMAGES` aktuell halten:** Ändert sich in Coolify das Image der Datenbank oder kommt eine
weitere Ressource dazu, die ein fertiges Image startet, die Liste in `.github/scripts/check-eol.mjs` und die
Tabelle in [Abschnitt 1](#1-welche-images-laufen) anpassen. Nur Ressourcen dieser App eintragen,
keine gemeinsame Server-Infrastruktur.

## 6. Jährliche Aufgaben

| Wann | Aufgabe |
|---|---|
| jedes Jahr im Oktober/November | Eine neue Node.js-LTS-Version erscheint (gerade Major-Nummer). Innerhalb eines Jahres wechseln: `FROM` im `Dockerfile` und `.nvmrc` anpassen, lokal und mit `npm run e2e` testen. **Node 24 endet am 2028-04-30** – spätestens im Herbst 2027 auf Node 26 wechseln. |
| Mai und November | Eine neue Alpine-Version erscheint. `node:24-alpine` und `postgres:17-alpine` wechseln beim nächsten Neubau auf Docker Hub von selbst; die Anwendung übernimmt das beim nächsten Deployment ohne Commit. Der Docker-Build führt die Tests aus, startet die App aber nicht. Nach dem Deployment daher prüfen: `/api/health` (Prisma und Datenbank), Startseite mit Logo (Bildoptimierung über `sharp`) und Login. Bei beiden Images kontrollieren, dass Docker Hub den Tag weiterhin neu baut („Last pushed“ jünger als ein paar Wochen). |
| bis Mitte 2029 | **PostgreSQL 17 endet am 2029-11-08.** Major-Upgrade planen (Dump und Restore in eine neue Datenbank-Ressource, App auf die neue interne URL umstellen). |
| jährlich | Diese Tabelle und [Abschnitt 1](#1-welche-images-laufen) mit den aktuellen Daten von endoflife.date abgleichen und die ignorierten Findings in [Abschnitt 7](#7-ignorierte-findings) erneut prüfen. |

Der End-of-Life-Check meldet sich 60 Tage vor jedem Ende ohnehin; die Tabelle soll verhindern,
dass ein Wechsel erst unter Zeitdruck passiert.

## 7. Ignorierte Findings

Jedes in Coolify ignorierte oder in Dependabot geschlossene Finding steht hier mit Begründung.
Ignoriert wird immer pro Advisory-ID, nie ein ganzes Paket.

### Anwendung

| Advisory | Paket | Grund |
|---|---|---|
| GHSA-c6wh-w8c3-cv3g (CVE-2026-144291) | `glob` 7.2.3, über `exceljs` → `archiver-utils` und `exceljs` → `unzipper` → `fstream` → `rimraf` | Die Lücke greift nur, wenn glob mit einer `ignore`-Option und geschweiften Klammern im Startpfad aufgerufen wird. ExcelJS erreicht glob nie: archiver ruft glob nur in `directory()`/`glob()` auf, ExcelJS nutzt nur `append()`/`file()`; fstream (mit `rimraf`) schreibt nur bei `unzipper.Extract` auf die Festplatte, ExcelJS nutzt nur `unzipper.Parse` als Stream. Hochgeladene Excel-Dateien erreichen glob nicht. Der Fix braucht glob 14 (Major-Sprung); `exceljs` 4.4.0 ist die neueste Version. Neu prüfen, wenn ExcelJS eine neue Version veröffentlicht. Dependabot-Alert als „Risk is tolerable“ geschlossen. |

### Datenbank

Alle Advisories zu `stdlib` (go1.24.6) und `golang.org/x/sys` (v0.1.0) im Image
`postgres:17-alpine`. Sie stecken im Programm `gosu` 1.20, das Go-basiert ist. `docker-entrypoint.sh`
ruft es genau einmal beim Containerstart auf, um von `root` auf den Benutzer `postgres` zu wechseln.
gosu öffnet keine Netzwerkverbindung, nutzt kein TLS und verarbeitet keine Eingaben außer den
festen Startargumenten. Die betroffenen Teile der Go-Standardbibliothek (`crypto/tls`, `net/http`,
`net/url`, `archive/*` …) werden nie ausgeführt. Die Funde verschwinden erst, wenn Docker Hub ein
mit neuerem Go gebautes gosu ausliefert; dann die Ignore-Einträge entfernen.

<details>
<summary>Ignorierte Advisory-IDs (61)</summary>

GO-2025-4006, GO-2025-4007, GO-2025-4008, GO-2025-4009, GO-2025-4010, GO-2025-4011, GO-2025-4012,
GO-2025-4013, GO-2025-4014, GO-2025-4015, GO-2025-4155, GO-2025-4175, GO-2026-4337, GO-2026-4340,
GO-2026-4341, GO-2026-4342, GO-2026-4601, GO-2026-4602, GO-2026-4603, GO-2026-4864, GO-2026-4865,
GO-2026-4869, GO-2026-4870, GO-2026-4918, GO-2026-4946, GO-2026-4947, GO-2026-4970, GO-2026-4971,
GO-2026-4976, GO-2026-4977, GO-2026-4980, GO-2026-4981, GO-2026-4982, GO-2026-4986, GO-2026-5024,
GO-2026-5026, GO-2026-5037, GO-2026-5038, GO-2026-5039, GO-2026-5856, GO-2026-5972, GO-2026-6088,
GO-2026-6089, GO-2026-6090, GO-2026-6091, GO-2026-6218, GO-2026-6599, GO-2026-6600, GO-2026-6603,
GO-2026-6604, GO-2026-6605, GO-2026-6607, GO-2026-6608, GO-2026-6609, GO-2026-6610, GO-2026-6611,
GO-2026-6612, GO-2026-6613, GO-2026-6617, GO-2026-6809, GO-2026-6859

</details>

Die OS-Funde der Datenbank (`libssl3`, `libcrypto3`, `libxml2`, `busybox`, `ssl_client`) werden
**nicht** ignoriert: Für sie gibt es Fixes in Alpine; sie verschwinden mit dem nächsten Neubau von
`postgres:17-alpine` auf Docker Hub ([Abschnitt 3](#datenbank-image)).
