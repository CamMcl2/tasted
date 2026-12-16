-- ═══════════════════════════════════════════════════════════════════════════
-- Migration 004: tighten row-level security
--  * reviews can only be posted by signed-in users, as themselves (or anonymous)
--  * users can't make themselves premium
--  * products can be added by signed-in users but only edited by the server
--  * the review-score trigger runs with owner rights so it still updates products
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Reviews ─────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Insert reviews" ON reviews;
CREATE POLICY "Insert own reviews" ON reviews
  FOR INSERT TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "Update own reviews" ON reviews;
CREATE POLICY "Update own reviews" ON reviews
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Delete own reviews" ON reviews;
CREATE POLICY "Delete own reviews" ON reviews
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ── Users: only display_name / avatar_url are user-editable ──────────────────
REVOKE INSERT, UPDATE ON users FROM anon, authenticated;
GRANT  INSERT (id, display_name, avatar_url) ON users TO authenticated;
GRANT  UPDATE (display_name, avatar_url)     ON users TO authenticated;

-- ── Products: signed-in users may add, only the server may edit ──────────────
DROP POLICY IF EXISTS "Auth update products" ON products;

-- ── Trigger must bypass RLS to keep product averages up to date ─────────────
ALTER FUNCTION update_product_score() SECURITY DEFINER;
ALTER FUNCTION update_product_score() SET search_path = public;
