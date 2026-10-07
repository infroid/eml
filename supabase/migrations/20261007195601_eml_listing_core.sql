create table private.staff_memberships (
  account_id uuid primary key references private.accounts(id),
  role text not null check (role in ('pin_reviewer','central_reviewer')),
  pin text check (pin ~ '^[1-9][0-9]{5}$'),
  active boolean not null default true,
  version integer not null default 1,
  check ((role = 'pin_reviewer' and pin is not null) or (role = 'central_reviewer' and pin is null))
);
create table private.listing_entitlements (
  account_id uuid primary key references private.accounts(id),
  tier text not null check (tier in ('Free','Pro','Max')),
  valid_until timestamptz,
  check (tier = 'Free' or valid_until is not null)
);
create table private.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references private.accounts(id),
  private_unit text not null check (length(private_unit) between 1 and 120),
  proposed_revision integer not null default 1,
  approved_revision integer,
  version integer not null default 1,
  terms_version integer not null default 1,
  terms jsonb not null,
  publication_enabled boolean not null default true,
  admin_hidden boolean not null default false,
  archived_at timestamptz,
  archive_reason text check (archive_reason in ('owner','plan_downgrade')),
  reconfirmed_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index listings_owner_counted_idx on private.listings(owner_id,created_at desc,id desc) where archived_at is null;
create table private.listing_revisions (
  listing_id uuid not null references private.listings(id),
  revision integer not null,
  content jsonb not null,
  status text not null default 'draft' check (status in ('draft','submitted','approved','rejected')),
  authority_declared_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  primary key (listing_id,revision)
);
alter table private.listings add constraint listings_proposed_revision_fk foreign key (id,proposed_revision) references private.listing_revisions(listing_id,revision) deferrable initially deferred;
alter table private.listings add constraint listings_approved_revision_fk foreign key (id,approved_revision) references private.listing_revisions(listing_id,revision) deferrable initially deferred;
create index listing_revisions_review_idx on private.listing_revisions ((content->>'pin')) where status = 'submitted';
create table private.listing_review_decisions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null,
  revision integer not null,
  reviewer_id uuid not null references private.accounts(id),
  decision text not null check (decision in ('approved','rejected')),
  reason text,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (listing_id,revision) references private.listing_revisions(listing_id,revision)
);
create table private.listing_media (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references private.listings(id),
  owner_id uuid not null references private.accounts(id),
  section_key text not null check (section_key ~ '^[a-z][a-z0-9_]{0,49}$'),
  kind text not null check (kind in ('photo','floor_plan')),
  original_path text not null unique,
  derivative_path text unique,
  state text not null default 'pending' check (state in ('pending','validated','rejected')),
  validated_at timestamptz,
  content_hash text,
  check (state <> 'validated' or (derivative_path is not null and validated_at is not null and content_hash is not null))
);
create index listing_media_listing_idx on private.listing_media(listing_id);
create table private.listing_command_results (
  actor_id uuid not null references private.accounts(id),
  operation text not null,
  key uuid not null,
  payload jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (actor_id,operation,key)
);
create table private.listing_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references private.accounts(id),
  operation text not null,
  listing_id uuid references private.listings(id),
  details jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);
