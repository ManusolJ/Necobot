-- What the casino API (role necobot_casino) may touch: read a member's exclusion, move their points, and count
-- the points they spend on chips. The role only exists where the casino does, so elsewhere this does nothing.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'necobot_casino') THEN
    GRANT SELECT (guild_id, user_id, excluded_at) ON "user_data" TO necobot_casino;
    GRANT SELECT (guild_id, user_id, points), UPDATE (points) ON "user_state" TO necobot_casino;
    GRANT SELECT (guild_id, user_id, gambled_points), UPDATE (gambled_points) ON "user_stats" TO necobot_casino;
  END IF;
END
$$;
