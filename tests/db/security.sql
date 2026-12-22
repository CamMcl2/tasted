-- Checks the rules in the database that keep users honest. Any failure raises and stops psql.
\set ON_ERROR_STOP 1
CREATE SCHEMA t; GRANT USAGE ON SCHEMA t TO anon, authenticated, service_role;
CREATE FUNCTION t.fails(sql text, why text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE sql; EXCEPTION WHEN OTHERS THEN
    IF SQLERRM ILIKE '%' || why || '%' THEN RETURN; END IF;
    RAISE EXCEPTION 'wrong error for [%]: %', sql, SQLERRM;
  END;
  RAISE EXCEPTION 'should have failed: %', sql;
END $$;
CREATE FUNCTION t.is(got anyelement, want anyelement, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '%: got %, wanted %', label, got, want; END IF; END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA t TO anon, authenticated, service_role;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'), ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
INSERT INTO users (id, display_name) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'Ann'), ('00000000-0000-0000-0000-00000000000b', 'Bob');
INSERT INTO products (id, name, brand, barcode, category) VALUES
  ('10000000-0000-0000-0000-000000000001', 'Mature Cheddar', 'Test Dairy', '0012345678905', 'Cheese'),
  ('10000000-0000-0000-0000-000000000002', 'Mild Cheddar', 'Test Dairy', '5000000000001', 'Cheese');

-- ── The old API path: service key, no user ──
SET ROLE service_role; SET request.jwt.claims = '{"role":"service_role"}';
SELECT t.fails($$INSERT INTO reviews(product_id,user_id,taste_rating,value_rating,quality_rating)
  VALUES('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',1,1,1)$$, 'sign in');

-- ── Signed out ──
SET ROLE anon; SET request.jwt.claims = '{"role":"anon"}';
SELECT t.is((SELECT count(*) FROM products WHERE name LIKE '%Cheddar'), 2::bigint, 'anon can browse');
SELECT t.is((SELECT count(*) FROM search_products('cheddar')), 2::bigint, 'anon can search');
SELECT t.fails($$INSERT INTO reviews(product_id,taste_rating,value_rating,quality_rating) VALUES('10000000-0000-0000-0000-000000000001',1,1,1)$$, 'permission denied');
SELECT t.fails($$INSERT INTO products(name) VALUES('x')$$, 'permission denied');
SELECT t.fails($$SELECT * FROM shopping_list$$, 'permission denied');
SELECT t.fails($$SELECT * FROM review_authors$$, 'permission denied');
SELECT t.fails($$SELECT * FROM client_errors$$, 'permission denied');
SELECT t.fails($$SELECT delete_my_account()$$, 'permission denied');
INSERT INTO client_errors(message) VALUES (repeat('x', 2000));

-- ── Ann ──
SET ROLE authenticated; SET request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","aal":"aal1"}';
INSERT INTO reviews(product_id,user_id,taste_rating,value_rating,quality_rating,is_anonymous,attributes)
  VALUES('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',5,4,3,true,'{"saltiness":1,"bad":9,"DROP":0}');
SELECT t.is((SELECT user_id FROM reviews), NULL::uuid, 'anonymous review hides its author');
SELECT t.is((SELECT attributes FROM reviews), '{"saltiness":1}'::jsonb, 'bad slider values dropped');
SELECT t.is((SELECT count(*) FROM review_authors), 1::bigint, 'author can find own anonymous review');
SELECT t.fails($$INSERT INTO reviews(product_id,taste_rating,value_rating,quality_rating,is_anonymous) VALUES('10000000-0000-0000-0000-000000000001',1,1,1,true)$$, 'already reviewed');
SELECT t.fails($$INSERT INTO reviews(product_id,taste_rating,value_rating,quality_rating,created_at) VALUES('10000000-0000-0000-0000-000000000002',1,1,1,'2020-01-01')$$, 'permission denied');
SELECT t.fails($$INSERT INTO reviews(product_id,taste_rating,value_rating,quality_rating,photo_url) VALUES('10000000-0000-0000-0000-000000000002',1,1,1,'https://evil.example/x.jpg')$$, 'reviews_photo_name');
UPDATE reviews SET taste_rating = 1, is_anonymous = false;
SELECT t.is((SELECT user_id FROM reviews), '00000000-0000-0000-0000-00000000000a'::uuid, 'switching off anonymous shows the name');
SELECT t.is((SELECT avg_taste FROM products WHERE barcode='0012345678905'), 1.00::numeric, 'edit updates the score');
SELECT t.fails($$INSERT INTO products(name, score) VALUES('Cheat', 5)$$, 'permission denied');
SELECT t.fails($$UPDATE products SET score = 5$$, 'permission denied');
SELECT t.fails($$INSERT INTO products(name, barcode) VALUES('Odd', '12')$$, 'barcode');
INSERT INTO products(name, brand, image_url) VALUES('Homemade Pie', 'Me', 'https://evil.example/a.png');
SELECT t.is((SELECT image_url FROM products WHERE name='Homemade Pie'), NULL::text, 'only known image hosts');
SELECT t.fails($$UPDATE users SET is_premium = true$$, 'permission denied');
SELECT t.fails($$INSERT INTO review_votes(review_id) SELECT id FROM reviews$$, 'row-level security');
INSERT INTO shopping_list(product_id) VALUES('10000000-0000-0000-0000-000000000001');
INSERT INTO shopping_list(custom_name) VALUES('Bin bags');
SELECT t.fails($$INSERT INTO shopping_list(quantity) VALUES(2)$$, 'shopping_list_item');
SELECT t.fails($$INSERT INTO follows(following_id) VALUES('00000000-0000-0000-0000-00000000000a')$$, 'follows_not_self');
INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('review-photos','11111111-1111-1111-1111-111111111111.jpg','00000000-0000-0000-0000-00000000000a');
SELECT t.fails($$INSERT INTO storage.objects(bucket_id,name) VALUES('review-photos','me/x.html')$$, 'row-level security');

-- ── Bob ──
SET request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000b","aal":"aal1"}';
WITH u AS (UPDATE reviews SET text = 'hacked' RETURNING 1) SELECT t.is((SELECT count(*) FROM u), 0::bigint, 'cannot edit another review');
WITH d AS (DELETE FROM reviews RETURNING 1) SELECT t.is((SELECT count(*) FROM d), 0::bigint, 'cannot delete another review');
SELECT t.is((SELECT count(*) FROM shopping_list), 0::bigint, 'cannot see another list');
SELECT t.is((SELECT count(*) FROM review_authors), 0::bigint, 'cannot see who wrote what');
INSERT INTO review_votes(review_id) SELECT id FROM reviews;
SELECT t.is((SELECT helpful_count FROM reviews), 1, 'helpful vote counted');
INSERT INTO reports(review_id, reason) SELECT id, 'Spam' FROM reviews;
INSERT INTO follows(following_id) VALUES('00000000-0000-0000-0000-00000000000a');
SELECT t.is((profile_summary('00000000-0000-0000-0000-00000000000a') ->> 'followers'), '1', 'follower counted');
SELECT t.is((profile_summary('00000000-0000-0000-0000-00000000000a') ->> 'is_following'), 'true', 'follow state');
INSERT INTO scan_logs(product_id, barcode) VALUES('10000000-0000-0000-0000-000000000001', '0012345678905');
SELECT t.is((SELECT name FROM product_by_barcode('012345678905')), 'Mature Cheddar', '12-digit code finds 13-digit product');
SELECT t.is((SELECT name FROM popular_products(5) LIMIT 1), 'Mature Cheddar', 'activity by two people tops popular');
SELECT t.is((SELECT count(*) FROM trending_products()), 1::bigint, 'trending from recent reviews');
SELECT t.is((SELECT count(*) FROM search_products('cheddar', p_sort => 'rating')), 1::bigint, 'top rated lists reviewed products only');

-- ── Two-factor: a password alone can't write once an authenticator is set up ──
RESET ROLE;
INSERT INTO auth.mfa_factors(user_id, status) VALUES('00000000-0000-0000-0000-00000000000b', 'verified');
SET ROLE authenticated;
SELECT t.fails($$INSERT INTO reviews(product_id,taste_rating,value_rating,quality_rating) VALUES('10000000-0000-0000-0000-000000000002',5,5,5)$$, 'row-level security');
SELECT t.fails($$SELECT delete_my_account()$$, 'sign in again');
SET request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000b","aal":"aal2"}';
INSERT INTO reviews(product_id,taste_rating,value_rating,quality_rating) VALUES('10000000-0000-0000-0000-000000000002',5,5,5);

-- ── Closing accounts ──
SELECT delete_my_account(true);
RESET ROLE; RESET request.jwt.claims;
SELECT t.is((SELECT count(*) FROM auth.users), 1::bigint, 'account removed');
SELECT t.is((SELECT review_count FROM products WHERE barcode='5000000000001'), 0, 'their review and its score went too');
SELECT t.is((SELECT helpful_count FROM reviews), 0, 'their vote went too');
SET ROLE authenticated; SET request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a"}';
SELECT delete_my_account();
RESET ROLE; RESET request.jwt.claims;
SELECT t.is((SELECT count(*) FROM reviews WHERE user_id IS NULL AND is_anonymous), 1::bigint, 'review kept without a name');
DROP SCHEMA t CASCADE;
\echo 'database rules OK'
