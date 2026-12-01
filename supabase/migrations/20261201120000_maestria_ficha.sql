-- Maestria pela própria ficha (Projeto Players).
-- O dono de uma ficha de jogador pode registrar e apagar maestria da própria
-- ficha. O Mestre continua podendo tudo (gerenciador e fichas de NPC).
-- Nova coluna "origem" diz quem registrou: 'mestre' ou 'jogador' (posta pelo
-- banco, não pelo navegador). Registros antigos ficam 'mestre'.

alter table public.maestria_registro
  add column origem text not null default 'mestre' check (origem in ('mestre', 'jogador'));

create function public.maestria_registro_origem()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.origem := case when public.eh_mestre() then 'mestre' else 'jogador' end;
  new.criado_por := auth.uid();
  return new;
end;
$$;
revoke execute on function public.maestria_registro_origem() from public, anon, authenticated;

create trigger maestria_registro_origem
  before insert on public.maestria_registro
  for each row execute function public.maestria_registro_origem();

create policy maestria_registro_dono_ins on public.maestria_registro for insert to authenticated
  with check (public.maestria_e_dono(alvo_tipo, alvo_id));
create policy maestria_registro_dono_del on public.maestria_registro for delete to authenticated
  using (public.maestria_e_dono(alvo_tipo, alvo_id));
