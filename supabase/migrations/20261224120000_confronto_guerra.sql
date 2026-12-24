-- Confronto de Guerra (Projeto Players): pontuações de guerra por personagem.
-- Uma linha por ficha de jogador ou NPC:
--   ataque, defesa, reparos: bônus individual nas três frentes do Crepúsculo.
--     O teste da frente é 1d20 + soma dos bônus dos NPCs alocados nela.
--   aspectos: { "<id do aspecto>": { "pontos": inteiro ou null, "texto": "..." } }
--     (a lista de aspectos fica em guerra-ficha.js)
-- Só o Mestre (eh_mestre) escreve. O dono lê a própria ficha de jogador.
-- As pontuações de NPC só o Mestre vê (há poderes de identidade mascarada).
-- Tabela nova; nada nas fichas é alterado. Usa maestria_e_dono, da migration da Maestria.

create table public.guerra_fichas (
  alvo_tipo text not null check (alvo_tipo in ('jogador', 'npc')),
  alvo_id text not null check (char_length(alvo_id) between 1 and 100),
  alvo_nome text not null default '' check (char_length(alvo_nome) <= 120),
  ataque integer not null default 0 check (ataque between -999 and 999),
  defesa integer not null default 0 check (defesa between -999 and 999),
  reparos integer not null default 0 check (reparos between -999 and 999),
  aspectos jsonb not null default '{}'::jsonb
    check (jsonb_typeof(aspectos) = 'object' and pg_column_size(aspectos) <= 200000),
  atualizado_em timestamptz not null default now(),
  primary key (alvo_tipo, alvo_id)
);

alter table public.guerra_fichas enable row level security;
revoke all on public.guerra_fichas from anon, authenticated;
grant select, insert, update, delete on public.guerra_fichas to authenticated;

create policy guerra_fichas_ler on public.guerra_fichas for select to authenticated
  using ((select public.eh_mestre()) or public.maestria_e_dono(alvo_tipo, alvo_id));
create policy guerra_fichas_mestre_ins on public.guerra_fichas for insert to authenticated
  with check ((select public.eh_mestre()));
create policy guerra_fichas_mestre_upd on public.guerra_fichas for update to authenticated
  using ((select public.eh_mestre())) with check ((select public.eh_mestre()));
create policy guerra_fichas_mestre_del on public.guerra_fichas for delete to authenticated
  using ((select public.eh_mestre()));
