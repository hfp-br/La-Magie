-- Facções e Reputação (Projeto Players). Tabelas novas; nada existente muda.
--
-- Facções: caderno comunitário de facções, impérios e organizações.
--   Qualquer conta logada cria facções e escreve anotações.
--   Facção ou anotação "secreta": só quem escreveu e o Mestre (eh_mestre) veem.
--   Editar/apagar: quem escreveu ou o Mestre. Os dados gerais de uma facção
--   pública (nome, tipo, brasão, resumo) qualquer conta logada edita.
-- Reputação: como cada personagem acha que está com cada facção.
--   Um registro por mudança (histórico); vale o mais novo que a pessoa pode ver.
--   Registra na ficha própria (ou o Mestre em qualquer uma). Secreta como acima.

create table public.faccoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  tipo text not null default 'faccao' check (tipo in ('faccao', 'imperio', 'reino', 'organizacao', 'guilda', 'culto', 'ordem', 'cla', 'outro')),
  lema text not null default '' check (char_length(lema) <= 200),
  resumo text not null default '' check (char_length(resumo) <= 4000),
  brasao text not null default 'escudo-partido' check (brasao ~ '^[a-z0-9-]{1,40}$'),
  cor text not null default '#8e2a1f' check (cor ~ '^#[0-9a-fA-F]{6}$'),
  secreta boolean not null default false,
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  criado_por_nome text not null default '' check (char_length(criado_por_nome) <= 120),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.faccao_notas (
  id uuid primary key default gen_random_uuid(),
  faccao_id uuid not null references public.faccoes (id) on delete cascade,
  secao text not null default 'geral' check (secao in ('geral', 'lideres', 'territorios', 'membros', 'objetivos', 'relacoes', 'rumores', 'outros')),
  texto text not null check (char_length(btrim(texto)) between 1 and 8000),
  secreta boolean not null default false,
  jogo_data jsonb check (jogo_data is null or jsonb_typeof(jogo_data) = 'object'),
  autor uuid default auth.uid() references auth.users (id) on delete set null,
  autor_nome text not null default '' check (char_length(autor_nome) <= 120),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index faccao_notas_faccao_idx on public.faccao_notas (faccao_id, criado_em);

create table public.reputacao_registro (
  id uuid primary key default gen_random_uuid(),
  faccao_id uuid not null references public.faccoes (id) on delete cascade,
  ficha_id text not null check (char_length(ficha_id) between 1 and 100),
  ficha_nome text not null default '' check (char_length(ficha_nome) <= 120),
  nivel integer not null check (nivel between -3 and 3),
  motivo text not null default '' check (char_length(motivo) <= 4000),
  secreta boolean not null default false,
  jogo_data jsonb check (jogo_data is null or jsonb_typeof(jogo_data) = 'object'),
  autor uuid default auth.uid() references auth.users (id) on delete set null,
  autor_nome text not null default '' check (char_length(autor_nome) <= 120),
  criado_em timestamptz not null default now()
);
create index reputacao_registro_idx on public.reputacao_registro (faccao_id, ficha_id, criado_em);

-- quem escreveu é sempre a conta logada (o navegador não escolhe)
create function public.faccoes_autor()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'faccoes' then new.criado_por := auth.uid();
  else new.autor := auth.uid(); end if;
  return new;
end;
$$;
revoke execute on function public.faccoes_autor() from public, anon, authenticated;
create trigger faccoes_autor before insert on public.faccoes for each row execute function public.faccoes_autor();
create trigger faccao_notas_autor before insert on public.faccao_notas for each row execute function public.faccoes_autor();
create trigger reputacao_registro_autor before insert on public.reputacao_registro for each row execute function public.faccoes_autor();

-- a ficha é de quem está logado?
create function public.ficha_e_minha(p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fichas f where f.id = p_id and f.owner_id = (select auth.uid()));
$$;
revoke execute on function public.ficha_e_minha(text) from public, anon;
grant execute on function public.ficha_e_minha(text) to authenticated;

alter table public.faccoes enable row level security;
alter table public.faccao_notas enable row level security;
alter table public.reputacao_registro enable row level security;
revoke all on public.faccoes, public.faccao_notas, public.reputacao_registro from anon, authenticated;
grant select, insert, update, delete on public.faccoes, public.faccao_notas to authenticated;
grant select, insert, delete on public.reputacao_registro to authenticated;

-- faccoes
create policy faccoes_ler on public.faccoes for select to authenticated
  using (not secreta or criado_por = (select auth.uid()) or (select public.eh_mestre()));
create policy faccoes_criar on public.faccoes for insert to authenticated with check (true);
create policy faccoes_editar on public.faccoes for update to authenticated
  using (not secreta or criado_por = (select auth.uid()) or (select public.eh_mestre()))
  with check (not secreta or criado_por = (select auth.uid()) or (select public.eh_mestre()));
create policy faccoes_apagar on public.faccoes for delete to authenticated
  using (criado_por = (select auth.uid()) or (select public.eh_mestre()));

-- notas: a facção precisa estar visível para quem escreve
-- (a facção também precisa estar visível: nota de facção secreta não vaza)
create policy faccao_notas_ler on public.faccao_notas for select to authenticated
  using ((not secreta or autor = (select auth.uid()) or (select public.eh_mestre()))
    and exists (select 1 from public.faccoes f where f.id = faccao_id));
create policy faccao_notas_criar on public.faccao_notas for insert to authenticated
  with check (exists (select 1 from public.faccoes f where f.id = faccao_id));
create policy faccao_notas_editar on public.faccao_notas for update to authenticated
  using (autor = (select auth.uid()) or (select public.eh_mestre()))
  with check (autor = (select auth.uid()) or (select public.eh_mestre()));
create policy faccao_notas_apagar on public.faccao_notas for delete to authenticated
  using (autor = (select auth.uid()) or (select public.eh_mestre()));

-- reputação
create policy reputacao_ler on public.reputacao_registro for select to authenticated
  using ((not secreta or autor = (select auth.uid()) or (select public.eh_mestre()))
    and exists (select 1 from public.faccoes f where f.id = faccao_id));
create policy reputacao_criar on public.reputacao_registro for insert to authenticated
  with check (exists (select 1 from public.faccoes f where f.id = faccao_id)
    and (public.ficha_e_minha(ficha_id) or (select public.eh_mestre())));
create policy reputacao_apagar on public.reputacao_registro for delete to authenticated
  using (autor = (select auth.uid()) or (select public.eh_mestre()));
