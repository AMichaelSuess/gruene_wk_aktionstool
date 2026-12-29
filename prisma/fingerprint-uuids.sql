-- Fingerprint of all data for the migrations 20261229100000_uuids and
-- 20261229110000_chapter_id: one line per table with its name, row count and a
-- checksum over every value. Run it before and after; both outputs must be identical.
-- (prisma/fingerprint.sql compares old IDs with new ones and can't be used here.)
--
-- An old ID counts as the UUID the migration calculates from it, a UUID as it is. Left
-- out are the columns the migrations add and a first chapter without settings.
--
-- It only reads and needs the state after 20261228140000_saved_language or later.
--
--   psql "$DATABASE_URL" -At -F '|' -f prisma/fingerprint-uuids.sql > before.txt
WITH columns AS (
  SELECT
    c.relname,
    a.attname,
    CASE
      WHEN a.attname ~ '^(id|.*Id)$' AND a.attname <> 'legacyId' AND a.atttypid = 'text'::regtype THEN format(
        '(substr(md5(%1$I), 1, 12) || ''8'' || substr(md5(%1$I), 14, 3) || ''a'' || substr(md5(%1$I), 18, 15))::uuid::text',
        a.attname
      )
      ELSE format('%I::text', a.attname)
    END AS value
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'
    AND a.attname NOT IN ('chapterId', 'legacyId')
    AND NOT (c.relname = 'chapters' AND a.attname = 'status')
),
queries AS (
  SELECT
    relname,
    format(
      'SELECT count(*) AS n, md5(coalesce(string_agg(r, E''\n'' ORDER BY r COLLATE "C"), '''')) AS h FROM (SELECT concat_ws(E''\t'', %s) AS r FROM public.%I%s) s',
      string_agg(format('coalesce(%s, ''<null>'')', value), ', ' ORDER BY attname),
      relname,
      CASE WHEN relname = 'chapters' THEN ' WHERE "shortName" IS NOT NULL' ELSE '' END
    ) AS query
  FROM columns
  GROUP BY relname
)
SELECT q.relname, r.n AS row_count, r.h AS checksum
FROM queries q,
LATERAL (
  SELECT (xpath('/row/n/text()', x))[1]::text::bigint AS n, (xpath('/row/h/text()', x))[1]::text AS h
  FROM query_to_xml(q.query, false, true, '') AS x
) r
ORDER BY q.relname;
