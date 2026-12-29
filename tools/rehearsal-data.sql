-- Invented data in the state production has now (migrations up to
-- 20261205140000_aktion_alle_wahlkreise, German names), for tools/rehearse-migrations.mjs.
-- IDs have the length and alphabet of real ones. Covers every column that may be null.
INSERT INTO wahlkreise (id, nummer, name)
SELECT 'cm' || substr(md5('wk' || n), 1, 23), n, 'Wahlkreis ' || n FROM generate_series(1, 7) n;

INSERT INTO teams (id, name, "wahlkreisId")
SELECT 'cm' || substr(md5('team' || n), 1, 23), 'Team ' || n,
  CASE WHEN n <= 7 THEN 'cm' || substr(md5('wk' || n), 1, 23) END
FROM generate_series(1, 9) n;
-- Created by the seed script
INSERT INTO teams (id, name) VALUES ('seed-team-1', 'Team Übergröße "Ä" & Co');

INSERT INTO users (id, email, password, name, role, active, "sessionVersion", "updatedAt") VALUES
  ('cmadmin000000000000000001', 'admin@example.org', '$2b$12$x', 'Admin', 'ADMIN', true, 0, now()),
  ('cmadmin000000000000000002', 'admin2@example.org', '$2b$12$x', 'Ada van der Berg', 'ADMIN', true, 3, now()),
  ('cmgone0000000000000000001', 'geloescht-1@geloescht.invalid', '', 'Gelöschter Benutzer', 'EXPERT', false, 1, now());
INSERT INTO users (id, email, password, name, role, active, "updatedAt")
SELECT 'cm' || substr(md5('user' || n), 1, 23), 'expert' || n || '@example.org', '$2b$12$x', 'Vorname' || n || ' Nachname', 'EXPERT', n <> 5, now()
FROM generate_series(1, 20) n;

INSERT INTO user_teams ("userId", "teamId")
SELECT 'cm' || substr(md5('user' || n), 1, 23), 'cm' || substr(md5('team' || t), 1, 23)
FROM generate_series(1, 20) n, generate_series(1, 9) t WHERE t = n % 9 + 1 OR (n % 4 = 0 AND t = 1);

INSERT INTO aktionen (id, titel, beschreibung, datum, startzeit, endzeit, adresse, latitude, longitude, "wahlkreisId",
  "ansprechpersonName", "ansprechpersonEmail", "ansprechpersonTelefon", "maxTeilnehmer", status, kategorie, "createdById", "updatedAt")
SELECT 'cm' || substr(md5('aktion' || n), 1, 23), 'Aktion ' || n, CASE WHEN n % 3 > 0 THEN E'Zeile 1\nZeile 2' END,
  date '2026-12-01' + n, '10:00', '12:30', 'Straße ' || n, CASE WHEN n % 4 > 0 THEN 52.5 + n / 1000.0 END, CASE WHEN n % 4 > 0 THEN 13.4 END,
  CASE WHEN n % 5 > 0 THEN 'cm' || substr(md5('wk' || (n % 7 + 1)), 1, 23) END,
  'Kontakt', 'kontakt@example.org', '030 123', CASE WHEN n % 2 = 0 THEN 10 END,
  (enum_range(NULL::"AktionStatus"))[n % 3 + 1], (enum_range(NULL::"AktionKategorie"))[n % 6 + 1],
  CASE WHEN n % 10 = 0 THEN 'cmgone0000000000000000001' ELSE 'cm' || substr(md5('user' || (n % 20 + 1)), 1, 23) END, now()
FROM generate_series(1, 60) n;

INSERT INTO aktion_teams ("aktionId", "teamId")
SELECT 'cm' || substr(md5('aktion' || n), 1, 23), 'cm' || substr(md5('team' || t), 1, 23)
FROM generate_series(1, 60) n, generate_series(1, 9) t WHERE n % 6 > 0 AND (t = n % 9 + 1 OR (n % 4 = 0 AND t = 1));
INSERT INTO aktion_teams VALUES ('cm' || substr(md5('aktion6'), 1, 23), 'seed-team-1');

INSERT INTO anmeldungen (id, "aktionId", vorname, nachname, email, telefon, "signalName", "cancelToken")
SELECT 'cm' || substr(md5('anm' || a || '-' || n), 1, 23), 'cm' || substr(md5('aktion' || a), 1, 23), 'Vor' || n, 'Nach ''' || n,
  'person' || n || '@example.org', CASE WHEN n % 2 = 0 THEN '0170 1' END, CASE WHEN n % 2 = 1 THEN 'signal.' || n END,
  CASE WHEN n % 9 > 0 THEN md5('token' || a || '-' || n) END
FROM generate_series(20, 60) a, generate_series(1, 15) n;

INSERT INTO email_logs (id, typ, "empfaengerEmail", "aktionId", status)
SELECT 'cm' || substr(md5('log' || n), 1, 23), (enum_range(NULL::"EmailTyp"))[n % 6 + 1], 'person' || n || '@example.org',
  CASE WHEN n % 7 > 0 THEN 'cm' || substr(md5('aktion' || (n % 60 + 1)), 1, 23) END,
  (ARRAY['GESENDET', 'FEHLER: connect ECONNREFUSED', 'FEHLER: Unbekannter Fehler', 'ABMELDUNG: Vor Nach'])[n % 4 + 1]
FROM generate_series(1, 400) n;

INSERT INTO aktion_statistiken (id, "aktionId", "anmeldungenCount", "aktionDatum", "wahlkreisId")
SELECT 'cm' || substr(md5('stat' || n), 1, 23), CASE WHEN n % 3 > 0 THEN 'cm' || substr(md5('aktion' || n), 1, 23) END, n, date '2026-12-01' + n,
  CASE WHEN n % 5 > 0 THEN 'cm' || substr(md5('wk' || (n % 7 + 1)), 1, 23) END
FROM generate_series(1, 19) n;
INSERT INTO aktion_statistik_teams ("statistikId", "teamId")
SELECT 'cm' || substr(md5('stat' || n), 1, 23), 'cm' || substr(md5('team' || t), 1, 23)
FROM generate_series(1, 19) n, generate_series(1, 9) t WHERE t = n % 9 + 1 OR (n % 4 = 0 AND t = 1);
