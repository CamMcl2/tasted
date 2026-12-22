-- 013: close the gaps that let clients write things they shouldn't, and add what the app needs
-- for real profiles, editable reviews, a saved shopping list, photos, votes, reports and errors.
--
-- Security fixes
--  * Reviews need a signed-in author. The old Railway /review endpoint accepted any userId with
--    no sign-in, so anyone could post as anyone.
--  * Anonymous reviews are still anonymous to everyone else, but the author is kept in
--    review_authors (readable only by the author), so limits apply and they can be edited.
--  * Clients can only set the columns they should. Before this a signed-in user could add a
--    product with score 5.0, or back-date a review.

CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated;

-- ── Two-factor: once an account has a verified authenticator, writes need the second step ──
CREATE OR REPLACE FUNCTION private.mfa_ok() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
  SELECT COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      OR NOT EXISTS (SELECT 1 FROM auth.mfa_factors f
                     WHERE f.user_id = auth.uid() AND f.status = 'verified');
$fn$;
REVOKE ALL ON FUNCTION private.mfa_ok() FROM public;
GRANT EXECUTE ON FUNCTION private.mfa_ok() TO authenticated;

-- ── Who wrote each review ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS review_authors (
  review_id  uuid PRIMARY KEY REFERENCES reviews(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)                       -- one review per product; edit it instead
);
CREATE INDEX IF NOT EXISTS idx_review_authors_product ON review_authors (product_id);
CREATE INDEX IF NOT EXISTS idx_review_authors_recent  ON review_authors (user_id, created_at DESC);
ALTER TABLE review_authors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON review_authors FROM anon, authenticated;
GRANT SELECT ON review_authors TO authenticated;
DROP POLICY IF EXISTS "Own authorship" ON review_authors;
CREATE POLICY "Own authorship" ON review_authors FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

INSERT INTO review_authors (review_id, user_id, product_id, created_at)
SELECT DISTINCT ON (user_id, product_id) id, user_id, product_id, created_at
FROM reviews WHERE user_id IS NOT NULL
ORDER BY user_id, product_id, created_at DESC
ON CONFLICT DO NOTHING;

-- ── Reviews ────────────────────────────────────────────────────────────────
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS updated_at    timestamptz;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS helpful_count integer NOT NULL DEFAULT 0;
-- photo_url holds a bare random file name in the review-photos bucket. It must not contain the
-- user's id, or it would give away who wrote an anonymous review.
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_photo_name;
ALTER TABLE reviews ADD CONSTRAINT reviews_photo_name
  CHECK (photo_url IS NULL OR photo_url ~ '^[0-9a-f-]{36}\.jpg$') NOT VALID;
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_sane;
ALTER TABLE reviews ADD CONSTRAINT reviews_sane CHECK (
  taste_rating IS NOT NULL AND value_rating IS NOT NULL AND quality_rating IS NOT NULL
  AND (price_paid IS NULL OR price_paid <= 1000)
  AND (store IS NULL OR char_length(store) <= 40)
  AND COALESCE(array_length(tags, 1), 0) <= 10
  AND char_length(array_to_string(tags, '')) <= 400
  AND jsonb_typeof(attributes) = 'object'
  AND pg_column_size(attributes) <= 2000) NOT VALID;

CREATE OR REPLACE FUNCTION reviews_before_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  uid uuid := auth.uid();
  k text; v jsonb;
