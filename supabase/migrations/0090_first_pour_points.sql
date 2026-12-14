-- Tennessee Wine Passport — migration 0090: raise First Pour's threshold.
--
-- First Pour was seeded at 150 points; bumping it to 250 so the ladder's
-- first rung takes a bit more real engagement to reach.

update public.reward_tiers
set points_required = 250
where label = 'First Pour';
