-- Tennessee Wine Passport — migration 0093: email open tracking.
--
-- Scoped to the admin "Email Members" feature only — not Resend's
-- domain-wide open tracking, which would also tag Supabase's own
-- password-reset emails since they share the same sending domain. Each
-- bulk send gets one email_sends row; each recipient gets its own
-- email_send_recipients row, whose id is embedded as a one-pixel tracking
-- image in that person's copy of the email (see /api/email-open/[id]).

create table if not exists public.email_sends (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  audience text not null,
  recipient_count integer not null default 0,
  sent_at timestamptz not null default now()
);

create table if not exists public.email_send_recipients (
  id uuid primary key default gen_random_uuid(),
  send_id uuid not null references public.email_sends (id) on delete cascade,
  email text not null,
  opened_at timestamptz,
  open_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists email_send_recipients_send_idx on public.email_send_recipients (send_id);

alter table public.email_sends enable row level security;
alter table public.email_send_recipients enable row level security;

drop policy if exists "Admins manage email sends" on public.email_sends;
create policy "Admins manage email sends" on public.email_sends
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins manage email send recipients" on public.email_send_recipients;
create policy "Admins manage email send recipients" on public.email_send_recipients
  for all using (public.is_admin()) with check (public.is_admin());

-- No RLS-bypassing public policy here on purpose — the tracking-pixel route
-- that records an "opened" event runs with the admin/service-role client
-- (same pattern as logWineryPageView/logHomePageView), not a guest session.
