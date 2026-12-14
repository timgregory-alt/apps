-- Tennessee Wine Passport — migration 0094: email unsubscribe.
--
-- Lets a member opt out of admin bulk emails (the "Email Members" feature)
-- via the unsubscribe link in every send's footer. Independent of any
-- Supabase Auth email settings — this only ever gates sendMemberEmailAction.

alter table public.profiles add column if not exists email_unsubscribed_at timestamptz;
