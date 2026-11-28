-- T$ (tibares) nas fichas (Projeto Players): a moeda principal da campanha.
-- 1) Coluna nova fichas.dinheiro_t (inteiro, padrão 0). Não muda nenhum valor
--    que já existe: as fichas atuais ficam com 0 T$ e as outras moedas iguais.
-- 2) comprar_itens (Loja do Compêndio) passa a contar o T$ na bolsa.
--    Mesma assinatura e mesmo algoritmo; só entra mais uma moeda.
--
-- Valores em peças de cobre: PC = 1, PP = 10, T$ = 10, PO = 100, PL = 1000
-- (tabela do Câmbio: 1 T$ = 1 PP = 10 PC).
-- Ordem de pagamento: PC, PP, T$, PO, PL (menores primeiro, como antes).
-- Troco ao quebrar PO ou PL: volta em T$ (a moeda principal), e o resto em PC.

alter table public.fichas add column if not exists dinheiro_t integer not null default 0;
alter table public.fichas add constraint fichas_dinheiro_t_nao_negativo check (dinheiro_t >= 0) not valid;
alter table public.fichas validate constraint fichas_dinheiro_t_nao_negativo;

create or replace function public.comprar_itens(p_ficha text, p_itens jsonb, p_custo_pc integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  -- índices: 1 = PC, 2 = PP, 3 = T$, 4 = PO, 5 = PL
  v_val constant integer[] := array[1, 10, 10, 100, 1000];
  c integer[];
  v_resto integer;
  v_usar integer;
  v_troco integer;
  i integer;
  j integer;
  v_item jsonb;
begin
  if p_custo_pc is null or p_custo_pc < 0 then raise exception 'custo inválido'; end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) not between 1 and 50 then
    raise exception 'lista de itens inválida';
  end if;
  for v_item in select value from jsonb_array_elements(p_itens) loop
    if jsonb_typeof(v_item) <> 'object' or coalesce(v_item ->> 'nome', '') = '' then raise exception 'item inválido'; end if;
  end loop;

  select array[greatest(0, coalesce(f.dinheiro_pc, 0)), greatest(0, coalesce(f.dinheiro_pp, 0)),
               greatest(0, coalesce(f.dinheiro_t, 0)),
               greatest(0, coalesce(f.dinheiro_po, 0)), greatest(0, coalesce(f.dinheiro_pl, 0))]
    into c
  from public.fichas f
  where f.id = p_ficha and f.owner_id = (select auth.uid())
  for update;
  if c is null then raise exception 'ficha não pertence a quem compra'; end if;

  if c[1] + c[2] * 10 + c[3] * 10 + c[4] * 100 + c[5] * 1000 < p_custo_pc then raise exception 'saldo insuficiente'; end if;

  v_resto := p_custo_pc;
  for i in 1..5 loop
    v_usar := least(c[i], v_resto / v_val[i]);
    c[i] := c[i] - v_usar;
    v_resto := v_resto - v_usar * v_val[i];
  end loop;
  if v_resto > 0 then
    for i in 1..5 loop
      if c[i] > 0 then
        c[i] := c[i] - 1;
        v_troco := v_val[i] - v_resto;
        v_resto := 0;
        -- troco: T$ (índice 3) antes de PP; PP só recebe troco se a moeda quebrada for PP
        for j in reverse i - 1..1 loop
          if j = 2 and i > 3 then continue; end if;
          c[j] := c[j] + v_troco / v_val[j];
          v_troco := v_troco % v_val[j];
        end loop;
        exit;
      end if;
    end loop;
  end if;
  if v_resto > 0 then raise exception 'saldo insuficiente'; end if;

  update public.fichas
     set dinheiro_pc = c[1], dinheiro_pp = c[2], dinheiro_t = c[3], dinheiro_po = c[4], dinheiro_pl = c[5], updated_at = now()
   where id = p_ficha;

  insert into public.entregas_itens (destino_tipo, destino_id, item, remetente_ficha, remetente_nome)
  select 'jogador', p_ficha, value, p_ficha, '' from jsonb_array_elements(p_itens);

  return jsonb_build_object('pc', c[1], 'pp', c[2], 't', c[3], 'po', c[4], 'pl', c[5]);
end $$;

revoke execute on function public.comprar_itens(text, jsonb, integer) from public, anon;
grant execute on function public.comprar_itens(text, jsonb, integer) to authenticated;
