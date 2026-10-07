alter table private.listing_media drop constraint listing_media_state_check;
alter table private.listing_media add constraint listing_media_state_check check (state in ('pending','processing','validated','rejected'));
alter table private.listing_media add column width integer;
alter table private.listing_media add column height integer;
alter table private.listing_media add column source_type text;
alter table private.listing_media add column original_bytes integer;
alter table private.listing_media add column derivative_bytes integer;
alter table private.listing_media add constraint listing_media_validated_bounds check (state<>'validated' or (
  width between 1 and 4096 and height between 1 and 4096 and width::bigint*height<=4000000
  and source_type in ('image/jpeg','image/png') and original_bytes between 1 and 10485760
  and derivative_bytes between 1 and 10485760));

create function private.immutable_media_association() returns trigger
language plpgsql set search_path='' as $$
begin
  if row(new.id,new.listing_id,new.owner_id,new.section_key,new.kind,new.original_path)
    is distinct from row(old.id,old.listing_id,old.owner_id,old.section_key,old.kind,old.original_path)
    or (old.derivative_path is not null and new.derivative_path is distinct from old.derivative_path)
    or (old.content_hash is not null and new.content_hash is distinct from old.content_hash)
    or (old.state='validated' and new is distinct from old)
    then raise exception 'INVALID_TRANSITION'; end if;
  return new;
end $$;
create trigger immutable_media_association before update on private.listing_media
for each row execute function private.immutable_media_association();

create function private.media_context(p_media private.listing_media) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object('asset_id',p_media.id,'listing_id',p_media.listing_id,'owner_id',p_media.owner_id,
    'state',p_media.state,'bucket','listing-originals','object_path',p_media.original_path,
    'derivative_path',p_media.derivative_path,'width',p_media.width,'height',p_media.height,
    'content_type','image/jpeg','sha256',p_media.content_hash);
$$;

create function private.assert_media_actor(p_actor uuid,p_session uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.assert_live_actor(p_actor,p_session);
  perform private.assert_provider_account(p_actor);
  if private.account_phone(p_actor) is null or not exists(select 1 from private.accounts
    where id=p_actor and status='active' and passkey_enrolled_at is not null)
    then raise exception 'SETUP_REQUIRED'; end if;
end $$;

create function public.listing_media_upload(p_asset_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid:=private.require_verified_account(); m private.listing_media;
begin
  select m1.* into m from private.listing_media m1 join private.listings l on l.id=m1.listing_id
    where m1.id=p_asset_id and m1.owner_id=a and l.owner_id=a and l.archived_at is null;
  if not found then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
  return private.media_context(m);
end $$;

create function public.begin_listing_media_validation(p_asset_id uuid,p_actor_id uuid,p_session_id uuid,p_sha256 text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m private.listing_media;
begin
  perform private.assert_media_actor(p_actor_id,p_session_id);
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'VALIDATION_FAILED'; end if;
  select m1.* into m from private.listing_media m1 join private.listings l on l.id=m1.listing_id
    where m1.id=p_asset_id and m1.owner_id=p_actor_id and l.owner_id=p_actor_id and l.archived_at is null for update of m1;
  if not found then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
  if m.content_hash is not null and m.content_hash<>p_sha256 then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
  if m.state='rejected' then raise exception 'INVALID_TRANSITION'; end if;
  if m.state='pending' then
    update private.listing_media set state='processing',content_hash=p_sha256,
      derivative_path=p_actor_id::text||'/'||m.listing_id::text||'/'||m.id::text||'.jpg'
      where id=m.id returning * into m;
  end if;
  return private.media_context(m);
end $$;

create function public.finish_listing_media_validation(p_asset_id uuid,p_actor_id uuid,p_session_id uuid,p_result jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare m private.listing_media;
begin
  perform private.assert_media_actor(p_actor_id,p_session_id);
  select m1.* into m from private.listing_media m1 join private.listings l on l.id=m1.listing_id
    where m1.id=p_asset_id and m1.owner_id=p_actor_id and l.owner_id=p_actor_id and l.archived_at is null for update of m1;
  if not found then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
  if jsonb_typeof(p_result)<>'object' or m.content_hash is distinct from p_result->>'sha256'
    or p_result->>'content_type' is distinct from 'image/jpeg' or p_result->>'source_type' not in ('image/jpeg','image/png')
    or (p_result->>'width')::integer not between 1 and 4096 or (p_result->>'height')::integer not between 1 and 4096
    or (p_result->>'width')::bigint*(p_result->>'height')::bigint>4000000
    or (p_result->>'original_bytes')::integer not between 1 and 10485760
    or (p_result->>'derivative_bytes')::integer not between 1 and 10485760
    then raise exception 'VALIDATION_FAILED'; end if;
  if m.state='validated' then return; end if;
  if m.state<>'processing' then raise exception 'INVALID_TRANSITION'; end if;
  update private.listing_media set state='validated',validated_at=clock_timestamp(),
    width=(p_result->>'width')::integer,height=(p_result->>'height')::integer,
    source_type=p_result->>'source_type',original_bytes=(p_result->>'original_bytes')::integer,
    derivative_bytes=(p_result->>'derivative_bytes')::integer where id=p_asset_id;
end $$;

create function public.reject_listing_media_validation(p_asset_id uuid,p_actor_id uuid,p_session_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.assert_media_actor(p_actor_id,p_session_id);
  update private.listing_media set state='rejected' where id=p_asset_id and owner_id=p_actor_id and state='processing';
end $$;

create function public.listing_media_delivery(p_asset_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m private.listing_media; allowed boolean:=false; a uuid;
begin
  select * into m from private.listing_media where id=p_asset_id and state='validated';
  if not found then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
  if auth.uid() is not null then
    a:=private.require_verified_account();
    allowed:=private.can_read_listing(a,m.listing_id);
  end if;
  if not allowed and private.listing_is_public(m.listing_id) then
    select exists(select 1 from private.listings l join private.listing_revisions r on r.listing_id=l.id and r.revision=l.approved_revision
      where l.id=m.listing_id and r.status='approved' and (
        r.content->>'floor_plan_asset_id'=m.id::text or exists(
          select 1 from jsonb_array_elements(r.content->'photo_sections') s,
          jsonb_array_elements_text(s->'asset_ids') asset where asset=m.id::text))) into allowed;
  end if;
  if not allowed then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
  return jsonb_build_object('asset_id',m.id,'listing_id',m.listing_id,'owner_id',m.owner_id,
    'state',m.state,'bucket','listing-derivatives','derivative_path',m.derivative_path,
    'object_path',m.derivative_path,'content_type','image/jpeg','width',m.width,'height',m.height);
end $$;

revoke all on function private.immutable_media_association(),private.media_context(private.listing_media),private.assert_media_actor(uuid,uuid) from public,anon,authenticated;
revoke all on function public.listing_media_upload(uuid),public.listing_media_delivery(uuid),
  public.begin_listing_media_validation(uuid,uuid,uuid,text),public.finish_listing_media_validation(uuid,uuid,uuid,jsonb),
  public.reject_listing_media_validation(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.listing_media_upload(uuid) to authenticated;
grant execute on function public.listing_media_delivery(uuid) to anon,authenticated;
grant execute on function public.begin_listing_media_validation(uuid,uuid,uuid,text),
  public.finish_listing_media_validation(uuid,uuid,uuid,jsonb),public.reject_listing_media_validation(uuid,uuid,uuid) to service_role;
