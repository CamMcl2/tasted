-- 016: daily snapshots of what people have written. requires: pg_cron
-- The free Supabase plan has no backups to restore from. This keeps 14 days of copies of the
-- tables users fill in, inside the same database, so a bad edit or a bug can be undone.
-- It does not protect against losing the whole project: that needs the paid plan's backups.
-- To restore rows, e.g. yesterday's reviews:
--   INSERT INTO reviews SELECT r.* FROM backup.snapshots s, jsonb_populate_recordset(null::reviews, s.rows) r
--   WHERE s.tbl = 'reviews' AND s.taken_on = current_date - 1 ON CONFLICT (id) DO NOTHING;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE SCHEMA IF NOT EXISTS backup;
REVOKE ALL ON SCHEMA backup FROM public, anon, authenticated;
CREATE TABLE IF NOT EXISTS backup.snapshots (
  taken_on date NOT NULL DEFAULT current_date, tbl text NOT NULL, rows jsonb NOT NULL,
  PRIMARY KEY (taken_on, tbl)
);
ALTER TABLE backup.snapshots ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION backup.take() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','reviews','review_authors','review_votes','follows','shopping_list','reports'] LOOP
    EXECUTE format('INSERT INTO backup.snapshots (tbl, rows)
                    SELECT %L, COALESCE(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) FROM public.%I x
                    ON CONFLICT (taken_on, tbl) DO UPDATE SET rows = EXCLUDED.rows', t, t);
  END LOOP;
  INSERT INTO backup.snapshots (tbl, rows)
  SELECT 'products', COALESCE(jsonb_agg(to_jsonb(p)), '[]'::jsonb) FROM public.products p WHERE p.source = 'user'
  ON CONFLICT (taken_on, tbl) DO UPDATE SET rows = EXCLUDED.rows;
  DELETE FROM backup.snapshots WHERE taken_on < current_date - 14;
  DELETE FROM public.client_errors WHERE created_at < now() - interval '30 days';
END;
$fn$;
REVOKE ALL ON FUNCTION backup.take() FROM public, anon, authenticated;
SELECT cron.schedule('tasted-daily-snapshot', '30 3 * * *', 'SELECT backup.take()');
SELECT backup.take();
