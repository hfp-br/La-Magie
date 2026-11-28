-- Base da Equipe (Projeto Players): a casa/centro de operações de uma equipe.
-- Só cria tabelas e funções novas. Não altera nenhuma tabela ou dado existente.
--
-- Cada linha de bases é uma equipe com a sua casa. A equipe é própria da base
-- (nome + membros), separada das equipes do Gerenciador de Combate.
-- As equipes são criadas e editadas no gerenciador_equipes.html (só Mestres).
-- Quem pode ver:
--   * Mestres (eh_mestre): tudo, em todas as bases.
--   * Membros: jogador logado que é dono de uma ficha listada em bases.membros.
--
-- Depende de 20261128110000_tibares.sql (fichas.dinheiro_t).
--
-- Partes:
--   bases              equipe (nome, membros) + casa (nome, endereço, patronos, avisos) + cofre (T$ e moedas)
--   base_missoes       quadro de missões; players propõem, Mestre aprova
--   base_missoes_mestre notas secretas do Mestre por missão
--   base_status        quem está fora (status manual de cada membro)
--   base_bau           baú comum (dono nulo) e baús pessoais (dono = membro)
--   base_mantimentos   estoque da base, com data in-game da última contagem
--   base_log           registro de tudo que acontece (quem é preenchido pelo banco)
--
-- Datas in-game são jsonb {"d":1-30,"m":0-11,"y":ano}, iguais a timelines.configuracao.hoje.

