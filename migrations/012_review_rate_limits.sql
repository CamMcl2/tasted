-- 012: basic abuse limits on reviews (enforced in the database, so no client can skip them).
--  * at most 20 reviews per account per hour
--  * one review per product per account per 24 hours
--  * review text capped at 2,000 characters
CREATE OR REPLACE FUNCTION reviews_rate_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  IF NEW.user_id IS NULL THEN RETURN NEW; END IF;
  IF (SELECT count(*) FROM reviews WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'You''ve posted a lot of reviews in the last hour. Please try again a bit later.'
      USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;
  IF EXISTS (SELECT 1 FROM reviews WHERE user_id = NEW.user_id AND product_id = NEW.product_id
             AND created_at > now() - interval '24 hours') THEN
    RAISE EXCEPTION 'You''ve already reviewed this today. You can edit your review instead.'
      USING ERRCODE = 'P0001', HINT = 'duplicate_review';
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE EXECUTE ON FUNCTION reviews_rate_limit() FROM anon, authenticated, public;
DROP TRIGGER IF EXISTS trg_reviews_rate_limit ON reviews;
CREATE TRIGGER trg_reviews_rate_limit BEFORE INSERT ON reviews FOR EACH ROW EXECUTE FUNCTION reviews_rate_limit();
CREATE INDEX IF NOT EXISTS idx_reviews_user_created ON reviews (user_id, created_at DESC) WHERE user_id IS NOT NULL;
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_text_length;
ALTER TABLE reviews ADD CONSTRAINT reviews_text_length CHECK (text IS NULL OR char_length(text) <= 2000) NOT VALID;
