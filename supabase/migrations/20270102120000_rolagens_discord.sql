-- Rolagens no Discord (Projeto Players): o bot Mini-Mestre rola com os bônus da ficha.
-- Só cria duas tabelas, um esquema privado e uma função. Não altera tabelas, políticas nem dados existentes.
-- Para desfazer:
--   drop function public.rolagens_do_bot(text, text);
--   drop table public.ficha_rolagens;
--   drop schema rolagem_privado cascade;
begin;

-- Totais que a ficha já mostra, publicados pelo navegador do dono (rolagens-ficha.js).
create table public.ficha_rolagens (
  ficha_id text primary key references public.fichas (id) on delete cascade,
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) < 65536),
  atualizado_em timestamptz not null default now()
);
alter table public.ficha_rolagens enable row level security;
revoke all on public.ficha_rolagens from anon, authenticated;
grant select, insert, update on public.ficha_rolagens to authenticated;

create policy ficha_rolagens_dono_ler on public.ficha_rolagens
  for select to authenticated
  using (exists (select 1 from public.fichas f where f.id = ficha_rolagens.ficha_id and f.owner_id = (select auth.uid())));
create policy ficha_rolagens_dono_inserir on public.ficha_rolagens
  for insert to authenticated
  with check (exists (select 1 from public.fichas f where f.id = ficha_rolagens.ficha_id and f.owner_id = (select auth.uid())));
create policy ficha_rolagens_dono_atualizar on public.ficha_rolagens
  for update to authenticated
  using (exists (select 1 from public.fichas f where f.id = ficha_rolagens.ficha_id and f.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.fichas f where f.id = ficha_rolagens.ficha_id and f.owner_id = (select auth.uid())));

-- Esquema fora da API: conta do Discord -> ficha, e o SHA-256 da chave do bot (nunca a chave).
create schema rolagem_privado;
revoke all on schema rolagem_privado from public, anon, authenticated;
create table rolagem_privado.contas (
  discord_id text primary key check (discord_id ~ '^\d{15,22}$'),
  ficha_id text not null references public.fichas (id) on delete cascade
);
create table rolagem_privado.chave (
  unica boolean primary key default true check (unica),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$')
);

-- O bot não tem login: entra com a própria chave e recebe só as rolagens da conta pedida.
-- Devolve null quando a conta não está ligada; dados null quando a ficha ainda não publicou.
create function public.rolagens_do_bot(p_chave text, p_discord text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if p_chave is null or not exists (
    select 1 from rolagem_privado.chave k
    where k.sha256 = encode(sha256(convert_to(p_chave, 'UTF8')), 'hex')
  ) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object('dados', r.dados, 'atualizado_em', r.atualizado_em)
    from rolagem_privado.contas c
    left join public.ficha_rolagens r on r.ficha_id = c.ficha_id
    where c.discord_id = p_discord
  );
end;
$$;
revoke execute on function public.rolagens_do_bot(text, text) from public, authenticated;
grant execute on function public.rolagens_do_bot(text, text) to anon;

commit;
