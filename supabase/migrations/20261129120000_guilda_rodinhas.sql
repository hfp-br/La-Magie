-- Guilda: o "mestre de rodinhas" (combate_rodinhas) passa a VER as guildas, sem escrever nada.
-- Ele lê o mesmo que um membro lê: a casa, o quadro de missões, quem está fora, o armazém
-- comum, a despensa e as crônicas. Continua fora do alcance dele o que é escondido dos
-- jogadores: as notas do Mestre nas missões (base_missoes_mestre) e os baús pessoais.
-- Só as políticas de LEITURA mudam; as de escrita continuam usando base_pode_ver.

create function public.base_pode_ler(p_base uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.base_pode_ver(p_base) or (select public.eh_rodinhas());
$$;
revoke execute on function public.base_pode_ler(uuid) from public, anon;
grant execute on function public.base_pode_ler(uuid) to authenticated;

drop policy bases_ler on public.bases;
create policy bases_ler on public.bases for select to authenticated
  using ((select public.base_pode_ler(id)));

drop policy base_log_ler on public.base_log;
create policy base_log_ler on public.base_log for select to authenticated
  using ((select public.base_pode_ler(base_id)));

drop policy base_missoes_ler on public.base_missoes;
create policy base_missoes_ler on public.base_missoes for select to authenticated
  using ((select public.base_pode_ler(base_id)));

drop policy base_status_ler on public.base_status;
create policy base_status_ler on public.base_status for select to authenticated
  using ((select public.base_pode_ler(base_id)));

drop policy base_mantimentos_ler on public.base_mantimentos;
create policy base_mantimentos_ler on public.base_mantimentos for select to authenticated
  using ((select public.base_pode_ler(base_id)));

-- armazém comum: também o mestre de rodinhas; baú pessoal continua só do dono e do Mestre
drop policy base_bau_ler on public.base_bau;
create policy base_bau_ler on public.base_bau for select to authenticated
  using ((select public.eh_mestre())
    or (dono_id is null and (select public.base_pode_ler(base_id)))
    or (dono_tipo = 'jogador' and dono_id in (select public.base_minhas_fichas(base_id))));

-- a lista de guildas do topo da página inclui todas para o mestre de rodinhas
create or replace function public.minhas_bases()
returns table (id uuid, nome text, equipe_nome text, minhas_fichas text[])
language sql stable security definer set search_path = '' as $$
  select b.id, b.nome, b.equipe_nome,
    coalesce(array(select public.base_minhas_fichas(b.id)), '{}')
  from public.bases b
  where (select public.eh_mestre()) or public.base_eh_membro(b.id) or (select public.eh_rodinhas())
  order by b.equipe_nome;
$$;
