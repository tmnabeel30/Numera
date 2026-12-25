-- Keeps the API awake on Render's free plan, which sleeps after 15 idle minutes.
-- GitHub runs .github/workflows/keep-api-awake.yml only about 5 times a day, so the database does it.
--
-- Every 10 minutes from 5:30 am to 2:20 am India time (cron uses UTC). The night break
-- keeps the month near 650 hours: Render suspends free services above 750.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule('keep-numera-api-awake', '*/10 0-20 * * *',
  $$select net.http_get(url := 'https://numera-w3lb.onrender.com/api/health', timeout_milliseconds := 60000)$$);

-- Is it working?  select status_code, created from net._http_response order by created desc limit 5;
-- Turn it off:    select cron.unschedule('keep-numera-api-awake');
