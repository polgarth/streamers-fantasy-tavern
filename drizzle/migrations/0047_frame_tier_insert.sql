-- Administrators send the tier when giving a frame. Members may send the
-- column too, but check_frame_gift() clears it for anyone but administrators.
grant insert (tier) on public.frame_grants to authenticated;
