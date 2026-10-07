create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.accounts (
  id uuid primary key,
  status text not null default 'active' check (status in ('active','suspended')),
  phone_e164 text unique check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  phone_verified_at timestamptz,
  passkey_enrolled_at timestamptz,
  created_at timestamptz not null default now()
);
create table private.setup_account_usage (
  account_id uuid not null references private.accounts(id),
  day date not null,
  used integer not null check (used between 0 and 3),
  primary key(account_id,day)
);
create table private.setup_phone_usage (
  phone_digest text not null,
  day date not null,
  used integer not null check (used between 0 and 3),
  primary key(phone_digest,day)
);
create table private.setup_intents (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.accounts(id),
  session_id uuid not null,
  purpose text not null check (purpose in ('signup','new_device')),
  idempotency_key uuid not null,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  phone_digest text not null,
  day date not null,
  state text not null default 'reserved' check (state in ('reserved','unknown','accepted','failed','verified')),
  hook_event text unique,
  provider_ref text,
  verify_attempts integer not null default 0 check (verify_attempts between 0 and 5),
  expires_at timestamptz not null default now()+interval '5 minutes',
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique(account_id,purpose,idempotency_key)
);
create table private.passkey_intents (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.accounts(id),
  session_id uuid not null,
  kind text not null check (kind in ('enroll','action')),
  action text,
  listing_id uuid,
  revision integer,
  challenge_id uuid not null unique,
  challenge text not null,
  response_hash text,
  state text not null default 'pending' check (state in ('pending','verifying','verified')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check ((kind='enroll' and action is null and listing_id is null and revision is null) or (kind='action' and action='submit_listing_revision' and listing_id is not null and revision>0))
);
create table private.passkey_credentials (
  credential_id text primary key,
  account_id uuid not null references private.accounts(id),
  auth_passkey_id uuid not null unique,
  public_key text not null,
  counter bigint not null check(counter>=0),
  created_at timestamptz not null default now()
);
create table private.action_proofs (
  id uuid primary key references private.passkey_intents(id),
  account_id uuid not null references private.accounts(id),
  session_id uuid not null,
  operation text not null,
  listing_id uuid not null,
  revision integer not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table private.auth_audit (id bigint generated always as identity primary key,account_id uuid not null,session_id uuid not null,operation text not null,intent_id uuid,created_at timestamptz not null default now());
alter table private.auth_audit enable row level security;
alter table private.accounts enable row level security;
alter table private.setup_account_usage enable row level security;
alter table private.setup_phone_usage enable row level security;
alter table private.setup_intents enable row level security;
alter table private.passkey_intents enable row level security;
alter table private.passkey_credentials enable row level security;
alter table private.action_proofs enable row level security;

create function private.assert_live_actor(p_actor uuid,p_session uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_actor is null or p_session is null or not exists (
    select 1 from auth.users u join auth.sessions s on s.user_id=u.id
    where u.id=p_actor and s.id=p_session and not coalesce(u.is_anonymous,false)
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
      and (s.not_after is null or s.not_after>now())
  ) then raise exception 'AUTH_REQUIRED'; end if;
  if exists(select 1 from private.accounts where id=p_actor and status<>'active') then raise exception 'AUTH_REQUIRED'; end if;
end $$;

create function private.assert_provider_account(p_actor uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from auth.identities where user_id=p_actor and provider in ('google','apple')) then raise exception 'AUTH_REQUIRED'; end if;
end $$;

create function private.require_verified_account() returns uuid
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_session uuid:=(auth.jwt()->>'session_id')::uuid;
begin
  perform private.assert_live_actor(v_actor,v_session);
  perform private.assert_provider_account(v_actor);
  if not exists(select 1 from private.accounts a join auth.users u on u.id=a.id
      where a.id=v_actor and a.status='active' and a.phone_verified_at is not null
      and a.passkey_enrolled_at is not null and u.phone_confirmed_at is not null
      and '+'||ltrim(u.phone,'+')=a.phone_e164) then raise exception 'SETUP_REQUIRED'; end if;
  return v_actor;
end $$;

create function private.account_phone(p_actor uuid) returns text
language sql security definer set search_path='' as $$
  select a.phone_e164 from private.accounts a join auth.users u on u.id=a.id
  where a.id=p_actor and a.status='active' and a.phone_verified_at is not null
    and u.phone_confirmed_at is not null and '+'||ltrim(u.phone,'+')=a.phone_e164
    and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
$$;

create function private.consume_action_proof(p_proof_id uuid,p_actor uuid,p_operation text,p_listing uuid,p_revision integer) returns void
language plpgsql security definer set search_path='' as $$
declare v_proof private.action_proofs;
begin
  if private.require_verified_account()<>p_actor then raise exception 'PROOF_MISMATCH'; end if;
  select * into v_proof from private.action_proofs where id=p_proof_id for update;
  if not found then raise exception 'PROOF_REQUIRED'; end if;
  if v_proof.consumed_at is not null then raise exception 'PROOF_REQUIRED'; end if;
  if v_proof.expires_at<=now() then raise exception 'PROOF_EXPIRED'; end if;
  if v_proof.account_id<>p_actor or v_proof.session_id<>(auth.jwt()->>'session_id')::uuid
     or v_proof.operation<>p_operation or v_proof.listing_id<>p_listing or v_proof.revision<>p_revision then raise exception 'PROOF_MISMATCH'; end if;
  update private.action_proofs set consumed_at=now() where id=p_proof_id;
end $$;

create function public.eml_auth_command(p_command text,p_actor uuid,p_session uuid,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_account private.accounts;
  v_setup private.setup_intents;
  v_intent private.passkey_intents;
  v_credential private.passkey_credentials;
  v_day date:=(now() at time zone 'Asia/Kolkata')::date;
  v_account_used integer;
  v_phone_used integer;
  v_id uuid;
  v_state text;
  v_proof private.action_proofs;
begin
  perform private.assert_live_actor(p_actor,p_session);
  perform private.assert_provider_account(p_actor);
  insert into private.accounts(id) values(p_actor) on conflict do nothing;
  select * into v_account from private.accounts where id=p_actor;
  if p_command not in ('session','setup_read','passkey_read','passkey_credential') then
    insert into private.auth_audit(account_id,session_id,operation,intent_id) values(p_actor,p_session,p_command,(p_payload->>'intent_id')::uuid);
  end if;
  if p_command='session' then
    return jsonb_build_object('account_id',p_actor,'phone_verified',v_account.phone_verified_at is not null and private.account_phone(p_actor) is not null,'passkey_enrolled',v_account.passkey_enrolled_at is not null,'setup_complete',v_account.phone_verified_at is not null and v_account.passkey_enrolled_at is not null and private.account_phone(p_actor) is not null);
  elsif p_command='setup_reserve' then
    perform 1 from private.accounts where id=p_actor for update;
    select * into v_setup from private.setup_intents where account_id=p_actor and purpose=p_payload->>'purpose' and idempotency_key=(p_payload->>'idempotency_key')::uuid for update;
    if found then
      if v_setup.phone_e164<>p_payload->>'phone' or v_setup.phone_digest<>p_payload->>'phone_digest' then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
      return to_jsonb(v_setup)||jsonb_build_object('is_new',false);
    end if;
    if exists(select 1 from private.setup_intents where account_id=p_actor and phone_e164=p_payload->>'phone' and state in ('reserved','unknown') and expires_at>now()) then raise exception 'DELIVERY_UNKNOWN'; end if;
    if p_payload->>'phone' !~ '^\+[1-9][0-9]{7,14}$' or p_payload->>'phone_digest' !~ '^[a-f0-9]{64}$' then raise exception 'VALIDATION_FAILED'; end if;
    if exists(select 1 from private.accounts where phone_e164=p_payload->>'phone' and id<>p_actor) then raise exception 'SETUP_REQUIRED'; end if;
    insert into private.setup_account_usage values(p_actor,v_day,0) on conflict do nothing;
    select used into v_account_used from private.setup_account_usage where account_id=p_actor and day=v_day for update;
    insert into private.setup_phone_usage values(p_payload->>'phone_digest',v_day,0) on conflict do nothing;
    select used into v_phone_used from private.setup_phone_usage where phone_digest=p_payload->>'phone_digest' and day=v_day for update;
    if v_account_used>=3 or v_phone_used>=3 then raise exception 'OTP_BUDGET_EXCEEDED'; end if;
    update private.setup_account_usage set used=used+1 where account_id=p_actor and day=v_day;
    update private.setup_phone_usage set used=used+1 where phone_digest=p_payload->>'phone_digest' and day=v_day;
    insert into private.setup_intents(account_id,session_id,purpose,idempotency_key,phone_e164,phone_digest,day)
      values(p_actor,p_session,p_payload->>'purpose',(p_payload->>'idempotency_key')::uuid,p_payload->>'phone',p_payload->>'phone_digest',v_day) returning * into v_setup;
    return to_jsonb(v_setup)||jsonb_build_object('is_new',true,'remaining',2-v_account_used,'reset_at',(v_day+1)::timestamp at time zone 'Asia/Kolkata');
  elsif p_command in ('setup_read','setup_claim','setup_outcome','setup_verify_claim','setup_complete') then
    select * into v_setup from private.setup_intents where id=(p_payload->>'intent_id')::uuid and account_id=p_actor and session_id=p_session for update;
    if not found then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
    if p_command='setup_claim' then
      if v_setup.phone_digest<>p_payload->>'phone_digest' or v_setup.expires_at<=now() then raise exception 'PROOF_MISMATCH'; end if;
      if v_setup.state<>'reserved' then
        if v_setup.hook_event=p_payload->>'hook_event' and v_setup.state='accepted' then return jsonb_build_object('send',false,'state','accepted'); end if;
        raise exception 'DELIVERY_UNKNOWN';
      end if;
      update private.setup_intents set state='unknown',hook_event=p_payload->>'hook_event' where id=v_setup.id;
      return jsonb_build_object('send',true,'phone',v_setup.phone_e164);
    elsif p_command='setup_outcome' then
      v_state:=p_payload->>'state';
      if v_state not in ('accepted','failed','unknown') then raise exception 'VALIDATION_FAILED'; end if;
      if v_setup.state in ('reserved','unknown') then
        update private.setup_intents set state=v_state,provider_ref=p_payload->>'provider_ref' where id=v_setup.id;
      end if;
    elsif p_command='setup_verify_claim' then
      if v_setup.expires_at<=now() or v_setup.state<>'accepted' or v_setup.verify_attempts>=5 then raise exception 'SETUP_REQUIRED'; end if;
      update private.setup_intents set verify_attempts=verify_attempts+1 where id=v_setup.id;
    elsif p_command='setup_complete' then
      if v_setup.expires_at<=now() or v_setup.state<>'accepted' or v_setup.verify_attempts=0 then raise exception 'SETUP_REQUIRED'; end if;
      if not exists(select 1 from auth.users where id=p_actor and phone_confirmed_at is not null and '+'||ltrim(phone,'+')=v_setup.phone_e164) then raise exception 'SETUP_REQUIRED'; end if;
      if exists(select 1 from private.accounts where phone_e164=v_setup.phone_e164 and id<>p_actor) then raise exception 'SETUP_REQUIRED'; end if;
      update private.accounts set phone_e164=v_setup.phone_e164,phone_verified_at=now() where id=p_actor;
      update private.setup_intents set state='verified',verified_at=now() where id=v_setup.id;
    end if;
    select * into v_setup from private.setup_intents where id=v_setup.id;
    return to_jsonb(v_setup);
  elsif p_command='passkey_begin' then
    if private.account_phone(p_actor) is null then raise exception 'SETUP_REQUIRED'; end if;
    if p_payload->>'kind'='enroll' and not exists(select 1 from private.setup_intents where account_id=p_actor and session_id=p_session and state='verified' and verified_at>now()-interval '10 minutes') then raise exception 'SETUP_REQUIRED'; end if;
    if p_payload->>'kind'='action' and v_account.passkey_enrolled_at is null then raise exception 'SETUP_REQUIRED'; end if;
    insert into private.passkey_intents(account_id,session_id,kind,action,listing_id,revision,challenge_id,challenge,expires_at)
      values(p_actor,p_session,p_payload->>'kind',p_payload->>'action',(p_payload->>'listing_id')::uuid,(p_payload->>'revision')::integer,(p_payload->>'challenge_id')::uuid,p_payload->>'challenge',least((p_payload->>'expires_at')::timestamptz,now()+interval '3 minutes')) returning * into v_intent;
    return to_jsonb(v_intent);
  elsif p_command in ('passkey_read','passkey_claim','passkey_credential','passkey_complete') then
    if private.account_phone(p_actor) is null then raise exception 'SETUP_REQUIRED'; end if;
    select * into v_intent from private.passkey_intents where id=(p_payload->>'intent_id')::uuid and account_id=p_actor and session_id=p_session for update;
    if not found then raise exception 'FORBIDDEN_OR_NOT_FOUND'; end if;
    if v_intent.expires_at<=now() then raise exception 'PROOF_EXPIRED'; end if;
    if p_command='passkey_claim' then
      if v_intent.response_hash is not null and v_intent.response_hash<>p_payload->>'response_hash' then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
      if v_intent.state='verified' then
        select * into v_proof from private.action_proofs where id=v_intent.id;
        return to_jsonb(v_intent)||jsonb_build_object('proof',to_jsonb(v_proof));
      end if;
      if v_intent.state<>'pending' then raise exception 'PROOF_REQUIRED'; end if;
      update private.passkey_intents set state='verifying',response_hash=p_payload->>'response_hash' where id=v_intent.id;
    elsif p_command='passkey_credential' then
      select * into v_credential from private.passkey_credentials where credential_id=p_payload->>'credential_id' and account_id=p_actor;
      if not found then raise exception 'PROOF_REQUIRED'; end if;
      return to_jsonb(v_credential);
    elsif p_command='passkey_complete' then
      if v_intent.state<>'verifying' then raise exception 'PROOF_REQUIRED'; end if;
      if v_intent.kind='enroll' then
        if not exists(select 1 from private.setup_intents where account_id=p_actor and session_id=p_session and state='verified' and verified_at>now()-interval '10 minutes') then raise exception 'SETUP_REQUIRED'; end if;
        insert into private.passkey_credentials(credential_id,account_id,auth_passkey_id,public_key,counter)
          values(p_payload->>'credential_id',p_actor,(p_payload->>'auth_passkey_id')::uuid,p_payload->>'public_key',(p_payload->>'counter')::bigint);
        update private.accounts set passkey_enrolled_at=now() where id=p_actor;
      else
        update private.passkey_credentials set counter=(p_payload->>'new_counter')::bigint where account_id=p_actor and credential_id=p_payload->>'credential_id' and counter=(p_payload->>'old_counter')::bigint;
        if not found then raise exception 'PROOF_REQUIRED'; end if;
        insert into private.action_proofs(id,account_id,session_id,operation,listing_id,revision,expires_at)
          values(v_intent.id,p_actor,p_session,v_intent.action,v_intent.listing_id,v_intent.revision,least(v_intent.expires_at,now()+interval '2 minutes'));
      end if;
      update private.passkey_intents set state='verified' where id=v_intent.id;
    end if;
    select * into v_intent from private.passkey_intents where id=v_intent.id;
    select * into v_proof from private.action_proofs where id=v_intent.id;
    return to_jsonb(v_intent)||jsonb_build_object('proof',to_jsonb(v_proof));
  end if;
  raise exception 'VALIDATION_FAILED';
end $$;

revoke all on all tables in schema private from public,anon,authenticated;
revoke all on all functions in schema private from public,anon,authenticated;
revoke all on function public.eml_auth_command(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.eml_auth_command(text,uuid,uuid,jsonb) to service_role;
