-- Content creators: people who make clips and videos without (only) streaming.
-- A new enum value must be committed before it can be used, so the rules that
-- use it are in 0043_content_creators.sql.
alter type public.app_role add value if not exists 'creator' after 'streamer';
