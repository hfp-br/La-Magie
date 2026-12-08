-- Editores do Compêndio (Projeto Players).
-- Quem está em compendio_editores edita o Compêndio (itens, tags, economias)
-- sem virar Mestre: eh_mestre() não muda, então combate, facções secretas,
-- guilda, maestria, condições e registro de compras continuam só do Mestre.
-- Tabela e funções novas; só as políticas de compendio_economias são trocadas.

create table public.compendio_editores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);

alter table public.compendio_editores enable row level security;
revoke all on public.compendio_editores from anon, authenticated;
grant select, insert, delete on public.compendio_editores to authenticated;

-- cada um vê a própria linha; o Mestre vê e gerencia todas
create policy compendio_editores_ler on public.compendio_editores
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.eh_mestre()));
create policy compendio_editores_criar on public.compendio_editores
  for insert to authenticated with check ((select public.eh_mestre()));
create policy compendio_editores_apagar on public.compendio_editores
  for delete to authenticated using ((select public.eh_mestre()));

-- 'mestre', 'editor' ou null (sem permissão)
create function public.papel_compendio()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when public.eh_mestre() then 'mestre'
    when exists (select 1 from public.compendio_editores e
                 where e.user_id = (select auth.uid())) then 'editor'
  end;
$$;
revoke execute on function public.papel_compendio() from public, anon;
grant execute on function public.papel_compendio() to authenticated;

create function public.pode_editar_compendio()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.papel_compendio() is not null;
$$;
revoke execute on function public.pode_editar_compendio() from public, anon;
grant execute on function public.pode_editar_compendio() to authenticated;

-- economias: Mestre ou editor
drop policy compendio_economias_criar on public.compendio_economias;
drop policy compendio_economias_editar on public.compendio_economias;
drop policy compendio_economias_apagar on public.compendio_economias;
create policy compendio_economias_criar on public.compendio_economias
  for insert to authenticated
  with check ((select public.pode_editar_compendio()));
create policy compendio_economias_editar on public.compendio_economias
  for update to authenticated
  using ((select public.pode_editar_compendio()))
  with check ((select public.pode_editar_compendio()));
create policy compendio_economias_apagar on public.compendio_economias
  for delete to authenticated
  using ((select public.pode_editar_compendio()));

-- okaradolofi (jogador de Vesper) como editor do Compêndio
insert into public.compendio_editores (user_id)
select id from auth.users where email = 'okaradolofi@players.rpg'
on conflict do nothing;
