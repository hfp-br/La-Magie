-- Economias do Compêndio (Projeto Players). Tabela nova; nada existente muda.
--
-- Cada linha é o perfil de economia de um país. A lista de itens continua uma
-- só: o perfil guarda só as diferenças em `dados` e o preço é calculado na tela
-- (compendio_pack/economias.js):
--   {
--     "nota": "texto curto para os jogadores",
--     "multiplicador": 1.2,                        -- vale para tudo
--     "moeda": { "sigla": "DR", "nome": "Dracma", "em_tibares": 0.5 },  -- opcional
--     "categorias": { "arma": 1.5 },               -- multiplica os itens da categoria
--     "tags": { "importado": 2 },
--     "indisponivel_categorias": ["polvora"],
--     "indisponivel_tags": [],
--     "itens": { "<id do item>": { "valor": 25, "moeda": "T$" } | { "indisponivel": true } }
--   }
-- Qualquer pessoa lê (cada jogador escolhe a economia na tela, salva no navegador).
-- Só o Mestre (eh_mestre = compendio_admins.can_edit) cria, edita ou apaga.

create table public.compendio_economias (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  ordem integer not null default 0,
  dados jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 200000),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id) on delete set null
);

alter table public.compendio_economias enable row level security;

revoke all on public.compendio_economias from anon, authenticated;
grant select on public.compendio_economias to anon, authenticated;
grant insert, update, delete on public.compendio_economias to authenticated;

create policy compendio_economias_ler on public.compendio_economias
  for select to anon, authenticated using (true);
create policy compendio_economias_criar on public.compendio_economias
  for insert to authenticated with check ((select public.eh_mestre()));
create policy compendio_economias_editar on public.compendio_economias
  for update to authenticated using ((select public.eh_mestre())) with check ((select public.eh_mestre()));
create policy compendio_economias_apagar on public.compendio_economias
  for delete to authenticated using ((select public.eh_mestre()));

create function public.compendio_economias_tocar()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end;
$$;
revoke execute on function public.compendio_economias_tocar() from public, anon, authenticated;

create trigger compendio_economias_tocar
  before insert or update on public.compendio_economias
  for each row execute function public.compendio_economias_tocar();
