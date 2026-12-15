-- Jornais e Quadro de investigação (Projeto Players). Tabelas novas; nada existente muda.
--
-- Jornais: o Mestre escreve e publica. Rascunho só o Mestre vê; edição
--   publicada qualquer conta logada lê.
-- Quadro: um só, de todas as contas logadas. Qualquer uma prega, move, edita,
--   risca e liga. Tirar um papel do quadro só o guarda na gaveta (guardado);
--   apagar de vez fica para quem pregou ou o Mestre.

create table public.jornal_edicoes (
  id uuid primary key default gen_random_uuid(),
  jornal text not null check (char_length(btrim(jornal)) between 1 and 80),
  numero integer not null default 1 check (numero between 1 and 99999),
  jogo_data jsonb check (jogo_data is null or jsonb_typeof(jogo_data) = 'object'),
  manchete text not null default '' check (char_length(manchete) <= 300),
  chamada text not null default '' check (char_length(chamada) <= 400),
  -- estilo, lema, local, preço, símbolo e as peças (matérias, anúncios...) com as imagens
  conteudo jsonb not null default '{}' check (jsonb_typeof(conteudo) = 'object' and octet_length(conteudo::text) <= 3000000),
  publicado boolean not null default false,
  autor uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.quadro_itens (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('nota', 'foto', 'etiqueta', 'recorte')),
  titulo text not null default '' check (char_length(titulo) <= 300),
  texto text not null default '' check (char_length(texto) <= 3000),
  imagem text check (imagem is null or (char_length(imagem) <= 200000 and imagem ~ '^data:image/(webp|jpeg|png);base64,')),
  -- recorte: de qual jornal veio
  origem jsonb check (origem is null or (jsonb_typeof(origem) = 'object' and octet_length(origem::text) <= 1000)),
  x real not null check (x between 0 and 4000),
  y real not null check (y between 0 and 2800),
  giro real not null default 0 check (giro between -15 and 15),
  ordem bigint not null default 0,
  cor text not null default 'papel' check (cor in ('papel', 'amarelo', 'vermelho', 'azul', 'verde')),
  riscado boolean not null default false,
  guardado boolean not null default false,
  autor uuid default auth.uid() references auth.users (id) on delete set null,
  autor_nome text not null default '' check (char_length(autor_nome) <= 120),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.quadro_fios (
  id uuid primary key default gen_random_uuid(),
  de uuid not null references public.quadro_itens (id) on delete cascade,
  para uuid not null references public.quadro_itens (id) on delete cascade,
  cor text not null default 'vermelho' check (cor in ('vermelho', 'preto', 'azul', 'amarelo')),
  rotulo text not null default '' check (char_length(rotulo) <= 80),
  autor uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (de <> para)
);
-- um fio só entre dois papéis
create unique index quadro_fios_par on public.quadro_fios (least(de, para), greatest(de, para));
create index quadro_fios_de on public.quadro_fios (de);
create index quadro_fios_para on public.quadro_fios (para);

create table public.quadro_riscos (
  id uuid primary key default gen_random_uuid(),
  -- [x1, y1, x2, y2, ...] na medida do quadro
  pontos jsonb not null check (jsonb_typeof(pontos) = 'array' and octet_length(pontos::text) <= 20000),
  cor text not null default 'vermelho' check (cor in ('vermelho', 'preto', 'azul', 'branco')),
  autor uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- o autor é sempre a conta logada, e a hora da mudança é a do banco
create function public.jornal_quadro_carimbo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.autor := auth.uid(); end if;
  new.atualizado_em := clock_timestamp();
  return new;
end;
$$;
revoke execute on function public.jornal_quadro_carimbo() from public, anon, authenticated;
create trigger jornal_edicoes_carimbo before insert or update on public.jornal_edicoes for each row execute function public.jornal_quadro_carimbo();
create trigger quadro_itens_carimbo before insert or update on public.quadro_itens for each row execute function public.jornal_quadro_carimbo();
create trigger quadro_fios_carimbo before insert or update on public.quadro_fios for each row execute function public.jornal_quadro_carimbo();
create trigger quadro_riscos_carimbo before insert or update on public.quadro_riscos for each row execute function public.jornal_quadro_carimbo();

alter table public.jornal_edicoes enable row level security;
alter table public.quadro_itens enable row level security;
alter table public.quadro_fios enable row level security;
alter table public.quadro_riscos enable row level security;
revoke all on public.jornal_edicoes, public.quadro_itens, public.quadro_fios, public.quadro_riscos from anon, authenticated;
grant select, insert, delete on public.jornal_edicoes, public.quadro_itens, public.quadro_fios, public.quadro_riscos to authenticated;
grant update (jornal, numero, jogo_data, manchete, chamada, conteudo, publicado) on public.jornal_edicoes to authenticated;
grant update (titulo, texto, x, y, giro, ordem, cor, riscado, guardado) on public.quadro_itens to authenticated;
grant update (cor, rotulo) on public.quadro_fios to authenticated;

-- jornais
create policy jornal_ler on public.jornal_edicoes for select to authenticated
  using (publicado or (select public.eh_mestre()));
create policy jornal_criar on public.jornal_edicoes for insert to authenticated
  with check ((select public.eh_mestre()));
create policy jornal_editar on public.jornal_edicoes for update to authenticated
  using ((select public.eh_mestre())) with check ((select public.eh_mestre()));
create policy jornal_apagar on public.jornal_edicoes for delete to authenticated
  using ((select public.eh_mestre()));

-- quadro: é de todo mundo
create policy quadro_itens_ler on public.quadro_itens for select to authenticated using (true);
create policy quadro_itens_criar on public.quadro_itens for insert to authenticated with check (true);
create policy quadro_itens_editar on public.quadro_itens for update to authenticated using (true) with check (true);
create policy quadro_itens_apagar on public.quadro_itens for delete to authenticated
  using (autor = (select auth.uid()) or (select public.eh_mestre()));
create policy quadro_fios_ler on public.quadro_fios for select to authenticated using (true);
create policy quadro_fios_criar on public.quadro_fios for insert to authenticated with check (true);
create policy quadro_fios_editar on public.quadro_fios for update to authenticated using (true) with check (true);
create policy quadro_fios_apagar on public.quadro_fios for delete to authenticated using (true);
create policy quadro_riscos_ler on public.quadro_riscos for select to authenticated using (true);
create policy quadro_riscos_criar on public.quadro_riscos for insert to authenticated with check (true);
create policy quadro_riscos_apagar on public.quadro_riscos for delete to authenticated using (true);

-- o que um mexe aparece na hora para os outros
alter publication supabase_realtime add table public.quadro_itens, public.quadro_fios, public.quadro_riscos;
