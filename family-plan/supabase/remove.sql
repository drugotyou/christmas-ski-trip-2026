-- Removes everything the Bozel Family Plan added to this Supabase project.
-- Run once after the trip. Nothing else in the project is touched.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'bozel\_%'
  loop
    execute format('drop function if exists %s', f.sig);
  end loop;
end $$;
select cron.unschedule(jobname) from cron.job where jobname like 'bozel-%';
drop schema if exists bozel cascade;

-- Also delete by hand in the Supabase dashboard: Edge Functions > bozel-ask, and the secret ANTHROPIC_API_KEY.
