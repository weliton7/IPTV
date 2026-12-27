-- LeveIPTV — ativação de TVs por MAC/código + painel administrativo
-- Rode este arquivo inteiro no SQL Editor do Supabase (uma vez por projeto).

create extension if not exists pgcrypto;

-- ---------- Tabelas ----------

create table if not exists public.servidores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  url_base text not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null default '',
  -- MAC da TV (AA:BB:CC:DD:EE:FF), DUID ou código TV-XXXXXXXX
  mac_address text not null unique,
  usuario_iptv text not null,
  senha_iptv text not null,
  servidor_id uuid references public.servidores(id) on delete restrict,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists clientes_servidor_id_idx on public.clientes (servidor_id);

-- ---------- Normalização do código ----------
-- Maiúsculas e sem espaços. Um MAC (AA:BB:CC:DD:EE:FF ou AA-BB-CC-DD-EE-FF)
-- vira AA:BB:CC:DD:EE:FF; DUID, TV-XXXXXXXX e ATV-XXXXXXXX mantêm o hífen.
-- O app e o painel usam a mesma regra.

create or replace function public.normalizar_mac(valor text)
returns text
language sql
immutable
as $$
  select case
    when upper(regexp_replace(coalesce(valor, ''), '[[:space:]]+', '', 'g'))
         ~ '^[0-9A-F]{2}([:-][0-9A-F]{2}){5}$'
      then replace(upper(regexp_replace(coalesce(valor, ''), '[[:space:]]+', '', 'g')), '-', ':')
    else upper(regexp_replace(coalesce(valor, ''), '[[:space:]]+', '', 'g'))
  end;
$$;

create or replace function public.clientes_antes_de_gravar()
returns trigger
language plpgsql
as $$
begin
  new.mac_address := public.normalizar_mac(new.mac_address);
  if new.mac_address = '' then
    raise exception 'Informe o MAC ou o código do aparelho.' using errcode = '23502';
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists clientes_antes_de_gravar on public.clientes;
create trigger clientes_antes_de_gravar
  before insert or update on public.clientes
  for each row execute function public.clientes_antes_de_gravar();

-- ---------- Regras de acesso (RLS) ----------
-- O painel usa uma conta de administrador (Supabase Auth): só "authenticated"
-- lê e grava as tabelas. "anon" não recebe política, então não consegue ler
-- clientes nem senhas direto pela API REST.

alter table public.servidores enable row level security;
alter table public.clientes enable row level security;

drop policy if exists "servidores_admin" on public.servidores;
create policy "servidores_admin" on public.servidores
  for all to authenticated using (true) with check (true);

drop policy if exists "clientes_admin" on public.clientes;
create policy "clientes_admin" on public.clientes
  for all to authenticated using (true) with check (true);

revoke all on public.servidores from anon;
revoke all on public.clientes from anon;
grant select, insert, update, delete on public.servidores to authenticated;
grant select, insert, update, delete on public.clientes to authenticated;

-- ---------- Ativação da TV (chamada pela chave anon) ----------
-- Devolve as credenciais somente da TV cadastrada, ativa e com servidor ativo.

create or replace function public.ativar_dispositivo(p_mac text)
returns table (usuario_iptv text, senha_iptv text, servidor_url text)
language sql
security definer
set search_path = public
as $$
  select c.usuario_iptv, c.senha_iptv, s.url_base
  from public.clientes c
  join public.servidores s on s.id = c.servidor_id
  where c.mac_address = public.normalizar_mac(p_mac)
    and c.ativo = true
    and s.ativo = true
  limit 1;
$$;

revoke all on function public.ativar_dispositivo(text) from public;
grant execute on function public.ativar_dispositivo(text) to anon, authenticated;

-- ---------- Exemplo de servidor (descomente e ajuste) ----------
-- insert into public.servidores (nome, url_base)
-- values ('DNS 1', 'http://whdhehshe.top');
