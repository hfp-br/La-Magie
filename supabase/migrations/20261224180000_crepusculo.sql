-- Crepúsculo (Projeto Players): evento global que o Mestre inicia e encerra.
--   crepusculo_estado: uma linha só, pública (as fichas consultam se há evento).
--     Não guarda CD nem quem está em cada frente.
--   crepusculo_tropa: bônus individuais e frente de cada personagem. Só o Mestre.
--   crepusculo_ajudas: jogador que abre mão da ação para dar vantagem a uma frente.
-- Tabelas novas; nada nas fichas é alterado. Usa eh_mestre e maestria_e_dono.

create table public.crepusculo_estado (
  id boolean primary key default true check (id),
  ativo boolean not null default false,
  evento uuid not null default gen_random_uuid(),
  rodada integer not null default 1 check (rodada between 1 and 9999),
  -- 0 = Estável, 1 = Danificado, 2 = Destruído
  setores jsonb not null default '{"canhoes":0,"leme":0,"casco":0,"mastro":0}'::jsonb
    check (jsonb_typeof(setores) = 'object' and pg_column_size(setores) <= 2000),
  -- resultado das frentes nesta rodada: { "ataque": { "ok": true, "total": 17 }, ... }
  resultado jsonb not null default '{}'::jsonb
    check (jsonb_typeof(resultado) = 'object' and pg_column_size(resultado) <= 4000),
  atualizado_em timestamptz not null default now()
);
insert into public.crepusculo_estado (id) values (true);

create table public.crepusculo_tropa (
  alvo_tipo text not null check (alvo_tipo in ('jogador', 'npc')),
  alvo_id text not null check (char_length(alvo_id) between 1 and 100),
  nome text not null default '' check (char_length(nome) <= 120),
  ataque integer not null default 0 check (ataque between -999 and 999),
  defesa integer not null default 0 check (defesa between -999 and 999),
  reparos integer not null default 0 check (reparos between -999 and 999),
  frente text check (frente in ('ataque', 'defesa', 'reparos')),
  primary key (alvo_tipo, alvo_id)
);

create table public.crepusculo_ajudas (
  evento uuid not null,
  rodada integer not null,
  ficha_id text not null references public.fichas (id) on delete cascade,
  nome text not null default '' check (char_length(nome) <= 120),
  frente text not null check (frente in ('ataque', 'defesa', 'reparos')),
  primary key (evento, rodada, ficha_id)
);

alter table public.crepusculo_estado enable row level security;
alter table public.crepusculo_tropa enable row level security;
alter table public.crepusculo_ajudas enable row level security;
revoke all on public.crepusculo_estado, public.crepusculo_tropa, public.crepusculo_ajudas from anon, authenticated;
grant select on public.crepusculo_estado to anon, authenticated;
grant update on public.crepusculo_estado to authenticated;
grant select, insert, update, delete on public.crepusculo_tropa, public.crepusculo_ajudas to authenticated;

create policy crepusculo_estado_ler on public.crepusculo_estado for select to anon, authenticated using (true);
create policy crepusculo_estado_mestre on public.crepusculo_estado for update to authenticated
  using ((select public.eh_mestre())) with check ((select public.eh_mestre()));

create policy crepusculo_tropa_mestre on public.crepusculo_tropa for all to authenticated
  using ((select public.eh_mestre())) with check ((select public.eh_mestre()));

-- a ajuda só vale para a rodada em curso, e antes de a frente escolhida ter rolado
create function public.crepusculo_aceita_ajuda(p_evento uuid, p_rodada integer, p_frente text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.crepusculo_estado e
    where e.ativo and e.evento = p_evento and e.rodada = p_rodada and not (e.resultado ? p_frente)
  );
$$;
revoke execute on function public.crepusculo_aceita_ajuda(uuid, integer, text) from public, anon;
grant execute on function public.crepusculo_aceita_ajuda(uuid, integer, text) to authenticated;

create policy crepusculo_ajudas_ler on public.crepusculo_ajudas for select to authenticated using (true);
create policy crepusculo_ajudas_ins on public.crepusculo_ajudas for insert to authenticated
  with check (((select public.eh_mestre()) or public.maestria_e_dono('jogador', ficha_id))
    and public.crepusculo_aceita_ajuda(evento, rodada, frente));
create policy crepusculo_ajudas_del on public.crepusculo_ajudas for delete to authenticated
  using ((select public.eh_mestre()) or (public.maestria_e_dono('jogador', ficha_id)
    and public.crepusculo_aceita_ajuda(evento, rodada, frente)));
-- sem policy de update: trocar de frente = apagar e escolher de novo
