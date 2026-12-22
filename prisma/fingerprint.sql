-- Fingerprint of all data: one line per table with its row count and a
-- checksum over every value. Run it before and after a migration that only
-- renames; both outputs must be identical.
--
-- Renames don't change the fingerprint: a table is identified by its oid
-- (kept by ALTER TABLE ... RENAME), columns by their position, enum values
-- by their position in the type (kept by ALTER TYPE ... RENAME VALUE).
-- The table name is printed last, for reading only: compare without it.
--
--   psql "$DATABASE_URL" -At -F '|' -f prisma/fingerprint.sql | cut -d'|' -f1-3 > before.txt
WITH columns AS (
  SELECT
    c.oid AS table_oid,
    c.relname,
    a.attnum,
    CASE
      WHEN t.typtype = 'e' THEN format('array_position(enum_range(NULL::%s), %I)::text', a.atttypid::regtype, a.attname)
      ELSE format('%I::text', a.attname)
    END AS value
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  JOIN pg_type t ON t.oid = a.atttypid
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'
),
queries AS (
  SELECT
    table_oid,
    relname,
    format(
      'SELECT count(*) AS n, md5(coalesce(string_agg(r, E''\n'' ORDER BY r), '''')) AS h FROM (SELECT concat_ws(E''\t'', %s) AS r FROM public.%I) s',
      string_agg(format('coalesce(%s, ''<null>'')', value), ', ' ORDER BY attnum),
      relname
    ) AS query
  FROM columns
  GROUP BY table_oid, relname
)
SELECT q.table_oid, r.n AS row_count, r.h AS checksum, q.relname
FROM queries q,
LATERAL (
  SELECT (xpath('/row/n/text()', x))[1]::text::bigint AS n, (xpath('/row/h/text()', x))[1]::text AS h
  FROM query_to_xml(q.query, false, true, '') AS x
) r
ORDER BY q.table_oid;
