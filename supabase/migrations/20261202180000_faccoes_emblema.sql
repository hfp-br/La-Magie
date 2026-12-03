-- Facções: brasão montável (bandeira + divisão + cores + até 4 símbolos com
-- tamanho e posição). Só adiciona uma coluna; facções antigas ficam com
-- emblema nulo e a página monta o brasão a partir de brasao/cor como antes.
alter table public.faccoes
  add column emblema jsonb
  check (emblema is null or (jsonb_typeof(emblema) = 'object' and pg_column_size(emblema) <= 4000));
