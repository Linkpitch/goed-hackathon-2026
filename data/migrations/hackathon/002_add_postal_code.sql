-- Hackathon — Add postal_code to startups.
--
-- Backstory: the source spreadsheet only had address/street/city/state, no
-- postal code column, so the schema landed without one. Founder edits via
-- /hackathon/startup/{slug}/edit asked for it explicitly. Stored as plain
-- text — postal codes are international (ZIP+4, Canadian "K1A 0B1", etc.)
-- and we only ever display them, so a typed column buys nothing.

ALTER TABLE startups
    ADD COLUMN IF NOT EXISTS postal_code text;