BEGIN
  IF uid IS NULL THEN
    -- Direct database work (SQL editor, cascades) has no request behind it. Anything arriving
    -- through the API without a signed-in user is refused, even with the service key.
    IF TG_OP = 'INSERT' AND COALESCE(current_setting('request.jwt.claims', true), '') <> '' THEN
      RAISE EXCEPTION 'Please sign in to post a review.' USING ERRCODE = 'P0001', HINT = 'sign_in';
    END IF;
    RETURN NEW;
  END IF;

  NEW.is_anonymous := COALESCE(NEW.is_anonymous, false);
  NEW.text := NULLIF(btrim(NEW.text), '');

  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM review_authors WHERE user_id = uid AND product_id = NEW.product_id) THEN
      RAISE EXCEPTION 'You''ve already reviewed this one. You can edit your review instead.'
        USING ERRCODE = 'P0001', HINT = 'duplicate_review';
    END IF;
    IF (SELECT count(*) FROM review_authors WHERE user_id = uid AND created_at > now() - interval '1 hour') >= 20 THEN
      RAISE EXCEPTION 'You''ve posted a lot of reviews in the last hour. Please try again a bit later.'
        USING ERRCODE = 'P0001', HINT = 'rate_limited';
    END IF;
    NEW.created_at := now();
    NEW.user_id := CASE WHEN NEW.is_anonymous THEN NULL ELSE uid END;
  ELSIF EXISTS (SELECT 1 FROM review_authors WHERE review_id = NEW.id AND user_id = uid) THEN
    NEW.user_id := CASE WHEN NEW.is_anonymous THEN NULL ELSE uid END;
    NEW.updated_at := now();
  END IF;

  -- Slider answers: known-shaped keys, whole numbers from -2 to 2.
  FOR k, v IN SELECT * FROM jsonb_each(NEW.attributes) LOOP
    IF k !~ '^[a-z_]{1,24}$' OR v NOT IN ('-2'::jsonb, '-1'::jsonb, '0'::jsonb, '1'::jsonb, '2'::jsonb) THEN
      NEW.attributes := NEW.attributes - k;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION reviews_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    INSERT INTO review_authors (review_id, user_id, product_id) VALUES (NEW.id, auth.uid(), NEW.product_id);
  END IF;
  RETURN NULL;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_reviews_rate_limit ON reviews;       -- folded into reviews_before_write
DROP FUNCTION IF EXISTS reviews_rate_limit();
DROP TRIGGER IF EXISTS trg_reviews_before_insert ON reviews;
CREATE TRIGGER trg_reviews_before_insert BEFORE INSERT ON reviews
  FOR EACH ROW EXECUTE FUNCTION reviews_before_write();
DROP TRIGGER IF EXISTS trg_reviews_before_update ON reviews;
CREATE TRIGGER trg_reviews_before_update
  BEFORE UPDATE OF taste_rating, value_rating, quality_rating, text, photo_url, is_anonymous,
                   attributes, would_buy_again, store, price_paid, tags ON reviews
  FOR EACH ROW EXECUTE FUNCTION reviews_before_write();
DROP TRIGGER IF EXISTS trg_reviews_after_insert ON reviews;
CREATE TRIGGER trg_reviews_after_insert AFTER INSERT ON reviews
  FOR EACH ROW EXECUTE FUNCTION reviews_after_insert();

-- Only recalculate a product when something that feeds its score changes.
DROP TRIGGER IF EXISTS trg_review_score ON reviews;
CREATE TRIGGER trg_review_score
  AFTER INSERT OR DELETE OR UPDATE OF taste_rating, value_rating, quality_rating, attributes,
                                      would_buy_again, store, price_paid, tags ON reviews
  FOR EACH ROW EXECUTE FUNCTION update_product_score();

REVOKE ALL ON reviews FROM anon, authenticated;
GRANT SELECT ON reviews TO anon, authenticated;
GRANT DELETE ON reviews TO authenticated;
GRANT INSERT (product_id, user_id, taste_rating, value_rating, quality_rating, text, photo_url, is_anonymous,
              attributes, would_buy_again, store, price_paid, tags) ON reviews TO authenticated;
GRANT UPDATE (taste_rating, value_rating, quality_rating, text, photo_url, is_anonymous,
              attributes, would_buy_again, store, price_paid, tags) ON reviews TO authenticated;

DROP POLICY IF EXISTS "Insert own reviews" ON reviews;
CREATE POLICY "Insert own reviews" ON reviews FOR INSERT TO authenticated
  WITH CHECK ((user_id IS NULL OR user_id = (SELECT auth.uid())) AND (SELECT private.mfa_ok()));
DROP POLICY IF EXISTS "Update own reviews" ON reviews;
CREATE POLICY "Update own reviews" ON reviews FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM review_authors a WHERE a.review_id = reviews.id AND a.user_id = (SELECT auth.uid()))
         AND (SELECT private.mfa_ok()));
DROP POLICY IF EXISTS "Delete own reviews" ON reviews;
CREATE POLICY "Delete own reviews" ON reviews FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM review_authors a WHERE a.review_id = reviews.id AND a.user_id = (SELECT auth.uid()))
         AND (SELECT private.mfa_ok()));

