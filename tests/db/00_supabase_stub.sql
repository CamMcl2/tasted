-- A minimal stand-in for the parts of Supabase the migrations rely on (auth, storage, roles),
-- so they can run on a plain Postgres. Test use only.
do $$ begin
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
exception when duplicate_object then null; end $$;
create schema auth; grant usage on schema auth to anon,authenticated,service_role;
create table auth.users(id uuid primary key default gen_random_uuid(), email text unique, pw text);
create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, status text, friendly_name text, created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
create schema storage; grant usage on schema storage to anon,authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner_id text,created_at timestamptz default now(), unique(bucket_id,name));
alter table storage.objects enable row level security; grant all on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges in schema public grant all on functions to anon,authenticated,service_role;
create extension pg_trgm;
