-- Paste into Supabase > SQL Editor > Run. Run it once.

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),

  -- the plan, filled in when I log the trade
  symbol text not null default 'XAUUSD',
  direction text not null check (direction in ('long', 'short')),
  opened_at timestamptz not null default now(),
  session text not null check (session in ('asia', 'london', 'new_york')),
  entry numeric(10, 3) not null check (entry > 0),
  stop_loss numeric(10, 3) not null check (stop_loss > 0),
  take_profit numeric(10, 3) not null check (take_profit > 0),
  lot numeric(6, 2) not null check (lot > 0),
  entry_type text not null,
  emotion_before text not null,
  broken_rules text[] not null default '{}',
  is_valid boolean generated always as (cardinality(broken_rules) = 0) stored,
  tilt_reason text,
  notes text,
  screenshot_path text,

  -- the result, filled in when I close it
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  exit_price numeric(10, 3) check (exit_price > 0),
  result text check (result in ('tp', 'sl', 'breakeven', 'manual')),
  partial_taken boolean not null default false,
  partial_price numeric(10, 3) check (partial_price > 0),
  result_pips numeric(10, 2),
  result_r numeric(8, 2),
  pnl_usd numeric(12, 2),
  grade text check (grade in ('A', 'B', 'C', 'D')),
  emotion_after text,
  lesson text,

  -- SL and TP must be on the correct sides of entry (catches AI misreads too)
  constraint levels_make_sense check (
    (direction = 'long' and stop_loss < entry and take_profit > entry) or
    (direction = 'short' and stop_loss > entry and take_profit < entry)
  ),

  constraint partial_has_price check (not partial_taken or partial_price is not null),

  -- a closed trade can't be half filled in
  constraint closed_is_complete check (
    status = 'open' or (
      closed_at is not null and exit_price is not null and result is not null and
      result_pips is not null and result_r is not null and pnl_usd is not null and
      grade is not null
    )
  )
);

create index trades_opened_at_idx on public.trades (opened_at desc);

-- RLS on with no policies = the public API key can read and write nothing.
alter table public.trades enable row level security;
revoke all on public.trades from anon, authenticated;

-- New Supabase projects don't expose tables automatically.
-- Only the server's secret key (service_role) gets access.
grant select, insert, update, delete on public.trades to service_role;

-- Private bucket for screenshots, 5 MB max, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']);