-- ---------------------------------------------------------------------------
-- Bases (tabela; as políticas vêm depois das funções de acesso)
-- ---------------------------------------------------------------------------
create table public.bases (
  id uuid primary key default gen_random_uuid(),
  equipe_nome text not null check (char_length(btrim(equipe_nome)) between 1 and 80),
  -- [{ "tipo": "jogador" | "npc", "id": "<id de origem>", "nome": "...", "retrato": "..." }]
  -- nome e retrato são cópia para exibir; o acesso sempre usa tipo + id
  membros jsonb not null default '[]'::jsonb
    check (jsonb_typeof(membros) = 'array' and jsonb_array_length(membros) <= 150 and pg_column_size(membros) <= 200000),
  nome text not null default 'Base da equipe' check (char_length(btrim(nome)) between 1 and 120),
  endereco text not null default '' check (char_length(endereco) <= 300),
  patronos text not null default '' check (char_length(patronos) <= 600),
  avisos text not null default '' check (char_length(avisos) <= 4000),
  caixa_t integer not null default 0 check (caixa_t >= 0),   -- T$ (tibares), moeda principal
  caixa_pc integer not null default 0 check (caixa_pc >= 0),
  caixa_pp integer not null default 0 check (caixa_pp >= 0),
  caixa_po integer not null default 0 check (caixa_po >= 0),
  caixa_pl integer not null default 0 check (caixa_pl >= 0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.bases enable row level security;
revoke all on public.bases from anon, authenticated;
grant select on public.bases to authenticated;
-- criar/editar/excluir só Mestre (políticas abaixo); o caixa só muda pelas funções base_caixa_*
grant insert (equipe_nome, membros, nome, endereco, patronos, avisos) on public.bases to authenticated;
grant delete on public.bases to authenticated;
grant update (equipe_nome, membros, nome, endereco, patronos, avisos, atualizado_em) on public.bases to authenticated;

-- ---------------------------------------------------------------------------
-- Acesso
-- ---------------------------------------------------------------------------

-- Fichas do usuário logado que são membros da equipe da base.
create function public.base_minhas_fichas(p_base uuid)
returns setof text language sql stable security definer set search_path = '' as $$
  select f.id
  from public.bases b
  join public.fichas f on f.owner_id = (select auth.uid())
  where b.id = p_base
    and b.membros @> jsonb_build_array(jsonb_build_object('tipo', 'jogador', 'id', f.id));
$$;

-- O membro (tipo, id) está na equipe da base?
create function public.base_tem_membro(p_base uuid, p_tipo text, p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bases b where b.id = p_base
    and b.membros @> jsonb_build_array(jsonb_build_object('tipo', p_tipo, 'id', p_id)));
$$;

-- Nome do membro para o registro (ficha de jogador, ou a cópia guardada em membros).
create function public.base_nome_membro(p_base uuid, p_tipo text, p_id text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    case when p_tipo = 'jogador' then
      (select coalesce(nullif(btrim(f.nome_personagem), ''), f.nome) from public.fichas f where f.id = p_id) end,
    (select nullif(btrim(m->>'nome'), '') from public.bases b, jsonb_array_elements(b.membros) m
      where b.id = p_base and m->>'tipo' = p_tipo and m->>'id' = p_id limit 1),
    p_id);
$$;

create function public.base_eh_membro(p_base uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.base_minhas_fichas(p_base));
$$;

create function public.base_pode_ver(p_base uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select public.eh_mestre()) or public.base_eh_membro(p_base);
$$;

-- Nome de quem está agindo, para o registro: "Mestre" ou o personagem.
create function public.base_quem(p_base uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when (select public.eh_mestre()) then 'Mestre'
    else coalesce((
      select coalesce(nullif(btrim(f.nome_personagem), ''), f.nome, f.id)
      from public.fichas f
      where f.id in (select public.base_minhas_fichas(p_base))
      order by f.id limit 1), 'Alguém')
  end;
$$;

-- Data in-game válida: {"d":1-30,"m":0-11,"y":inteiro}
create function public.base_data_ok(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p is null or (
    jsonb_typeof(p) = 'object'
    and jsonb_typeof(p->'d') = 'number' and jsonb_typeof(p->'m') = 'number' and jsonb_typeof(p->'y') = 'number'
    and (p->>'d')::numeric between 1 and 30 and (p->>'m')::numeric between 0 and 11
    and (p->>'y')::numeric between -100000 and 100000
  );
$$;

-- ---------------------------------------------------------------------------
-- Bases
-- ---------------------------------------------------------------------------
create policy bases_ler on public.bases for select to authenticated
  using ((select public.base_pode_ver(id)));
create policy bases_mestre_criar on public.bases for insert to authenticated
  with check ((select public.eh_mestre()));
create policy bases_mestre_editar on public.bases for update to authenticated
  using ((select public.eh_mestre())) with check ((select public.eh_mestre()));
create policy bases_mestre_apagar on public.bases for delete to authenticated
  using ((select public.eh_mestre()));

-- ---------------------------------------------------------------------------
-- Registro
-- ---------------------------------------------------------------------------
create table public.base_log (
  id bigint generated always as identity primary key,
  base_id uuid not null references public.bases (id) on delete cascade,
  quando timestamptz not null default now(),
  quem text not null default '',
  tipo text not null default 'geral' check (tipo in ('geral', 'missao', 'status', 'bau', 'mantimento', 'caixa')),
  texto text not null check (char_length(btrim(texto)) between 1 and 600)
);
create index base_log_base_idx on public.base_log (base_id, quando desc);
alter table public.base_log enable row level security;
revoke all on public.base_log from anon, authenticated;
grant select, insert on public.base_log to authenticated;
grant delete on public.base_log to authenticated;

create policy base_log_ler on public.base_log for select to authenticated
  using ((select public.base_pode_ver(base_id)));
create policy base_log_escrever on public.base_log for insert to authenticated
  with check ((select public.base_pode_ver(base_id)));
create policy base_log_mestre_apagar on public.base_log for delete to authenticated
  using ((select public.eh_mestre()));

-- quem e quando vêm do banco, não do navegador
create function public.base_log_carimbo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.quem := public.base_quem(new.base_id);
  new.quando := now();
  return new;
end $$;
create trigger base_log_carimbo before insert on public.base_log
  for each row execute function public.base_log_carimbo();

-- registro escrito pelas funções (security definer)
create function public.base_registrar(p_base uuid, p_tipo text, p_texto text)
returns void language sql security definer set search_path = '' as $$
  insert into public.base_log (base_id, tipo, texto) values (p_base, p_tipo, left(p_texto, 600));
$$;
revoke execute on function public.base_registrar(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Missões
-- ---------------------------------------------------------------------------
create table public.base_missoes (
  id uuid primary key default gen_random_uuid(),
  base_id uuid not null references public.bases (id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 160),
  descricao text not null default '' check (char_length(descricao) <= 6000),
  contratante text not null default '' check (char_length(contratante) <= 200),
  recompensa text not null default '' check (char_length(recompensa) <= 400),
  local text not null default '' check (char_length(local) <= 200),
  risco text not null default '' check (risco in ('', 'baixo', 'medio', 'alto', 'mortal')),
  vagas integer check (vagas is null or vagas between 1 and 60),
  prazo jsonb check (public.base_data_ok(prazo)),
  partida jsonb check (public.base_data_ok(partida)),
  retorno_previsto jsonb check (public.base_data_ok(retorno_previsto)),
  status text not null default 'proposta'
    check (status in ('proposta', 'recusada', 'disponivel', 'andamento', 'concluida', 'falhou')),
  -- [{ "tipo": "jogador" | "npc", "id": "...", "nome": "..." }]
  participantes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(participantes) = 'array' and jsonb_array_length(participantes) <= 60),
  resultado text not null default '' check (char_length(resultado) <= 4000),
  proposta_por text not null default '' check (char_length(proposta_por) <= 200),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index base_missoes_base_idx on public.base_missoes (base_id, status);
alter table public.base_missoes enable row level security;
revoke all on public.base_missoes from anon, authenticated;
grant select, insert, update, delete on public.base_missoes to authenticated;

create policy base_missoes_ler on public.base_missoes for select to authenticated
  using ((select public.base_pode_ver(base_id)));
-- Mestre cria em qualquer status; membro só propõe
create policy base_missoes_criar on public.base_missoes for insert to authenticated
  with check (
    (select public.eh_mestre())
    or (status = 'proposta' and participantes = '[]'::jsonb and criado_por = (select auth.uid())
        and (select public.base_eh_membro(base_id)))
  );
-- Mestre edita tudo; quem propôs edita a própria proposta enquanto não foi aprovada
create policy base_missoes_editar on public.base_missoes for update to authenticated
  using ((select public.eh_mestre()) or (status = 'proposta' and criado_por = (select auth.uid())))
  with check ((select public.eh_mestre())
    or (status = 'proposta' and participantes = '[]'::jsonb and criado_por = (select auth.uid())));
create policy base_missoes_apagar on public.base_missoes for delete to authenticated
  using ((select public.eh_mestre()) or (status in ('proposta', 'recusada') and criado_por = (select auth.uid())));

-- nome de quem propôs vem do banco; Mestre não pode ser forjado como proponente
create function public.base_missoes_carimbo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.proposta_por := public.base_quem(new.base_id);
    new.criado_por := (select auth.uid());
    new.criado_em := now();
  else
    new.proposta_por := old.proposta_por;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    new.base_id := old.base_id;
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger base_missoes_carimbo before insert or update on public.base_missoes
  for each row execute function public.base_missoes_carimbo();

-- Membro entra ou sai de uma missão disponível ou em andamento.
create function public.base_missao_participar(p_missao uuid, p_ficha text, p_entrar boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_m public.base_missoes;
  v_nome text;
  v_membro jsonb;
  v_lista jsonb;
begin
  select * into v_m from public.base_missoes where id = p_missao for update;
  if v_m.id is null then raise exception 'missão não encontrada'; end if;
  if p_ficha not in (select public.base_minhas_fichas(v_m.base_id)) then
    raise exception 'esta ficha não é sua ou não é da equipe';
  end if;
  if v_m.status not in ('disponivel', 'andamento') then
    raise exception 'só dá para entrar ou sair de missões disponíveis ou em andamento';
  end if;
  select coalesce(nullif(btrim(f.nome_personagem), ''), f.nome, f.id) into v_nome
  from public.fichas f where f.id = p_ficha;
  v_membro := jsonb_build_object('tipo', 'jogador', 'id', p_ficha);
  select coalesce(jsonb_agg(p), '[]'::jsonb) into v_lista
  from jsonb_array_elements(v_m.participantes) p where not (p @> v_membro);
  if p_entrar then
    if v_m.vagas is not null and jsonb_array_length(v_lista) >= v_m.vagas then
      raise exception 'a missão já está com todas as vagas preenchidas';
    end if;
    v_lista := v_lista || jsonb_build_array(v_membro || jsonb_build_object('nome', v_nome));
  end if;
  update public.base_missoes set participantes = v_lista where id = p_missao;
  perform public.base_registrar(v_m.base_id, 'missao',
    v_nome || case when p_entrar then ' entrou na missão “' else ' saiu da missão “' end || v_m.titulo || '”');
  return v_lista;
end $$;
revoke execute on function public.base_missao_participar(uuid, text, boolean) from public, anon;
grant execute on function public.base_missao_participar(uuid, text, boolean) to authenticated;

create table public.base_missoes_mestre (
  missao_id uuid primary key references public.base_missoes (id) on delete cascade,
  notas text not null default '' check (char_length(notas) <= 8000),
  atualizado_em timestamptz not null default now()
);
alter table public.base_missoes_mestre enable row level security;
revoke all on public.base_missoes_mestre from anon, authenticated;
grant select, insert, update, delete on public.base_missoes_mestre to authenticated;
create policy base_missoes_mestre_tudo on public.base_missoes_mestre for all to authenticated
  using ((select public.eh_mestre())) with check ((select public.eh_mestre()));

-- ---------------------------------------------------------------------------
-- Quem está fora
-- ---------------------------------------------------------------------------
create table public.base_status (
  base_id uuid not null references public.bases (id) on delete cascade,
  membro_tipo text not null check (membro_tipo in ('jogador', 'npc')),
  membro_id text not null check (char_length(membro_id) between 1 and 200),
  status text not null default 'base'
    check (status in ('base', 'fora', 'viagem', 'ferido', 'desaparecido', 'outro')),
  nota text not null default '' check (char_length(nota) <= 400),
  retorno jsonb check (public.base_data_ok(retorno)),
  atualizado_em timestamptz not null default now(),
  primary key (base_id, membro_tipo, membro_id)
);
alter table public.base_status enable row level security;
revoke all on public.base_status from anon, authenticated;
grant select, insert, update, delete on public.base_status to authenticated;

create policy base_status_ler on public.base_status for select to authenticated
  using ((select public.base_pode_ver(base_id)));
-- Mestre muda qualquer um (inclusive NPCs); jogador muda só as próprias fichas
create policy base_status_escrever on public.base_status for all to authenticated
  using ((select public.eh_mestre())
    or (membro_tipo = 'jogador' and membro_id in (select public.base_minhas_fichas(base_id))))
  with check ((select public.eh_mestre())
    or (membro_tipo = 'jogador' and membro_id in (select public.base_minhas_fichas(base_id))));

-- ---------------------------------------------------------------------------
-- Baú
-- ---------------------------------------------------------------------------
create table public.base_bau (
  id uuid primary key default gen_random_uuid(),
  base_id uuid not null references public.bases (id) on delete cascade,
  -- dono nulo = baú comum; senão, baú pessoal do membro
  dono_tipo text check (dono_tipo in ('jogador', 'npc')),
  dono_id text check (char_length(dono_id) between 1 and 200),
  dono_nome text not null default '' check (char_length(dono_nome) <= 200),
  item jsonb not null check (jsonb_typeof(item) = 'object' and item ? 'nome' and pg_column_size(item) <= 30000),
  quantidade integer not null check (quantidade between 1 and 100000),
  depositado_por text not null default '' check (char_length(depositado_por) <= 200),
  criado_em timestamptz not null default now(),
  check ((dono_tipo is null) = (dono_id is null))
);
create index base_bau_base_idx on public.base_bau (base_id);
alter table public.base_bau enable row level security;
revoke all on public.base_bau from anon, authenticated;
-- tudo pelas funções abaixo; Mestre pode apagar direto
grant select, delete on public.base_bau to authenticated;

-- baú comum: todos da base; baú pessoal: o dono e o Mestre
create policy base_bau_ler on public.base_bau for select to authenticated
  using ((select public.eh_mestre())
    or (dono_id is null and (select public.base_eh_membro(base_id)))
    or (dono_tipo = 'jogador' and dono_id in (select public.base_minhas_fichas(base_id))));
create policy base_bau_mestre_apagar on public.base_bau for delete to authenticated
  using ((select public.eh_mestre()));

-- Quem pode mexer num baú: comum = membro ou Mestre; pessoal = dono ou Mestre.
create function public.base_bau_acesso(p_base uuid, p_dono_tipo text, p_dono_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select public.eh_mestre())
    or (p_dono_id is null and public.base_eh_membro(p_base))
    or (p_dono_tipo = 'jogador' and p_dono_id in (select public.base_minhas_fichas(p_base)));
$$;
revoke execute on function public.base_bau_acesso(uuid, text, text) from public, anon, authenticated;

-- Guarda um item no baú (o item já saiu da ficha, ou é novo, criado pelo Mestre).
-- p_dono_id nulo = baú comum. Itens com o mesmo nome e compendioId se juntam.
create function public.base_bau_guardar(p_base uuid, p_item jsonb, p_quantidade integer,
  p_dono_tipo text default null, p_dono_id text default null, p_origem_ficha text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_item jsonb;
  v_dono_nome text := '';
  v_quem text;
begin
  if not public.base_bau_acesso(p_base, p_dono_tipo, p_dono_id) then
    raise exception 'sem acesso a este baú';
  end if;
  if p_origem_ficha is not null and not (select public.eh_mestre())
     and p_origem_ficha not in (select public.base_minhas_fichas(p_base)) then
    raise exception 'esta ficha não é sua ou não é da equipe';
  end if;
  if p_quantidade is null or p_quantidade < 1 then raise exception 'quantidade inválida'; end if;
  if jsonb_typeof(p_item) <> 'object' or coalesce(btrim(p_item->>'nome'), '') = '' then
    raise exception 'item sem nome';
  end if;
  -- quantidade fica na coluna; id de inventário não vale fora da ficha
  v_item := p_item - 'quantidade' - 'id';
  if p_dono_id is not null then
    if not public.base_tem_membro(p_base, p_dono_tipo, p_dono_id) then
      raise exception 'o dono do baú não é membro da equipe';
    end if;
    v_dono_nome := public.base_nome_membro(p_base, p_dono_tipo, p_dono_id);
  end if;
  v_quem := public.base_quem(p_base);

  select id into v_id from public.base_bau
  where base_id = p_base and dono_id is not distinct from p_dono_id and dono_tipo is not distinct from p_dono_tipo
    and item->>'nome' = v_item->>'nome'
    and coalesce(item->>'compendioId', '') = coalesce(v_item->>'compendioId', '')
    and item - 'descricao' = v_item - 'descricao'
  limit 1 for update;
  if v_id is not null then
    update public.base_bau set quantidade = quantidade + p_quantidade where id = v_id;
  else
    insert into public.base_bau (base_id, dono_tipo, dono_id, dono_nome, item, quantidade, depositado_por)
    values (p_base, p_dono_tipo, p_dono_id, v_dono_nome, v_item, p_quantidade, v_quem)
    returning id into v_id;
  end if;
  perform public.base_registrar(p_base, 'bau', v_quem || ' guardou ' || p_quantidade || '× ' || (v_item->>'nome')
    || case when p_dono_id is null then ' no armazém' else ' no baú do quarto de ' || v_dono_nome end);
  return v_id;
end $$;
revoke execute on function public.base_bau_guardar(uuid, jsonb, integer, text, text, text) from public, anon;
grant execute on function public.base_bau_guardar(uuid, jsonb, integer, text, text, text) to authenticated;

-- Tira um item do baú e manda para uma ficha (caixa de entrega: a ficha recebe em até 15 s).
-- Jogador manda para as próprias fichas; Mestre manda para qualquer membro (NPC inclusive).
create function public.base_bau_retirar(p_bau uuid, p_quantidade integer, p_destino_tipo text, p_destino_id text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_b public.base_bau;
  v_quem text;
  v_nome_destino text;
  v_item jsonb;
begin
  select * into v_b from public.base_bau where id = p_bau for update;
  if v_b.id is null then raise exception 'item não está mais no baú'; end if;
  if not public.base_bau_acesso(v_b.base_id, v_b.dono_tipo, v_b.dono_id) then
    raise exception 'sem acesso a este baú';
  end if;
  if p_quantidade is null or p_quantidade < 1 or p_quantidade > v_b.quantidade then
    raise exception 'quantidade inválida (há % no baú)', v_b.quantidade;
  end if;
  if p_destino_tipo not in ('jogador', 'npc') then raise exception 'destino inválido'; end if;
  if not (select public.eh_mestre()) and
     (p_destino_tipo <> 'jogador' or p_destino_id not in (select public.base_minhas_fichas(v_b.base_id))) then
    raise exception 'só dá para retirar para uma ficha sua';
  end if;
  if not public.base_tem_membro(v_b.base_id, p_destino_tipo, p_destino_id) then
    raise exception 'o destino não é membro da equipe';
  end if;
  v_quem := public.base_quem(v_b.base_id);
  v_nome_destino := public.base_nome_membro(v_b.base_id, p_destino_tipo, p_destino_id);
  v_item := v_b.item || jsonb_build_object('quantidade', p_quantidade);

  -- remetente_ficha = destino: a ficha trata como item "seu" e mantém efeitos e ataque
  insert into public.entregas_itens (destino_tipo, destino_id, item, remetente_ficha, remetente_nome)
  values (p_destino_tipo, p_destino_id, v_item,
          case when p_destino_tipo = 'jogador' then p_destino_id end, 'Baú da base');

  if p_quantidade = v_b.quantidade then
    delete from public.base_bau where id = p_bau;
  else
    update public.base_bau set quantidade = quantidade - p_quantidade where id = p_bau;
  end if;
  perform public.base_registrar(v_b.base_id, 'bau', v_quem || ' tirou ' || p_quantidade || '× ' || (v_b.item->>'nome')
    || case when v_b.dono_id is null then ' do armazém' else ' do baú do quarto de ' || v_b.dono_nome end
    || ' para ' || coalesce(v_nome_destino, p_destino_id));
  return p_quantidade;
end $$;
revoke execute on function public.base_bau_retirar(uuid, integer, text, text) from public, anon;
grant execute on function public.base_bau_retirar(uuid, integer, text, text) to authenticated;

-- Move entre baú comum e baú pessoal (sem passar pela ficha).
create function public.base_bau_mover(p_bau uuid, p_quantidade integer, p_dono_tipo text, p_dono_id text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_b public.base_bau;
  v_novo uuid;
begin
  select * into v_b from public.base_bau where id = p_bau for update;
  if v_b.id is null then raise exception 'item não está mais no baú'; end if;
  if not public.base_bau_acesso(v_b.base_id, v_b.dono_tipo, v_b.dono_id) then
    raise exception 'sem acesso a este baú';
  end if;
  if p_quantidade is null or p_quantidade < 1 or p_quantidade > v_b.quantidade then
    raise exception 'quantidade inválida (há % no baú)', v_b.quantidade;
  end if;
  if v_b.dono_id is not distinct from p_dono_id and v_b.dono_tipo is not distinct from p_dono_tipo then
    return v_b.id;
  end if;
  if p_quantidade = v_b.quantidade then
    delete from public.base_bau where id = p_bau;
  else
    update public.base_bau set quantidade = quantidade - p_quantidade where id = p_bau;
  end if;
  -- registra a saída da origem; base_bau_guardar confere o acesso ao destino e registra a entrada
  perform public.base_registrar(v_b.base_id, 'bau', public.base_quem(v_b.base_id) || ' tirou ' || p_quantidade || '× '
    || (v_b.item->>'nome')
    || case when v_b.dono_id is null then ' do armazém' else ' do baú do quarto de ' || v_b.dono_nome end
    || ' (mudou de lugar)');
  v_novo := public.base_bau_guardar(v_b.base_id, v_b.item, p_quantidade, p_dono_tipo, p_dono_id, null);
  return v_novo;
end $$;
revoke execute on function public.base_bau_mover(uuid, integer, text, text) from public, anon;
grant execute on function public.base_bau_mover(uuid, integer, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Mantimentos
-- ---------------------------------------------------------------------------
-- Baixa manual. A página calcula quantos dias duram:
--   quantidade / (consumo_pessoa_dia × pessoas)  a partir de contado_em,
-- e avisa o Mestre quando a data de hoje da Timeline pública passa desse limite.
create table public.base_mantimentos (
  id uuid primary key default gen_random_uuid(),
  base_id uuid not null references public.bases (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  unidade text not null default '' check (char_length(unidade) <= 40),
  quantidade numeric not null default 0 check (quantidade >= 0 and quantidade <= 1000000),
  consumo_pessoa_dia numeric not null default 0 check (consumo_pessoa_dia >= 0 and consumo_pessoa_dia <= 10000),
  -- quantas pessoas consumiam quando foi contado (nulo = só estoque, sem consumo)
  pessoas integer check (pessoas is null or pessoas between 0 and 1000),
  contado_em jsonb check (public.base_data_ok(contado_em)),
  nota text not null default '' check (char_length(nota) <= 400),
  atualizado_em timestamptz not null default now()
);
create index base_mantimentos_base_idx on public.base_mantimentos (base_id);
alter table public.base_mantimentos enable row level security;
revoke all on public.base_mantimentos from anon, authenticated;
grant select, insert, update, delete on public.base_mantimentos to authenticated;

create policy base_mantimentos_ler on public.base_mantimentos for select to authenticated
  using ((select public.base_pode_ver(base_id)));
create policy base_mantimentos_escrever on public.base_mantimentos for all to authenticated
  using ((select public.base_pode_ver(base_id))) with check ((select public.base_pode_ver(base_id)));

-- ---------------------------------------------------------------------------
-- Caixa da casa
-- ---------------------------------------------------------------------------
-- O dinheiro do cofre anda junto com o das fichas:
--   * base_caixa_depositar: tira da ficha de jogador e põe no cofre.
--   * base_caixa_retirar: tira do cofre e põe na ficha de jogador (na hora; a ficha
--     aberta atualiza pelo Realtime) ou manda para NPC pela caixa de entrega
--     (entregas_itens com "dinheiroBase"; a ficha do NPC soma ao abrir).
--   * base_caixa_npc_depositar: a ficha do NPC (aberta pelo Mestre) põe no cofre;
--     a própria ficha tira as moedas dela depois que o banco confirma.
--   * base_caixa_ajuste: Mestre põe ou tira sem ficha (pagamento dos patronos, aluguel…).
-- T$ (tibares) é a moeda principal e vem sempre primeiro.
-- Moedas não são trocadas: tira-se exatamente as moedas pedidas de cada tipo.

-- Texto "10 T$, 3 PO" para o registro.
create function public.base_moedas_txt(p_t integer, p_pc integer, p_pp integer, p_po integer, p_pl integer)
returns text language sql immutable set search_path = '' as $$
  select array_to_string(array_remove(array[
    case when p_t <> 0 then abs(p_t) || ' T$' end,
    case when p_pl <> 0 then abs(p_pl) || ' PL' end,
    case when p_po <> 0 then abs(p_po) || ' PO' end,
    case when p_pp <> 0 then abs(p_pp) || ' PP' end,
    case when p_pc <> 0 then abs(p_pc) || ' PC' end], null), ', ');
$$;

create function public.base_moedas_ok(p_t integer, p_pc integer, p_pp integer, p_po integer, p_pl integer)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_t >= 0 and p_pc >= 0 and p_pp >= 0 and p_po >= 0 and p_pl >= 0
     and p_t + p_pc + p_pp + p_po + p_pl > 0
     and greatest(p_t, p_pc, p_pp, p_po, p_pl) <= 10000000, false);
$$;

-- Põe (ou, com valores negativos, tira) moedas do cofre. Uso interno.
create function public.base_caixa_somar(p_base uuid, p_t integer, p_pc integer, p_pp integer, p_po integer, p_pl integer)
returns public.bases language plpgsql security definer set search_path = '' as $$
declare v public.bases;
begin
  select * into v from public.bases where id = p_base for update;
  if v.id is null then raise exception 'base não encontrada'; end if;
  if v.caixa_t + p_t < 0 or v.caixa_pc + p_pc < 0 or v.caixa_pp + p_pp < 0 or v.caixa_po + p_po < 0 or v.caixa_pl + p_pl < 0 then
    raise exception 'o cofre não tem essas moedas (há % T$, % PL, % PO, % PP, % PC)', v.caixa_t, v.caixa_pl, v.caixa_po, v.caixa_pp, v.caixa_pc;
  end if;
  update public.bases set caixa_t = caixa_t + p_t, caixa_pc = caixa_pc + p_pc, caixa_pp = caixa_pp + p_pp,
    caixa_po = caixa_po + p_po, caixa_pl = caixa_pl + p_pl, atualizado_em = now()
  where id = p_base returning * into v;
  return v;
end $$;
revoke execute on function public.base_caixa_somar(uuid, integer, integer, integer, integer, integer) from public, anon, authenticated;

create function public.base_caixa_depositar(p_base uuid, p_ficha text, p_t integer, p_pc integer, p_pp integer, p_po integer, p_pl integer, p_motivo text default '')
returns public.bases language plpgsql security definer set search_path = '' as $$
declare
  v public.bases;
  f public.fichas;
begin
  if not public.base_moedas_ok(p_t, p_pc, p_pp, p_po, p_pl) then raise exception 'valores inválidos'; end if;
  if not (select public.eh_mestre()) and p_ficha not in (select public.base_minhas_fichas(p_base)) then
    raise exception 'esta ficha não é sua ou não é da equipe';
  end if;
  if not public.base_tem_membro(p_base, 'jogador', p_ficha) then raise exception 'a ficha não é da equipe'; end if;
  select * into f from public.fichas where id = p_ficha for update;
  if coalesce(f.dinheiro_t, 0) < p_t or coalesce(f.dinheiro_pc, 0) < p_pc or coalesce(f.dinheiro_pp, 0) < p_pp
     or coalesce(f.dinheiro_po, 0) < p_po or coalesce(f.dinheiro_pl, 0) < p_pl then
    raise exception 'a bolsa da ficha não tem essas moedas';
  end if;
  update public.fichas set dinheiro_t = coalesce(dinheiro_t, 0) - p_t, dinheiro_pc = coalesce(dinheiro_pc, 0) - p_pc,
    dinheiro_pp = coalesce(dinheiro_pp, 0) - p_pp, dinheiro_po = coalesce(dinheiro_po, 0) - p_po,
    dinheiro_pl = coalesce(dinheiro_pl, 0) - p_pl, updated_at = now()
  where id = p_ficha;
  v := public.base_caixa_somar(p_base, p_t, p_pc, p_pp, p_po, p_pl);
  perform public.base_registrar(p_base, 'caixa', public.base_nome_membro(p_base, 'jogador', p_ficha)
    || ' depositou ' || public.base_moedas_txt(p_t, p_pc, p_pp, p_po, p_pl) || ' no cofre'
    || coalesce(' — ' || nullif(btrim(left(p_motivo, 300)), ''), ''));
  return v;
end $$;

create function public.base_caixa_retirar(p_base uuid, p_destino_tipo text, p_destino_id text,
  p_t integer, p_pc integer, p_pp integer, p_po integer, p_pl integer, p_motivo text default '')
returns public.bases language plpgsql security definer set search_path = '' as $$
declare
  v public.bases;
  v_txt text;
begin
  if not public.base_moedas_ok(p_t, p_pc, p_pp, p_po, p_pl) then raise exception 'valores inválidos'; end if;
  if p_destino_tipo not in ('jogador', 'npc') then raise exception 'destino inválido'; end if;
  if not (select public.eh_mestre()) and
     (p_destino_tipo <> 'jogador' or p_destino_id not in (select public.base_minhas_fichas(p_base))) then
    raise exception 'só dá para sacar para uma ficha sua';
  end if;
  if not public.base_tem_membro(p_base, p_destino_tipo, p_destino_id) then raise exception 'o destino não é membro da equipe'; end if;
  v := public.base_caixa_somar(p_base, -p_t, -p_pc, -p_pp, -p_po, -p_pl);
  v_txt := public.base_moedas_txt(p_t, p_pc, p_pp, p_po, p_pl);
  if p_destino_tipo = 'jogador' then
    update public.fichas set dinheiro_t = coalesce(dinheiro_t, 0) + p_t, dinheiro_pc = coalesce(dinheiro_pc, 0) + p_pc,
      dinheiro_pp = coalesce(dinheiro_pp, 0) + p_pp, dinheiro_po = coalesce(dinheiro_po, 0) + p_po,
      dinheiro_pl = coalesce(dinheiro_pl, 0) + p_pl, updated_at = now()
    where id = p_destino_id;
    if not found then raise exception 'ficha não encontrada'; end if;
  else
    insert into public.entregas_itens (destino_tipo, destino_id, item, remetente_nome)
    values ('npc', p_destino_id,
      jsonb_build_object('nome', 'Moedas do cofre: ' || v_txt,
        'dinheiroBase', jsonb_build_object('t', p_t, 'pc', p_pc, 'pp', p_pp, 'po', p_po, 'pl', p_pl)),
      'Cofre da guilda');
  end if;
  perform public.base_registrar(p_base, 'caixa', public.base_quem(p_base) || ' sacou ' || v_txt || ' do cofre para '
    || public.base_nome_membro(p_base, p_destino_tipo, p_destino_id)
    || case when p_destino_tipo = 'npc' then ' (chega quando a ficha do NPC abrir)' else '' end
    || coalesce(' — ' || nullif(btrim(left(p_motivo, 300)), ''), ''));
  return v;
end $$;

create function public.base_caixa_npc_depositar(p_base uuid, p_npc text, p_t integer, p_pc integer, p_pp integer, p_po integer, p_pl integer, p_motivo text default '')
returns public.bases language plpgsql security definer set search_path = '' as $$
declare v public.bases;
begin
  if not (select public.eh_mestre()) then raise exception 'só o Mestre mexe no dinheiro de NPC'; end if;
  if not public.base_moedas_ok(p_t, p_pc, p_pp, p_po, p_pl) then raise exception 'valores inválidos'; end if;
  if not public.base_tem_membro(p_base, 'npc', p_npc) then raise exception 'o NPC não é da equipe'; end if;
  v := public.base_caixa_somar(p_base, p_t, p_pc, p_pp, p_po, p_pl);
  perform public.base_registrar(p_base, 'caixa', public.base_nome_membro(p_base, 'npc', p_npc)
    || ' depositou ' || public.base_moedas_txt(p_t, p_pc, p_pp, p_po, p_pl) || ' no cofre'
    || coalesce(' — ' || nullif(btrim(left(p_motivo, 300)), ''), ''));
  return v;
end $$;

-- Mestre: põe (positivo) ou tira (negativo) sem passar por ficha.
create function public.base_caixa_ajuste(p_base uuid, p_t integer, p_pc integer, p_pp integer, p_po integer, p_pl integer, p_motivo text default '')
returns public.bases language plpgsql security definer set search_path = '' as $$
declare v public.bases;
begin
  if not (select public.eh_mestre()) then raise exception 'só o Mestre ajusta o cofre sem ficha'; end if;
  p_t := coalesce(p_t, 0); p_pc := coalesce(p_pc, 0); p_pp := coalesce(p_pp, 0); p_po := coalesce(p_po, 0); p_pl := coalesce(p_pl, 0);
  if p_t = 0 and p_pc = 0 and p_pp = 0 and p_po = 0 and p_pl = 0 then raise exception 'nenhum valor'; end if;
  v := public.base_caixa_somar(p_base, p_t, p_pc, p_pp, p_po, p_pl);
  perform public.base_registrar(p_base, 'caixa', 'Mestre: '
    || case when p_t * 10 + p_pc + p_pp * 10 + p_po * 100 + p_pl * 1000 >= 0 then 'entrou ' else 'saiu ' end
    || public.base_moedas_txt(p_t, p_pc, p_pp, p_po, p_pl)
    || coalesce(' — ' || nullif(btrim(left(p_motivo, 300)), ''), ''));
  return v;
end $$;

revoke execute on function public.base_caixa_depositar(uuid, text, integer, integer, integer, integer, integer, text) from public, anon;
revoke execute on function public.base_caixa_retirar(uuid, text, text, integer, integer, integer, integer, integer, text) from public, anon;
revoke execute on function public.base_caixa_npc_depositar(uuid, text, integer, integer, integer, integer, integer, text) from public, anon;
revoke execute on function public.base_caixa_ajuste(uuid, integer, integer, integer, integer, integer, text) from public, anon;
grant execute on function public.base_caixa_depositar(uuid, text, integer, integer, integer, integer, integer, text) to authenticated;
grant execute on function public.base_caixa_retirar(uuid, text, text, integer, integer, integer, integer, integer, text) to authenticated;
grant execute on function public.base_caixa_npc_depositar(uuid, text, integer, integer, integer, integer, integer, text) to authenticated;
grant execute on function public.base_caixa_ajuste(uuid, integer, integer, integer, integer, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Bases do usuário (para a página e para o botão da ficha)
-- ---------------------------------------------------------------------------
-- Mestre: todas. Jogador: as bases das equipes em que tem ficha, com as fichas dele.
create function public.minhas_bases()
returns table (id uuid, nome text, equipe_nome text, minhas_fichas text[])
language sql stable security definer set search_path = '' as $$
  select b.id, b.nome, b.equipe_nome,
    coalesce(array(select public.base_minhas_fichas(b.id)), '{}')
  from public.bases b
  where (select public.eh_mestre()) or public.base_eh_membro(b.id)
  order by b.equipe_nome;
$$;

-- funções de leitura: só para logados
revoke execute on function public.base_minhas_fichas(uuid) from public, anon;
revoke execute on function public.base_eh_membro(uuid) from public, anon;
revoke execute on function public.base_pode_ver(uuid) from public, anon;
revoke execute on function public.base_quem(uuid) from public, anon;
revoke execute on function public.base_tem_membro(uuid, text, text) from public, anon;
revoke execute on function public.base_nome_membro(uuid, text, text) from public, anon;
revoke execute on function public.minhas_bases() from public, anon;
grant execute on function public.base_minhas_fichas(uuid) to authenticated;
grant execute on function public.base_eh_membro(uuid) to authenticated;
grant execute on function public.base_pode_ver(uuid) to authenticated;
grant execute on function public.base_quem(uuid) to authenticated;
grant execute on function public.base_tem_membro(uuid, text, text) to authenticated;
grant execute on function public.base_nome_membro(uuid, text, text) to authenticated;
grant execute on function public.minhas_bases() to authenticated;

-- funções de gatilho não são para chamar pela API
revoke execute on function public.base_log_carimbo() from public, anon, authenticated;
revoke execute on function public.base_missoes_carimbo() from public, anon, authenticated;
