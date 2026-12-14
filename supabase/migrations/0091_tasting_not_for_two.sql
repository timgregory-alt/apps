-- Tennessee Wine Passport — migration 0091: Sommelier's Choice is a
-- complimentary tasting for the redeeming guest, not "for two."

update public.reward_tiers
set choice_options = '["35% off food & merch", "A complimentary tasting"]'::jsonb
where label = 'Sommelier''s Choice';
