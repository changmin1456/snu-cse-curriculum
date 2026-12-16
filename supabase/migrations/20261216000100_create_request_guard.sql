-- 크롤링 방지용 요청 기록. IP는 서버에서 해시로 바꿔 보낸다.
create table public.request_counts (
  ip_hash text not null,
  group_name text not null,
  window_seconds integer not null,
  window_start timestamptz not null,
  request_count integer not null default 1,
  primary key (ip_hash, group_name, window_seconds, window_start)
);

create index request_counts_window_start on public.request_counts (window_start);

create table public.blocked_visitors (
  visitor_hash text primary key,
  blocked_until timestamptz not null
);

-- 정책을 만들지 않아 브라우저에서는 읽거나 쓸 수 없다. 서버의 비밀 키만 사용한다.
alter table public.request_counts enable row level security;
alter table public.blocked_visitors enable row level security;

revoke all on public.request_counts, public.blocked_visitors from anon, authenticated;
grant select, insert, update, delete
  on public.request_counts, public.blocked_visitors to service_role;


create function public.count_request(p_ip_hash text, p_group text, p_seconds integer)
returns integer
language sql
set search_path = ''
as $$
  insert into public.request_counts (ip_hash, group_name, window_seconds, window_start)
  values (
    p_ip_hash,
    p_group,
    p_seconds,
    to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds)
  )
  on conflict (ip_hash, group_name, window_seconds, window_start)
  do update set request_count = public.request_counts.request_count + 1
  returning request_count;
$$;


create function public.check_request(
  p_visitor_hash text,
  p_ip_hash text,
  p_group text,
  p_minute_limit integer,
  p_day_limit integer
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  minute_count integer;
  day_count integer;
begin
  if exists (
    select 1 from public.blocked_visitors
    where visitor_hash = p_visitor_hash and blocked_until > now()
  ) then
    return 'blocked';
  end if;

  minute_count := public.count_request(p_ip_hash, p_group, 60);
  day_count := public.count_request(p_ip_hash, p_group, 86400);

  -- 그날 처음 온 방문자가 있을 때 지난 기록을 치운다.
  if day_count = 1 then
    delete from public.request_counts where window_start < now() - interval '2 days';
    delete from public.blocked_visitors where blocked_until < now();
  end if;

  if minute_count > p_minute_limit or day_count > p_day_limit then
    return 'limited';
  end if;

  return 'ok';
end;
$$;


create function public.block_visitor(p_visitor_hash text, p_seconds integer)
returns void
language sql
set search_path = ''
as $$
  insert into public.blocked_visitors (visitor_hash, blocked_until)
  values (p_visitor_hash, now() + make_interval(secs => p_seconds))
  on conflict (visitor_hash) do update set blocked_until = excluded.blocked_until;
$$;


revoke execute on function
  public.count_request(text, text, integer),
  public.check_request(text, text, text, integer, integer),
  public.block_visitor(text, integer)
from public, anon, authenticated;

grant execute on function
  public.count_request(text, text, integer),
  public.check_request(text, text, text, integer, integer),
  public.block_visitor(text, integer)
to service_role;
