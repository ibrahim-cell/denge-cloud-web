-- Dedicated authoritative restore: replace the user's snapshot without inheriting stale cloud tombstones.
create or replace function public.denge_restore_state(p_base_revision bigint, p_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_row public.denge_cloud_state%rowtype;
  v_payload jsonb := p_payload;
  v_deleted jsonb;
  v_collection text;
  v_ids jsonb;
  v_filtered jsonb;
begin
  if v_uid is null then
    raise exception 'Oturum gerekli.' using errcode = '28000';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Geçersiz Denge yedek paketi.' using errcode = '22023';
  end if;
  if octet_length(p_payload::text) > 4000000 then
    raise exception 'Denge yedek paketi 4 MB sınırını aşıyor.' using errcode = '22001';
  end if;

  select * into v_row from public.denge_cloud_state where user_id = v_uid for update;
  if not found then
    if coalesce(p_base_revision, 0) <> 0 then
      return jsonb_build_object('status', 'conflict', 'revision', 0, 'payload', '{}'::jsonb);
    end if;
  elsif v_row.revision <> coalesce(p_base_revision, 0) then
    return jsonb_build_object('status', 'conflict', 'revision', v_row.revision, 'payload', v_row.payload, 'updated_at', v_row.updated_at);
  end if;

  v_deleted := case when jsonb_typeof(v_payload->'_denge_deleted') = 'object' then v_payload->'_denge_deleted' else '{}'::jsonb end;
  foreach v_collection in array array['transactions', 'debts', 'goals', 'recurring', 'accounts', 'creditPlans']
  loop
    v_ids := case when jsonb_typeof(v_deleted->v_collection) = 'object' then v_deleted->v_collection else '{}'::jsonb end;
    v_deleted := jsonb_set(v_deleted, array[v_collection], v_ids, true);
    if jsonb_typeof(v_payload->v_collection) = 'array' then
      select coalesce(jsonb_agg(e.value order by e.ordinality), '[]'::jsonb)
        into v_filtered
        from jsonb_array_elements(v_payload->v_collection) with ordinality as e(value, ordinality)
       where not (e.value ? 'id' and coalesce(v_ids ? (e.value->>'id'), false));
      v_payload := jsonb_set(v_payload, array[v_collection], v_filtered, true);
    end if;
  end loop;
  v_payload := jsonb_set(v_payload, '{_denge_deleted}', v_deleted, true);
  if octet_length(v_payload::text) > 4000000 then
    raise exception 'Denge yedek paketi 4 MB sınırını aşıyor.' using errcode = '22001';
  end if;

  if v_row.user_id is null then
    insert into public.denge_cloud_state (user_id, revision, payload, updated_at)
    values (v_uid, 1, v_payload, now())
    on conflict (user_id) do nothing returning * into v_row;
    if not found then
      select * into v_row from public.denge_cloud_state where user_id = v_uid for update;
      if v_row.revision <> coalesce(p_base_revision, 0) then
        return jsonb_build_object('status', 'conflict', 'revision', v_row.revision, 'payload', v_row.payload, 'updated_at', v_row.updated_at);
      end if;
    else
      return jsonb_build_object('status', 'inserted', 'revision', v_row.revision, 'payload', v_row.payload, 'updated_at', v_row.updated_at);
    end if;
  end if;

  update public.denge_cloud_state set revision = revision + 1, payload = v_payload, updated_at = now()
   where user_id = v_uid returning * into v_row;
  return jsonb_build_object('status', 'saved', 'revision', v_row.revision, 'payload', v_row.payload, 'updated_at', v_row.updated_at);
end;
$function$;

revoke all on function public.denge_restore_state(bigint, jsonb) from public, anon;
grant execute on function public.denge_restore_state(bigint, jsonb) to authenticated;
