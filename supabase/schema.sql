-- LeveIPTV — ativação de TVs por MAC/código + painel administrativo
-- Rode este arquivo inteiro no SQL Editor do Supabase (uma vez por projeto).
-- Pode rodar de novo: tabelas, colunas, políticas e funções são atualizadas sem apagar dados.

create extension if not exists pgcrypto;

-- ---------- Tabelas ----------

-- Provedores Xtream (usuário, senha e URL base).
create table if not exists public.servidores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  url_base text not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Listas M3U (link completo da lista, com ou sem EPG).
create table if not exists public.listas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  url text not null,
  epg_url text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null default '',
  -- MAC da TV (AA:BB:CC:DD:EE:FF), DUID ou código TV-XXXXXXXX
  mac_address text not null unique,
  -- Conexão da TV: 'xtream' (servidor + usuário + senha) ou 'm3u' (lista M3U)
  tipo text not null default 'xtream',
  usuario_iptv text,
  senha_iptv text,
  servidor_id uuid references public.servidores(id) on delete restrict,
  lista_id uuid references public.listas(id) on delete restrict,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Bancos criados com o schema anterior (só Xtream): acrescenta as colunas novas.
alter table public.clientes add column if not exists tipo text not null default 'xtream';
alter table public.clientes add column if not exists lista_id uuid references public.listas(id) on delete restrict;
alter table public.clientes alter column usuario_iptv drop not null;
alter table public.clientes alter column senha_iptv drop not null;

alter table public.clientes drop constraint if exists clientes_tipo_check;
alter table public.clientes add constraint clientes_tipo_check check (tipo in ('xtream', 'm3u'));

create index if not exists clientes_servidor_id_idx on public.clientes (servidor_id);
create index if not exists clientes_lista_id_idx on public.clientes (lista_id);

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
alter table public.listas enable row level security;
alter table public.clientes enable row level security;

drop policy if exists "servidores_admin" on public.servidores;
create policy "servidores_admin" on public.servidores
  for all to authenticated using (true) with check (true);

drop policy if exists "listas_admin" on public.listas;
create policy "listas_admin" on public.listas
  for all to authenticated using (true) with check (true);

drop policy if exists "clientes_admin" on public.clientes;
create policy "clientes_admin" on public.clientes
  for all to authenticated using (true) with check (true);

revoke all on public.servidores from anon;
revoke all on public.listas from anon;
revoke all on public.clientes from anon;
grant select, insert, update, delete on public.servidores to authenticated;
grant select, insert, update, delete on public.listas to authenticated;
grant select, insert, update, delete on public.clientes to authenticated;

-- ---------- Ativação da TV (chamada pela chave anon) ----------
-- Devolve a conexão somente da TV cadastrada, ativa e com servidor/lista ativo.
-- tipo = 'xtream' → usuario_iptv, senha_iptv e servidor_url.
-- tipo = 'm3u'    → lista_m3u e epg_url (opcional).

drop function if exists public.ativar_dispositivo(text);

create function public.ativar_dispositivo(p_mac text)
returns table (
  tipo text,
  usuario_iptv text,
  senha_iptv text,
  servidor_url text,
  lista_m3u text,
  epg_url text
)
language sql
security definer
set search_path = public
as $$
  select
    c.tipo,
    c.usuario_iptv,
    c.senha_iptv,
    s.url_base,
    l.url,
    l.epg_url
  from public.clientes c
  left join public.servidores s on s.id = c.servidor_id
  left join public.listas l on l.id = c.lista_id
  where c.mac_address = public.normalizar_mac(p_mac)
    and c.ativo = true
    and (
      (c.tipo = 'm3u' and l.ativo = true)
      or (c.tipo <> 'm3u' and s.ativo = true)
    )
  limit 1;
$$;

revoke all on function public.ativar_dispositivo(text) from public;
grant execute on function public.ativar_dispositivo(text) to anon, authenticated;

-- ---------- Exemplo de servidor e lista (descomente e ajuste) ----------
-- insert into public.servidores (nome, url_base)
-- values ('DNS 1', 'http://whdhehshe.top');
-- insert into public.listas (nome, url, epg_url)
-- values ('Lista principal', 'http://provedor.top/get.php?username=USUARIO&password=SENHA&type=m3u_plus', null);

-- ---------- Projetos e estado de conectividade ----------
-- Um registro por aplicativo do LeveIPTV, com o estado verificado da conexão
-- com o painel de gerenciamento (Supabase). O painel e os scripts gravam aqui
-- com a conta de administrador.

create table if not exists public.projetos (
  id uuid primary key default gen_random_uuid(),
  -- chave curta do app: webos, firetv, tcl, vidaa, roku, web, painel-admin...
  chave text not null unique,
  nome text not null,
  plataforma text not null default '',
  pacote text not null default '',
  -- true = conexão com o painel verificada (ao vivo ou no pacote); false = não verificada
  conectado_painel boolean not null default false,
  -- verificado | implementado_nao_testado | fora_do_escopo
  estado text not null default 'pendente',
  observacao text not null default '',
  atualizado_em timestamptz not null default now()
);

create or replace function public.projetos_antes_de_gravar()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists projetos_antes_de_gravar on public.projetos;
create trigger projetos_antes_de_gravar
  before insert or update on public.projetos
  for each row execute function public.projetos_antes_de_gravar();

alter table public.projetos enable row level security;

drop policy if exists "projetos_admin" on public.projetos;
create policy "projetos_admin" on public.projetos
  for all to authenticated using (true) with check (true);

revoke all on public.projetos from anon;
grant select, insert, update, delete on public.projetos to authenticated;
