-- Backup das fichas de jogador: de hora em hora o banco chama a Edge Function `fichas-backup`,
-- que grava as fichas alteradas no repositório privado La-Magie-segredos (pasta fichas/).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Senha entre o banco e a função, criada aqui e guardada só no Vault.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'fichas_backup') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'fichas_backup', 'Chamada da função fichas-backup');
  end if;
end $$;

create or replace function public.fichas_backup_chave_ok(chave text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets s
    where s.name = 'fichas_backup' and s.decrypted_secret = chave
  );
$$;
revoke all on function public.fichas_backup_chave_ok(text) from public, anon, authenticated;
grant execute on function public.fichas_backup_chave_ok(text) to service_role;

select cron.schedule('fichas-backup', '7 * * * *', $job$
  select net.http_post(
    url := 'https://drkcfrhjgkztdtneuofr.supabase.co/functions/v1/fichas-backup',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-backup-chave', (select decrypted_secret from vault.decrypted_secrets where name = 'fichas_backup')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);
