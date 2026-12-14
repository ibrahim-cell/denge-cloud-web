-- Prevent stale full snapshots from tombstoning records they simply do not contain.
-- Only explicit _denge_deleted entries delete records. Existing server rows absent
-- from a client snapshot are merged back unless explicitly tombstoned.
create or replace function public.denge_sync_state(p_base_revision bigint, p_payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_row public.denge_cloud_state%rowtype;
  v_payload jsonb := p_payload;
  v_deleted jsonb := '{}'::jsonb;
  v_collection text;
  v_ids jsonb;
  v_incoming_ids jsonb;
  v_item jsonb;
  v_filtered jsonb;
begin
  if v_uid is null then raise exception 'Oturum gerekli.' using errcode = '28000'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'Geçersiz Denge veri paketi.' using errcode = '22023'; end if;
  if octet_length(p_payload::text) > 4000000 then raise exception 'Denge veri paketi 4 MB sınırını aşıyor.' using errcode = '22001'; end if;

  select * into v_row from public.denge_cloud_state where user_id = v_uid for update;
  if not found then
    if coalesce(p_base_revision, 0) <> 0 then
      return jsonb_build_object('status', 'conflict', 'revision', 0, 'payload', '{}'::jsonb);
    end if;
    v_deleted := case when jsonb_typeof(v_payload->'_denge_deleted') = 'object' then v_payload->'_denge_deleted' else '{}'::jsonb end;
    foreach v_collection in array array['transactions', 'debts', 'goals', 'recurring', 'accounts', 'creditPlans']
    loop
      v_ids := case when jsonb_typeof(v_deleted->v_collection) = 'object' then v_deleted->v_collection else '{}'::jsonb end;
      if jsonb_typeof(v_payload->v_collection) = 'array' then
        select coalesce(jsonb_agg(e.value order by e.ordinality), '[]'::jsonb) into v_filtered
          from jsonb_array_elements(v_payload->v_collection) with ordinality as e(value, ordinality)
         where not (e.value ? 'id' and coalesce(v_ids ? (e.value->>'id'), false));
        v_payload := jsonb_set(v_payload, array[v_collection], v_filtered, true);
      end if;
      v_deleted := jsonb_set(v_deleted, array[v_collection], v_ids, true);
    end loop;
    v_payload := jsonb_set(v_payload, '{_denge_deleted}', v_deleted, true);
    if octet_length(v_payload::text) > 4000000 then raise exception 'Denge veri paketi 4 MB sınırını aşıyor.' using errcode = '22001'; end if;
    insert into public.denge_cloud_state (user_id, revision, payload, updated_at)
    values (v_uid, 1, v_payload, now()) on conflict (user_id) do nothing returning * into v_row;
    if found then return jsonb_build_object('status', 'inserted', 'revision', v_row.revision, 'payload', v_row.payload, 'updated_at', v_row.updated_at); end if;
    select * into v_row from public.denge_cloud_state where user_id = v_uid for update;
  end if;

  if v_row.revision <> coalesce(p_base_revision, 0) then
    return jsonb_build_object('status', 'conflict', 'revision', v_row.revision, 'payload', v_row.payload, 'updated_at', v_row.updated_at);
  end if;

  v_deleted := '{}'::jsonb;
  foreach v_collection in array array['transactions', 'debts', 'goals', 'recurring', 'accounts', 'creditPlans']
  loop
    v_ids :=
      (case when jsonb_typeof(v_row.payload #> array['_denge_deleted', v_collection]) = 'object'
        then v_row.payload #> array['_denge_deleted', v_collection] else '{}'::jsonb end)
      ||
      (case when jsonb_typeof(v_payload #> array['_denge_deleted', v_collection]) = 'object'
        then v_payload #> array['_denge_deleted', v_collection] else '{}'::jsonb end);

    v_incoming_ids := case
      when jsonb_typeof(v_payload->'_denge_deleted'->v_collection) = 'object'
      then v_payload->'_denge_deleted'->v_collection else '{}'::jsonb end;

    if jsonb_typeof(v_payload->v_collection) = 'array' then
      for v_item in select e.value from jsonb_array_elements(v_payload->v_collection) as e(value)
      loop
        if v_item ? 'id' and not coalesce(v_incoming_ids ? (v_item->>'id'), false) then
          v_ids := v_ids - (v_item->>'id');
        end if;
      end loop;
    end if;

    select coalesce(jsonb_agg(x.value order by x.source_order, x.ordinality), '[]'::jsonb) into v_filtered
    from (
      select incoming.value, 0 as source_order, incoming.ordinality
        from jsonb_array_elements(case when jsonb_typeof(v_payload->v_collection) = 'array' then v_payload->v_collection else '[]'::jsonb end)
          with ordinality as incoming(value, ordinality)
       where incoming.value->>'id' is null or not coalesce(v_ids ? (incoming.value->>'id'), false)
      union all
      select existing.value, 1 as source_order, existing.ordinality
        from jsonb_array_elements(case when jsonb_typeof(v_row.payload->v_collection) = 'array' then v_row.payload->v_collection else '[]'::jsonb end)
          with ordinality as existing(value, ordinality)
       where (existing.value->>'id' is null and not exists (
                select 1 from jsonb_array_elements(case when jsonb_typeof(v_payload->v_collection) = 'array' then v_payload->v_collection else '[]'::jsonb end) as incoming(value)
                 where incoming.value = existing.value
             ))
          or (existing.value->>'id' is not null
              and not coalesce(v_ids ? (existing.value->>'id'), false)
              and not exists (
                select 1 from jsonb_array_elements(case when jsonb_typeof(v_payload->v_collection) = 'array' then v_payload->v_collection else '[]'::jsonb end) as incoming(value)
                 where incoming.value->>'id' = existing.value->>'id'
              ))
    ) as x;

    if jsonb_typeof(v_payload->v_collection) = 'array' or jsonb_typeof(v_row.payload->v_collection) = 'array' then
      v_payload := jsonb_set(v_payload, array[v_collection], v_filtered, true);
    end if;
    v_deleted := jsonb_set(v_deleted, array[v_collection], v_ids, true);
  end loop;

  v_payload := jsonb_set(v_payload, '{_denge_deleted}', v_deleted, true);
  if octet_length(v_payload::text) > 4000000 then raise exception 'Denge veri paketi 4 MB sınırını aşıyor.' using errcode = '22001'; end if;
  update public.denge_cloud_state set revision = revision + 1, payload = v_payload, updated_at = now()
   where user_id = v_uid returning * into v_row;
  return jsonb_build_object('status', 'saved', 'revision', v_row.revision, 'payload', v_row.payload, 'updated_at', v_row.updated_at);
end;
$function$;