-- ── "Helpful" votes ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS review_votes (
  review_id  uuid NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  -- auth.users, not users: a second route from reviews to users would make the API's
  -- "reviews with users(display_name)" lookups ambiguous.
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_review_votes_user ON review_votes (user_id);
ALTER TABLE review_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON review_votes FROM anon, authenticated;
GRANT SELECT, DELETE ON review_votes TO authenticated;
GRANT INSERT (review_id) ON review_votes TO authenticated;
DROP POLICY IF EXISTS "See own votes" ON review_votes;
CREATE POLICY "See own votes" ON review_votes FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Remove own votes" ON review_votes;
CREATE POLICY "Remove own votes" ON review_votes FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Vote on others' reviews" ON review_votes;
CREATE POLICY "Vote on others' reviews" ON review_votes FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND NOT EXISTS (
    SELECT 1 FROM review_authors a WHERE a.review_id = review_votes.review_id AND a.user_id = (SELECT auth.uid())));

CREATE OR REPLACE FUNCTION review_votes_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE rid uuid := COALESCE(NEW.review_id, OLD.review_id);
BEGIN
  UPDATE reviews SET helpful_count = (SELECT count(*) FROM review_votes WHERE review_id = rid) WHERE id = rid;
  RETURN NULL;
END;
$fn$;
DROP TRIGGER IF EXISTS trg_review_votes_count ON review_votes;
CREATE TRIGGER trg_review_votes_count AFTER INSERT OR DELETE ON review_votes
  FOR EACH ROW EXECUTE FUNCTION review_votes_count();

-- ── Reports: a review that shouldn't be there, or a product with wrong details ─────────────
CREATE TABLE IF NOT EXISTS reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid DEFAULT auth.uid() REFERENCES users(id) ON DELETE SET NULL,
  review_id   uuid REFERENCES reviews(id)  ON DELETE CASCADE,
  product_id  uuid REFERENCES products(id) ON DELETE CASCADE,
  reason      text NOT NULL CHECK (char_length(reason) <= 60),
  note        text CHECK (char_length(note) <= 500),
  resolved    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(review_id, product_id) = 1),
  UNIQUE (reporter_id, review_id), UNIQUE (reporter_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_reports_review  ON reports (review_id);
CREATE INDEX IF NOT EXISTS idx_reports_product ON reports (product_id);
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON reports FROM anon, authenticated;
GRANT INSERT (review_id, product_id, reason, note) ON reports TO authenticated;
DROP POLICY IF EXISTS "Send reports" ON reports;
CREATE POLICY "Send reports" ON reports FOR INSERT TO authenticated WITH CHECK (reporter_id = (SELECT auth.uid()));

-- ── Products: signed-in users may suggest one, with limits ─────────────────
-- Who added what stays private (products rows are public).
CREATE TABLE IF NOT EXISTS private.product_authors (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_authors_user ON private.product_authors (user_id, created_at DESC);
ALTER TABLE private.product_authors ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION products_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN NEW; END IF;
  IF (SELECT count(*) FROM private.product_authors WHERE user_id = uid AND created_at > now() - interval '1 day') >= 30 THEN
    RAISE EXCEPTION 'That''s a lot of new products for one day. Please carry on tomorrow.'
      USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;
  NEW.name    := left(btrim(NEW.name), 160);
  NEW.brand   := NULLIF(left(btrim(NEW.brand), 80), '');
  NEW.barcode := NULLIF(btrim(NEW.barcode), '');
  IF char_length(NEW.name) < 2 THEN
    RAISE EXCEPTION 'Please give the product a name.' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.barcode IS NOT NULL AND NEW.barcode !~ '^(\d{8}|\d{12,14})$' THEN
    RAISE EXCEPTION 'That barcode doesn''t look right. It should be 8 or 13 digits.' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.image_url IS NOT NULL AND NEW.image_url !~ '^https://images\.openfoodfacts\.org/' THEN
    NEW.image_url := NULL;
  END IF;
  NEW.source := 'user';
  RETURN NEW;
END;
$fn$;
CREATE OR REPLACE FUNCTION products_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    INSERT INTO private.product_authors (product_id, user_id) VALUES (NEW.id, auth.uid());
  END IF;
  RETURN NULL;
END;
$fn$;
DROP TRIGGER IF EXISTS trg_products_after_insert ON products;
CREATE TRIGGER trg_products_after_insert AFTER INSERT ON products
  FOR EACH ROW EXECUTE FUNCTION products_after_insert();
DROP TRIGGER IF EXISTS trg_products_before_insert ON products;
CREATE TRIGGER trg_products_before_insert BEFORE INSERT ON products
  FOR EACH ROW EXECUTE FUNCTION products_before_insert();

REVOKE ALL ON products FROM anon, authenticated;
GRANT SELECT ON products TO anon, authenticated;
GRANT INSERT (barcode, name, brand, category, supermarket, stores, image_url) ON products TO authenticated;
DROP POLICY IF EXISTS "Auth insert products" ON products;
CREATE POLICY "Auth insert products" ON products FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND (SELECT private.mfa_ok()));

-- ── Shopping list: saved to the account, with free-text items ──────────────
ALTER TABLE shopping_list ALTER COLUMN product_id DROP NOT NULL;
ALTER TABLE shopping_list ADD COLUMN IF NOT EXISTS custom_name text CHECK (char_length(custom_name) BETWEEN 1 AND 120);
ALTER TABLE shopping_list ADD COLUMN IF NOT EXISTS quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 99);
-- Regulars (is_favourite) stay saved after a shop: ticking them off just takes them off the list.
ALTER TABLE shopping_list ADD COLUMN IF NOT EXISTS on_list boolean NOT NULL DEFAULT true;
ALTER TABLE shopping_list DROP CONSTRAINT IF EXISTS shopping_list_item;
ALTER TABLE shopping_list ADD CONSTRAINT shopping_list_item CHECK (num_nonnulls(product_id, custom_name) = 1);
CREATE UNIQUE INDEX IF NOT EXISTS idx_shopping_list_user_product ON shopping_list (user_id, product_id);
CREATE INDEX IF NOT EXISTS idx_shopping_list_product ON shopping_list (product_id);
ALTER TABLE shopping_list ALTER COLUMN user_id SET DEFAULT auth.uid();
REVOKE ALL ON shopping_list FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON shopping_list TO authenticated;
DROP POLICY IF EXISTS "Own shopping list" ON shopping_list;
CREATE POLICY "Own shopping list" ON shopping_list FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT private.mfa_ok()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT private.mfa_ok()));

