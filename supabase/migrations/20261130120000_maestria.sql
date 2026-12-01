-- Maestria (Projeto Players): Maestria do PV, Maestria do PM e Nível de Iluminação.
-- Todo personagem começa com 0 nos três. Só o Mestre (eh_mestre) registra.
--   PV máximo += max(0, mod do atributo) × Maestria do PV   (atributo padrão: Constituição)
--   PM máximo += Maestria do PM × valor da Iluminação (I=1, II=2, III=3, IV=5, V=7)
-- Maestrias somam: cada registro de PV/PM soma seus pontos.
-- Iluminação é um grau (0 a 5): vale o registro de iluminação mais recente.
-- Tabelas novas; nada nas fichas é alterado.

create table public.maestria_alvos (
  alvo_tipo text not null check (alvo_tipo in ('jogador', 'npc')),
  alvo_id text not null check (char_length(alvo_id) between 1 and 100),
  nome text not null default '' check (char_length(nome) <= 120),
  atributo_pv text not null default 'con' check (atributo_pv in ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  atualizado_em timestamptz not null default now(),
  primary key (alvo_tipo, alvo_id)
);

create table public.maestria_registro (
  id uuid primary key default gen_random_uuid(),
  alvo_tipo text not null check (alvo_tipo in ('jogador', 'npc')),
  alvo_id text not null check (char_length(alvo_id) between 1 and 100),
  alvo_nome text not null default '' check (char_length(alvo_nome) <= 120),
  tipo text not null check (tipo in ('pv', 'pm', 'iluminacao')),
  categoria text check (categoria in ('relevante', 'extraordinaria', 'epica', 'lendaria')),
  pontos integer not null default 0 check (pontos between 0 and 1000),
  grau integer check (grau between 0 and 5),
  motivo text not null check (char_length(btrim(motivo)) between 1 and 4000),
  jogo_data jsonb check (jogo_data is null or jsonb_typeof(jogo_data) = 'object'),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  check (
    (tipo in ('pv', 'pm') and categoria is not null and grau is null)
    or (tipo = 'iluminacao' and categoria is null and grau is not null and pontos = 0)
  )
);
create index maestria_registro_alvo_idx on public.maestria_registro (alvo_tipo, alvo_id, criado_em);

-- dono da ficha de jogador (para o jogador ver o próprio histórico)
create function public.maestria_e_dono(p_tipo text, p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_tipo = 'jogador' and exists (
    select 1 from public.fichas f where f.id = p_id and f.owner_id = (select auth.uid())
  );
$$;
revoke execute on function public.maestria_e_dono(text, text) from public, anon;
grant execute on function public.maestria_e_dono(text, text) to authenticated;

alter table public.maestria_alvos enable row level security;
alter table public.maestria_registro enable row level security;
revoke all on public.maestria_alvos, public.maestria_registro from anon, authenticated;
grant select, insert, update, delete on public.maestria_alvos, public.maestria_registro to authenticated;

create policy maestria_alvos_ler on public.maestria_alvos for select to authenticated
  using ((select public.eh_mestre()) or public.maestria_e_dono(alvo_tipo, alvo_id));
create policy maestria_alvos_mestre_ins on public.maestria_alvos for insert to authenticated
  with check ((select public.eh_mestre()));
create policy maestria_alvos_mestre_upd on public.maestria_alvos for update to authenticated
  using ((select public.eh_mestre())) with check ((select public.eh_mestre()));
create policy maestria_alvos_mestre_del on public.maestria_alvos for delete to authenticated
  using ((select public.eh_mestre()));

create policy maestria_registro_ler on public.maestria_registro for select to authenticated
  using ((select public.eh_mestre()) or public.maestria_e_dono(alvo_tipo, alvo_id));
create policy maestria_registro_mestre_ins on public.maestria_registro for insert to authenticated
  with check ((select public.eh_mestre()));
create policy maestria_registro_mestre_upd on public.maestria_registro for update to authenticated
  using ((select public.eh_mestre())) with check ((select public.eh_mestre()));
create policy maestria_registro_mestre_del on public.maestria_registro for delete to authenticated
  using ((select public.eh_mestre()));

-- Totais de um personagem (só números, sem motivos). Aberto a qualquer um,
-- porque toda ficha precisa calcular PV/PM, inclusive a de NPC sem sessão
-- no Projeto Players.
create function public.maestria_totais(p_tipo text, p_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pv', coalesce((select sum(r.pontos) from public.maestria_registro r
                    where r.alvo_tipo = p_tipo and r.alvo_id = p_id and r.tipo = 'pv'), 0),
    'pm', coalesce((select sum(r.pontos) from public.maestria_registro r
                    where r.alvo_tipo = p_tipo and r.alvo_id = p_id and r.tipo = 'pm'), 0),
    'iluminacao', coalesce((select r.grau from public.maestria_registro r
                    where r.alvo_tipo = p_tipo and r.alvo_id = p_id and r.tipo = 'iluminacao'
                    order by r.criado_em desc limit 1), 0),
    'atributo_pv', coalesce((select a.atributo_pv from public.maestria_alvos a
                    where a.alvo_tipo = p_tipo and a.alvo_id = p_id), 'con')
  );
$$;
revoke execute on function public.maestria_totais(text, text) from public;
grant execute on function public.maestria_totais(text, text) to anon, authenticated;
