-- Chạy 1 lần trong Supabase SQL Editor:
-- https://supabase.com/dashboard/project/yzicykmgyconiqerveeu/sql/new

create extension if not exists pgcrypto;

create table if not exists public.christmas_spins (
  id uuid primary key default gen_random_uuid(),
  ip_address text not null unique,
  prize_id text not null,
  prize_label text not null,
  player_name text,
  claimed_at timestamptz,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table public.christmas_spins enable row level security;
revoke all on table public.christmas_spins from anon, authenticated;

-- Lấy IP thật của người gửi request từ header của Supabase PostgREST (chống giả mạo từ client)
create or replace function public.get_request_ip()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_headers jsonb;
  v_raw text;
begin
  v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;

  v_raw := coalesce(
    nullif(trim(v_headers->>'cf-connecting-ip'), ''),
    nullif(trim(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1)), ''),
    nullif(trim(v_headers->>'x-real-ip'), '')
  );

  if v_raw is null or v_raw = '' then
    return 'unknown';
  end if;

  return left(v_raw, 100);
end;
$$;

revoke all on function public.get_request_ip() from public;

-- 1. Kiểm tra IP hiện tại đã quay / đã nhận quà chưa
create or replace function public.get_spin_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ip text;
  v_row public.christmas_spins%rowtype;
begin
  v_ip := public.get_request_ip();

  select * into v_row
  from public.christmas_spins
  where ip_address = v_ip;

  if not found then
    return jsonb_build_object('has_spun', false);
  end if;

  return jsonb_build_object(
    'has_spun', true,
    'prize_id', v_row.prize_id,
    'prize_label', v_row.prize_label,
    'player_name', v_row.player_name,
    'is_claimed', (v_row.claimed_at is not null),
    'claimed_at', v_row.claimed_at
  );
end;
$$;

-- 2. Quay đúng 1 lần duy nhất cho mỗi IP (random phía server, chống race condition)
create or replace function public.spin_wheel()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text;
  v_ua text;
  v_headers jsonb;
  v_row public.christmas_spins%rowtype;
  v_inserted_id uuid;
  v_idx int;
  v_prize_id text;
  v_prize_label text;
begin
  v_ip := public.get_request_ip();

  select * into v_row
  from public.christmas_spins
  where ip_address = v_ip;

  if found then
    return jsonb_build_object(
      'already_spun', true,
      'prize_id', v_row.prize_id,
      'prize_label', v_row.prize_label,
      'player_name', v_row.player_name,
      'is_claimed', (v_row.claimed_at is not null),
      'claimed_at', v_row.claimed_at
    );
  end if;

  v_idx := floor(random() * 6)::int + 1;
  case v_idx
    when 1 then v_prize_id := 'cake'; v_prize_label := 'Bánh';
    when 2 then v_prize_id := 'candy'; v_prize_label := 'Kẹo';
    when 3 then v_prize_id := 'milk'; v_prize_label := 'Sữa';
    when 4 then v_prize_id := 'soda'; v_prize_label := 'Nước ngọt';
    when 5 then v_prize_id := 'keychain'; v_prize_label := 'Móc khóa';
    else v_prize_id := 'hug'; v_prize_label := '1 cái ôm';
  end case;

  v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_ua := left(coalesce(v_headers->>'user-agent', ''), 240);

  insert into public.christmas_spins (ip_address, prize_id, prize_label, user_agent)
  values (v_ip, v_prize_id, v_prize_label, v_ua)
  on conflict (ip_address) do nothing
  returning id into v_inserted_id;

  select * into v_row
  from public.christmas_spins
  where ip_address = v_ip;

  return jsonb_build_object(
    'already_spun', (v_inserted_id is null),
    'prize_id', v_row.prize_id,
    'prize_label', v_row.prize_label,
    'player_name', v_row.player_name,
    'is_claimed', (v_row.claimed_at is not null),
    'claimed_at', v_row.claimed_at
  );
end;
$$;

-- 3. Bắt buộc ghi tên để xác nhận nhận quà (lưu 1 lần cho mỗi IP)
create or replace function public.claim_spin_prize(p_player_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text;
  v_name text;
  v_row public.christmas_spins%rowtype;
begin
  v_name := left(trim(coalesce(p_player_name, '')), 40);
  if v_name = '' then
    raise exception 'NAME_REQUIRED: Vui lòng nhập tên của bạn để nhận quà.';
  end if;

  v_ip := public.get_request_ip();

  select * into v_row
  from public.christmas_spins
  where ip_address = v_ip;

  if not found then
    raise exception 'SPIN_NOT_FOUND: Chưa tìm thấy lượt quay của IP này.';
  end if;

  if v_row.claimed_at is not null then
    return jsonb_build_object(
      'already_claimed', true,
      'is_claimed', true,
      'prize_id', v_row.prize_id,
      'prize_label', v_row.prize_label,
      'player_name', v_row.player_name,
      'claimed_at', v_row.claimed_at
    );
  end if;

  update public.christmas_spins
  set player_name = v_name,
      claimed_at = now()
  where ip_address = v_ip
  returning * into v_row;

  return jsonb_build_object(
    'already_claimed', false,
    'is_claimed', true,
    'prize_id', v_row.prize_id,
    'prize_label', v_row.prize_label,
    'player_name', v_row.player_name,
    'claimed_at', v_row.claimed_at
  );
end;
$$;

grant execute on function public.get_spin_status() to anon, authenticated;
grant execute on function public.spin_wheel() to anon, authenticated;
grant execute on function public.claim_spin_prize(text) to anon, authenticated;

-- Làm mới schema cache của PostgREST để gọi RPC ngay lập tức
notify pgrst, 'reload schema';
