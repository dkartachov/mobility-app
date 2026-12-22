-- One-time (and re-runnable) setup for cloud backups and feedback rate limiting (see "Cloud
-- backups" and "Feedback" in the README). Paste into the Supabase SQL editor.

-- Backups are one SQLite file (or a resized avatar photo) each, so cap the size at 10 MB and
-- binary-only to limit what a stranger could fill the bucket with. Raise if a DB ever outgrows it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('backups-dev', 'backups-dev', false, 10485760, array['application/octet-stream']),
  ('backups-prod', 'backups-prod', false, 10485760, array['application/octet-stream'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- In each bucket, a user gets full access to the folder named after their user ID, and nothing else.
drop policy if exists "users own their folder in backups-dev" on storage.objects;
create policy "users own their folder in backups-dev" on storage.objects
  for all to authenticated
  using (bucket_id = 'backups-dev' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'))
  with check (bucket_id = 'backups-dev' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));

drop policy if exists "users own their folder in backups-prod" on storage.objects;
create policy "users own their folder in backups-prod" on storage.objects
  for all to authenticated
  using (bucket_id = 'backups-prod' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'))
  with check (bucket_id = 'backups-prod' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));

-- Per-user rate-limit log for the `send-feedback` Edge Function. RLS is enabled with no client
-- policies, so only the function's service-role client can read or write it.
create table if not exists public.feedback_rate_limits (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists feedback_rate_limits_user_created_idx
  on public.feedback_rate_limits (user_id, created_at desc);

alter table public.feedback_rate_limits enable row level security;

-- Newer Supabase projects don't auto-grant Data API table privileges on SQL-created tables, so
-- explicitly grant the Edge Functions' service_role client access (anon/authenticated stay blocked).
grant select, insert, delete on public.feedback_rate_limits to service_role;
