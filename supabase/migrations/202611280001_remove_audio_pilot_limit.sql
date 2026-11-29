-- Remove the pilot song-count cap without changing storage permissions or existing rows.
create or replace function public.publish_rehearsal_audio(p_song_id text,p_manifest jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  perform pg_advisory_xact_lock(9180716);
  if jsonb_typeof(p_manifest->'stems') is distinct from 'object'
     or p_manifest->>'recipe' is distinct from 'aac-96k-44100-v1' then
    raise exception 'Invalid audio manifest';
  end if;
  insert into public.rehearsal_audio(song_id,manifest) values(p_song_id,p_manifest)
  on conflict(song_id) do update set manifest=excluded.manifest,updated_at=now();
end;
$$;
revoke all on function public.publish_rehearsal_audio(text,jsonb) from public,anon,authenticated;
grant execute on function public.publish_rehearsal_audio(text,jsonb) to service_role;