-- ── Follows ────────────────────────────────────────────────────────────────
ALTER TABLE follows ALTER COLUMN follower_id SET DEFAULT auth.uid();
ALTER TABLE follows DROP CONSTRAINT IF EXISTS follows_not_self;
ALTER TABLE follows ADD CONSTRAINT follows_not_self CHECK (follower_id <> following_id);
CREATE INDEX IF NOT EXISTS idx_follows_following ON follows (following_id);
REVOKE ALL ON follows FROM anon, authenticated;
GRANT SELECT ON follows TO anon, authenticated;
GRANT INSERT, DELETE ON follows TO authenticated;
DROP POLICY IF EXISTS "Manage own follows" ON follows;
DROP POLICY IF EXISTS "Follow" ON follows;
CREATE POLICY "Follow" ON follows FOR INSERT TO authenticated
  WITH CHECK (follower_id = (SELECT auth.uid()) AND (SELECT private.mfa_ok()));
DROP POLICY IF EXISTS "Unfollow" ON follows;
CREATE POLICY "Unfollow" ON follows FOR DELETE TO authenticated USING (follower_id = (SELECT auth.uid()));

-- ── Scan log ───────────────────────────────────────────────────────────────
ALTER TABLE scan_logs ALTER COLUMN user_id SET DEFAULT auth.uid();
CREATE INDEX IF NOT EXISTS idx_scan_logs_product ON scan_logs (product_id, scanned_at DESC);
REVOKE ALL ON scan_logs FROM anon, authenticated;
GRANT SELECT ON scan_logs TO authenticated;
GRANT INSERT (user_id, product_id, barcode) ON scan_logs TO authenticated;
DROP POLICY IF EXISTS "Own scan logs" ON scan_logs;
CREATE POLICY "Own scan logs" ON scan_logs FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- ── Users ──────────────────────────────────────────────────────────────────
REVOKE ALL ON users FROM anon, authenticated;
GRANT SELECT ON users TO anon, authenticated;
GRANT INSERT (id, display_name, avatar_url) ON users TO authenticated;
GRANT UPDATE (display_name, avatar_url)     ON users TO authenticated;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_name_length;
ALTER TABLE users ADD CONSTRAINT users_name_length CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 40) NOT VALID;
DROP POLICY IF EXISTS "Own profile insert" ON users;
CREATE POLICY "Own profile insert" ON users FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Own profile update" ON users;
CREATE POLICY "Own profile update" ON users FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND (SELECT private.mfa_ok())) WITH CHECK (id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION profile_summary(p_user uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $fn$
  SELECT jsonb_build_object(
    'id', u.id, 'display_name', u.display_name, 'avatar_url', u.avatar_url, 'created_at', u.created_at,
    'reviews',      (SELECT count(*) FROM reviews WHERE user_id = u.id),
    'helpful',      (SELECT COALESCE(sum(helpful_count), 0) FROM reviews WHERE user_id = u.id),
    'followers',    (SELECT count(*) FROM follows WHERE following_id = u.id),
    'following',    (SELECT count(*) FROM follows WHERE follower_id = u.id),
    'is_following', EXISTS (SELECT 1 FROM follows WHERE follower_id = auth.uid() AND following_id = u.id))
  FROM users u WHERE u.id = p_user;
$fn$;
GRANT EXECUTE ON FUNCTION profile_summary(uuid) TO anon, authenticated;

-- Close an account. Reviews stay, unnamed, unless the person asks for them to go too.
CREATE OR REPLACE FUNCTION delete_my_account(p_delete_reviews boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT private.mfa_ok() THEN
    RAISE EXCEPTION 'Please sign in again first.' USING ERRCODE = 'P0001';
  END IF;
  IF p_delete_reviews THEN
    DELETE FROM reviews WHERE id IN (SELECT review_id FROM review_authors WHERE user_id = uid);
  ELSE
    UPDATE reviews SET is_anonymous = true, user_id = NULL WHERE user_id = uid;
  END IF;
  DELETE FROM auth.users WHERE id = uid;
END;
$fn$;
REVOKE ALL ON FUNCTION delete_my_account(boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION delete_my_account(boolean) TO authenticated;

-- ── App errors, reported by the app itself ─────────────────────────────────
CREATE TABLE IF NOT EXISTS client_errors (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  message text NOT NULL, stack text, screen text, user_agent text, app_version text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_client_errors_created ON client_errors (created_at DESC);
ALTER TABLE client_errors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON client_errors FROM anon, authenticated;
GRANT INSERT (message, stack, screen, user_agent, app_version) ON client_errors TO anon, authenticated;
DROP POLICY IF EXISTS "Report errors" ON client_errors;
CREATE POLICY "Report errors" ON client_errors FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE OR REPLACE FUNCTION client_errors_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  IF (SELECT count(*) FROM client_errors WHERE created_at > now() - interval '1 hour') >= 300 THEN RETURN NULL; END IF;
  NEW.message := left(NEW.message, 500);     NEW.stack := left(NEW.stack, 4000);
  NEW.screen := left(NEW.screen, 60);        NEW.user_agent := left(NEW.user_agent, 300);
  NEW.app_version := left(NEW.app_version, 40);
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS trg_client_errors_limit ON client_errors;
CREATE TRIGGER trg_client_errors_limit BEFORE INSERT ON client_errors
  FOR EACH ROW EXECUTE FUNCTION client_errors_limit();

-- ── Review photos ──────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('review-photos', 'review-photos', true, 2097152, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 2097152, allowed_mime_types = ARRAY['image/jpeg'];
CREATE OR REPLACE FUNCTION private.photo_quota_ok() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
  SELECT count(*) < 40 FROM storage.objects
  WHERE bucket_id = 'review-photos' AND owner_id = auth.uid()::text AND created_at > now() - interval '1 day';
$fn$;
REVOKE ALL ON FUNCTION private.photo_quota_ok() FROM public;
GRANT EXECUTE ON FUNCTION private.photo_quota_ok() TO authenticated;
DROP POLICY IF EXISTS "Add review photos" ON storage.objects;
CREATE POLICY "Add review photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'review-photos' AND name ~ '^[0-9a-f-]{36}\.jpg$' AND (SELECT private.photo_quota_ok()));
DROP POLICY IF EXISTS "See own review photo files" ON storage.objects;
CREATE POLICY "See own review photo files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'review-photos' AND owner_id = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "Remove own review photos" ON storage.objects;
CREATE POLICY "Remove own review photos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'review-photos' AND owner_id = (SELECT auth.uid())::text);

-- ── Housekeeping ───────────────────────────────────────────────────────────
-- Trigger functions aren't meant to be called as API endpoints.
REVOKE EXECUTE ON FUNCTION update_product_score(), products_set_category(), reviews_before_write(),
  reviews_after_insert(), review_votes_count(), products_before_insert(), products_after_insert(), client_errors_limit()
  FROM public, anon, authenticated;
-- Old, never-refreshed summary view: keep it out of the public API.
REVOKE ALL ON product_summary FROM anon, authenticated;