create table private.listing_outbox (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null unique references private.listing_audit(id),
  recipient_id uuid not null references private.accounts(id),
  listing_id uuid references private.listings(id),
  event text not null,
  delivered_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index listing_outbox_pending_idx on private.listing_outbox(created_at) where delivered_at is null;

create function private.review_scope(p_actor uuid,p_pin text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.staff_memberships s join private.accounts a on a.id=s.account_id
    where s.account_id=p_actor and s.active and a.status='active' and (s.role='central_reviewer' or s.pin=p_pin));
$$;
create function private.effective_listing_tier(p_owner uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select tier from private.listing_entitlements where account_id=p_owner and (tier='Free' or valid_until>now())),'Free');
$$;
create function private.listing_capacity(p_owner uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case private.effective_listing_tier(p_owner) when 'Max' then 25 when 'Pro' then 5 else 1 end;
$$;
create function private.reconcile_listing_quota(p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_audit uuid;
begin
  perform 1 from private.accounts where id=p_owner for update;
  for v_id in select id from private.listings where owner_id=p_owner and archived_at is null
    order by created_at desc,id desc offset private.listing_capacity(p_owner)
  loop
    update private.listings set archived_at=now(),archive_reason='plan_downgrade',version=version+1 where id=v_id;
    insert into private.listing_audit(operation,listing_id) values ('plan_downgrade',v_id) returning id into v_audit;
    insert into private.listing_outbox(audit_id,recipient_id,listing_id,event) values(v_audit,p_owner,v_id,'listing_disabled_by_plan');
  end loop;
end;
$$;
create function private.listing_replay(p_actor uuid,p_operation text,p_key uuid,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_previous private.listing_command_results;
begin
  if p_key is null then raise exception 'VALIDATION_FAILED: idempotency key required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text||p_operation||p_key::text,0));
  select * into v_previous from private.listing_command_results where actor_id=p_actor and operation=p_operation and key=p_key;
  if found then
    if v_previous.payload<>p_payload then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    return v_previous.result;
  end if;
  return null;
end;
$$;
create function private.listing_result(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('listing_id',l.id,'version',l.version,'revision',l.proposed_revision,'terms_version',l.terms_version,
    'state',case when l.archived_at is not null then 'archived' when l.admin_hidden then 'hidden' when not l.publication_enabled then 'paused' else r.status end)
  from private.listings l join private.listing_revisions r on r.listing_id=l.id and r.revision=l.proposed_revision where l.id=p_id;
$$;
create function private.commit_listing_command(p_actor uuid,p_operation text,p_key uuid,p_payload jsonb,p_result jsonb,p_listing uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_audit uuid; v_recipient uuid;
begin
  insert into private.listing_command_results(actor_id,operation,key,payload,result) values(p_actor,p_operation,p_key,p_payload,p_result);
  insert into private.listing_audit(actor_id,operation,listing_id,details) values(p_actor,p_operation,p_listing,jsonb_build_object('key',p_key)) returning id into v_audit;
  select owner_id into v_recipient from private.listings where id=p_listing;
  insert into private.listing_outbox(audit_id,recipient_id,listing_id,event) values(v_audit,coalesce(v_recipient,p_actor),p_listing,p_operation);
  return p_result;
end;
$$;
create function private.validate_listing_content(p_content jsonb,p_submit boolean default false,p_listing uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb:=p_content; s jsonb; a text; n integer; seen text[]:='{}';
begin
  if jsonb_typeof(v)<>'object' or v is null or exists(select 1 from jsonb_object_keys(v) k where k not in ('category','property_type','society','floor','description','pin','term_months','lister_role','photo_sections','youtube_url','floor_plan_asset_id')) then raise exception 'VALIDATION_FAILED: content'; end if;
  if v->>'category'='residential' and not v ? 'term_months' then v:=v||'{"term_months":11}'; end if;
  if not ((v->>'category'='residential' and v->>'property_type' in ('whole_home','room')) or (v->>'category'='commercial' and v->>'property_type' in ('office','shop_showroom','warehouse'))) is true then raise exception 'VALIDATION_FAILED: category/type'; end if;
  if not (v->>'lister_role' in ('owner','broker','business')) is true or not (v->>'pin' ~ '^[1-9][0-9]{5}$') is true then raise exception 'VALIDATION_FAILED: role/PIN'; end if;
  if not (length(trim(v->>'society')) between 1 and 200 and length(v->>'floor') between 1 and 50 and length(trim(v->>'description')) between 1 and 5000) is true then raise exception 'VALIDATION_FAILED: required content'; end if;
  if v ? 'term_months' and not (v->>'term_months' ~ '^[1-9][0-9]{0,2}$') is true then raise exception 'VALIDATION_FAILED: term'; end if;
  if p_submit and not v ? 'term_months' then raise exception 'VALIDATION_FAILED: term required'; end if;
  if coalesce(v->>'youtube_url','')<>'' and not (v->>'youtube_url' ~ '^https://(www\.youtube\.com/watch\?v=|youtu\.be/)[A-Za-z0-9_-]{11}$') then raise exception 'VALIDATION_FAILED: YouTube URL'; end if;
  if jsonb_typeof(v->'photo_sections') is distinct from 'array' or jsonb_array_length(v->'photo_sections')>40 then raise exception 'VALIDATION_FAILED: photo sections'; end if;
  if p_submit and jsonb_array_length(v->'photo_sections')=0 then raise exception 'VALIDATION_FAILED: applicable photo section required'; end if;
  n:=0;
  for s in select value from jsonb_array_elements(v->'photo_sections') loop
    if jsonb_typeof(s)<>'object' or exists(select 1 from jsonb_object_keys(s) k where k not in ('key','label','applicable','asset_ids')) or not (s->>'key' ~ '^[a-z][a-z0-9_]{0,49}$') is true or s->>'key'=any(seen) or not (length(trim(s->>'label')) between 1 and 100) is true or jsonb_typeof(s->'applicable') is distinct from 'boolean' or jsonb_typeof(s->'asset_ids') is distinct from 'array' then raise exception 'VALIDATION_FAILED: photo section'; end if;
    seen:=array_append(seen,s->>'key');
    if jsonb_array_length(s->'asset_ids')>2 or (not (s->>'applicable')::boolean and jsonb_array_length(s->'asset_ids')>0) then raise exception 'VALIDATION_FAILED: photo cap'; end if;
    if (s->>'applicable')::boolean then n:=n+1; if p_submit and jsonb_array_length(s->'asset_ids')=0 then raise exception 'VALIDATION_FAILED: missing applicable photo'; end if; end if;
    if (select count(distinct value) from jsonb_array_elements(s->'asset_ids'))<>jsonb_array_length(s->'asset_ids') then raise exception 'VALIDATION_FAILED: duplicate media'; end if;
    for a in select jsonb_array_elements_text(s->'asset_ids') loop
      if not (a ~ '^[0-9a-fA-F-]{36}$') then raise exception 'VALIDATION_FAILED: asset'; end if;
      if not exists(select 1 from private.listing_media m where m.id=a::uuid and m.listing_id=p_listing and m.section_key=s->>'key' and m.kind='photo' and (not p_submit or m.state='validated')) then raise exception 'VALIDATION_FAILED: unavailable media'; end if;
    end loop;
  end loop;
  if p_submit and n=0 then raise exception 'VALIDATION_FAILED: applicable photo section required'; end if;
  if nullif(v->>'floor_plan_asset_id','') is not null then
    if not exists(select 1 from private.listing_media m where m.id=(v->>'floor_plan_asset_id')::uuid and m.listing_id=p_listing and m.kind='floor_plan' and (not p_submit or m.state='validated')) then raise exception 'VALIDATION_FAILED: floor plan'; end if;
  end if;
  return v;
exception when invalid_text_representation then raise exception 'VALIDATION_FAILED: content format';
end;
$$;
create function private.validate_listing_terms(p_terms jsonb) returns void
language plpgsql set search_path = '' as $$
declare k text;
begin
  if jsonb_typeof(p_terms)<>'object' or p_terms is null or exists(select 1 from jsonb_object_keys(p_terms) x where x not in ('rent_minor','maintenance_minor','deposit_minor','brokerage_minor','currency','maintenance_included','available')) then raise exception 'VALIDATION_FAILED: terms'; end if;
  foreach k in array array['rent_minor','maintenance_minor','deposit_minor','brokerage_minor'] loop
    if not (p_terms->>k ~ '^[0-9]{1,12}$') is true then raise exception 'VALIDATION_FAILED: amount'; end if;
  end loop;
  if p_terms->>'currency' is distinct from 'INR' or jsonb_typeof(p_terms->'maintenance_included') is distinct from 'boolean' or jsonb_typeof(p_terms->'available') is distinct from 'boolean' then raise exception 'VALIDATION_FAILED: terms'; end if;
end;
$$;

create function private.create_listing(p_content jsonb,p_terms jsonb,p_private_unit text,p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid:=private.require_verified_account(); l uuid; v jsonb; r jsonb; payload jsonb:=jsonb_build_array(p_content,p_terms,p_private_unit);
begin
  r:=private.listing_replay(a,'create_listing',p_key,payload); if r is not null then return r; end if;
  perform private.reconcile_listing_quota(a);
  if (select count(*) from private.listings where owner_id=a and archived_at is null)>=private.listing_capacity(a) then raise exception 'QUOTA_EXCEEDED'; end if;
  v:=private.validate_listing_content(p_content); perform private.validate_listing_terms(p_terms);
  if not (length(trim(p_private_unit)) between 1 and 120) is true then raise exception 'VALIDATION_FAILED: private unit'; end if;
  insert into private.listings(owner_id,terms,private_unit) values(a,p_terms,p_private_unit) returning id into l;
  insert into private.listing_revisions(listing_id,revision,content) values(l,1,v);
  return private.commit_listing_command(a,'create_listing',p_key,payload,private.listing_result(l),l);
end;
$$;
create function private.require_listing_owner(p_actor uuid,p_id uuid) returns private.listings
language plpgsql security definer set search_path = '' as $$
declare l private.listings;
begin
  select * into l from private.listings where id=p_id and owner_id=p_actor;
  if not found then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
  return l;
end;
$$;
create function private.save_listing_revision(p_listing_id uuid,p_content jsonb,p_expected_version integer,p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid:=private.require_verified_account(); l private.listings; r jsonb; v jsonb; payload jsonb:=jsonb_build_array(p_listing_id,p_content,p_expected_version);
begin
  l:=private.require_listing_owner(a,p_listing_id);
  r:=private.listing_replay(a,'save_listing_revision',p_key,payload); if r is not null then return r; end if;
  perform 1 from private.accounts where id=a for update;
  select * into l from private.listings where id=p_listing_id for update;
  if l.version<>p_expected_version then raise exception 'STALE_VERSION'; end if;
  if l.archived_at is not null then raise exception 'INVALID_TRANSITION'; end if;
  v:=private.validate_listing_content(p_content,false,p_listing_id);
  insert into private.listing_revisions(listing_id,revision,content) values(l.id,l.proposed_revision+1,v);
  update private.listings set proposed_revision=proposed_revision+1,version=version+1 where id=l.id;
  return private.commit_listing_command(a,'save_listing_revision',p_key,payload,private.listing_result(l.id),l.id);
end;
$$;
create function private.can_submit_listing(p_actor uuid,p_listing uuid,p_revision integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from private.listings l join private.listing_revisions r on r.listing_id=l.id and r.revision=l.proposed_revision where l.id=p_listing and l.owner_id=p_actor and l.proposed_revision=p_revision and l.archived_at is null and r.status='draft');
$$;
create function private.submit_listing_revision(p_listing_id uuid,p_revision integer,p_expected_version integer,p_proof_id uuid,p_authority_declared boolean,p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid:=private.require_verified_account(); l private.listings; r jsonb; payload jsonb:=jsonb_build_array(p_listing_id,p_revision,p_expected_version,p_proof_id,p_authority_declared);
begin
  l:=private.require_listing_owner(a,p_listing_id);
  r:=private.listing_replay(a,'submit_listing_revision',p_key,payload); if r is not null then return r; end if;
  perform 1 from private.accounts where id=a for update;
  select * into l from private.listings where id=p_listing_id for update;
  if l.version<>p_expected_version or l.proposed_revision<>p_revision then raise exception 'STALE_VERSION'; end if;
  if not private.can_submit_listing(a,l.id,p_revision) then raise exception 'INVALID_TRANSITION'; end if;
  if p_authority_declared is not true then raise exception 'VALIDATION_FAILED: authority declaration'; end if;
  perform private.validate_listing_content(content,true,l.id) from private.listing_revisions where listing_id=l.id and revision=p_revision;
  perform private.consume_action_proof(p_proof_id,a,'submit_listing_revision',l.id,p_revision);
  update private.listing_revisions set status='submitted',authority_declared_at=now(),submitted_at=now() where listing_id=l.id and revision=p_revision;
  update private.listings set version=version+1 where id=l.id;
  return private.commit_listing_command(a,'submit_listing_revision',p_key,payload,private.listing_result(l.id),l.id);
end;
$$;
create function private.review_listing_revision(p_listing_id uuid,p_revision integer,p_expected_version integer,p_decision text,p_reason text,p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid:=private.require_verified_account(); l private.listings; v private.listing_revisions; r jsonb; payload jsonb:=jsonb_build_array(p_listing_id,p_revision,p_expected_version,p_decision,p_reason);
begin
  select * into l from private.listings where id=p_listing_id;
  select * into v from private.listing_revisions where listing_id=p_listing_id and revision=p_revision;
  if l.id is null or v.listing_id is null or not private.review_scope(a,v.content->>'pin') then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
  r:=private.listing_replay(a,'review_listing_revision',p_key,payload); if r is not null then return r; end if;
  perform 1 from private.accounts where id=l.owner_id for update;
  select * into l from private.listings where id=p_listing_id for update;
  select * into v from private.listing_revisions where listing_id=p_listing_id and revision=p_revision;
  if not private.review_scope(a,v.content->>'pin') then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
  if l.version<>p_expected_version or l.proposed_revision<>p_revision then raise exception 'STALE_VERSION'; end if;
  if v.status<>'submitted' or l.archived_at is not null then raise exception 'INVALID_TRANSITION'; end if;
  if not (p_decision in ('approved','rejected')) is true or (p_decision='rejected' and coalesce(length(trim(p_reason)),0)=0) or length(p_reason)>1000 then raise exception 'VALIDATION_FAILED: review decision'; end if;
  if p_decision='approved' then perform private.validate_listing_content(v.content,true,l.id); end if;
  insert into private.listing_review_decisions(listing_id,revision,reviewer_id,decision,reason) values(l.id,p_revision,a,p_decision,p_reason);
  update private.listing_revisions set status=p_decision where listing_id=l.id and revision=p_revision;
  update private.listings set approved_revision=case when p_decision='approved' then p_revision else approved_revision end,
    reconfirmed_at=case when p_decision='approved' and approved_revision is null then now() else reconfirmed_at end,version=version+1 where id=l.id;
  return private.commit_listing_command(a,'review_listing_revision',p_key,payload,private.listing_result(l.id),l.id);
end;
$$;
create function private.update_listing_terms(p_listing_id uuid,p_terms jsonb,p_expected_terms_version integer,p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid:=private.require_verified_account(); l private.listings; r jsonb; payload jsonb:=jsonb_build_array(p_listing_id,p_terms,p_expected_terms_version);
begin
  l:=private.require_listing_owner(a,p_listing_id);
  r:=private.listing_replay(a,'update_listing_terms',p_key,payload); if r is not null then return r; end if;
  perform 1 from private.accounts where id=a for update;
  select * into l from private.listings where id=p_listing_id for update;
  if l.terms_version<>p_expected_terms_version then raise exception 'STALE_VERSION'; end if;
  perform private.validate_listing_terms(p_terms);
  update private.listings set terms=p_terms,terms_version=terms_version+1 where id=l.id;
  return private.commit_listing_command(a,'update_listing_terms',p_key,payload,private.listing_result(l.id),l.id);
end;
$$;
create function private.set_listing_state(p_listing_id uuid,p_state text,p_expected_version integer,p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid:=private.require_verified_account(); l private.listings; r jsonb; payload jsonb:=jsonb_build_array(p_listing_id,p_state,p_expected_version);
begin
  l:=private.require_listing_owner(a,p_listing_id);
  r:=private.listing_replay(a,'set_listing_state',p_key,payload); if r is not null then return r; end if;
  perform private.reconcile_listing_quota(a);
  select * into l from private.listings where id=p_listing_id for update;
  if l.version<>p_expected_version then raise exception 'STALE_VERSION'; end if;
  if not (p_state in ('paused','enabled','archived','restored')) is true then raise exception 'VALIDATION_FAILED: state'; end if;
  if p_state='restored' then
    if l.archived_at is null then raise exception 'INVALID_TRANSITION'; end if;
    if (select count(*) from private.listings where owner_id=a and archived_at is null)>=private.listing_capacity(a) then raise exception 'QUOTA_EXCEEDED'; end if;
  elsif l.archived_at is not null then raise exception 'INVALID_TRANSITION'; end if;
  update private.listings set archived_at=case when p_state='archived' then now() else null end,
    archive_reason=case when p_state='archived' then 'owner' else null end,
    publication_enabled=case when p_state='paused' then false when p_state='enabled' then true else publication_enabled end,version=version+1 where id=l.id;
  return private.commit_listing_command(a,'set_listing_state',p_key,payload,private.listing_result(l.id),l.id);
end;
$$;
create function private.reconfirm_listing(p_listing_id uuid,p_expected_version integer,p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid:=private.require_verified_account(); l private.listings; r jsonb; payload jsonb:=jsonb_build_array(p_listing_id,p_expected_version);
begin
  l:=private.require_listing_owner(a,p_listing_id);
  r:=private.listing_replay(a,'reconfirm_listing',p_key,payload); if r is not null then return r; end if;
  perform 1 from private.accounts where id=a for update;
  select * into l from private.listings where id=p_listing_id for update;
  if l.version<>p_expected_version then raise exception 'STALE_VERSION'; end if;
  update private.listings set reconfirmed_at=now(),version=version+1 where id=l.id;
  return private.commit_listing_command(a,'reconfirm_listing',p_key,payload,private.listing_result(l.id),l.id);
end;
$$;
