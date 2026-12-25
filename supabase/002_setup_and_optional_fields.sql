alter table public.trades
  add column setup text,
  add column setup_note text,
  add column kept_stop boolean,
  alter column entry_type drop not null,
  alter column emotion_before drop not null;
