-- ==========================================================
-- PERSONA // PHOBIA — mesa.sql
-- Mesa online: o mestre cria, os jogadores entram pelo convite.
--
-- • Ninguém lê as tabelas direto (RLS ligado, sem políticas):
--   tudo passa pelas funções mesa_*, que conferem o token.
-- • Cada mesa tem um contador "rev". Toda mudança pega o próximo
--   número com a linha da mesa travada, então quem pergunta
--   "o que mudou desde o rev N?" nunca perde nada.
-- • O dinheiro mora aqui (mesa_membros.saldo), não na ficha.
-- • Pode rodar de novo sem apagar dados.
-- ==========================================================

create table if not exists public.mesas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nome text not null check (char_length(nome) between 1 and 60),
  rev bigint not null default 1,
  campanha boolean not null default false,
  trancada boolean not null default false,
  criado_em timestamptz not null default now(),
  usado_em timestamptz not null default now()
);
create table if not exists public.mesa_membros (
  id uuid primary key default gen_random_uuid(),
  mesa_id uuid not null references public.mesas(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 32),
  papel text not null default 'jogador' check (papel in ('mestre', 'jogador')),
  cor text not null default '#ef2b97',
  recuperar_hash text not null unique,
  resumo jsonb not null default '{}',
  saldo bigint not null default 0 check (saldo >= 0),
  aberto boolean not null default true,
  conta_id uuid references public.phobia_players(id) on delete set null,
  onde text, sel text,
  visto_em timestamptz not null default now(),
  fora boolean not null default false,
  rev bigint not null default 1,
  criado_em timestamptz not null default now()
);
create index if not exists mesa_membros_mesa on public.mesa_membros(mesa_id, rev);
create unique index if not exists mesa_membros_nome on public.mesa_membros(mesa_id, lower(nome)) where not fora;
create unique index if not exists mesa_membros_conta on public.mesa_membros(mesa_id, conta_id) where not fora and conta_id is not null;
create table if not exists public.mesa_sessoes (
  token_hash text primary key,
  membro_id uuid not null references public.mesa_membros(id) on delete cascade,
  criado_em timestamptz not null default now()
);
create index if not exists mesa_sessoes_membro on public.mesa_sessoes(membro_id);
create table if not exists public.mesa_fichas (
  membro_id uuid primary key references public.mesa_membros(id) on delete cascade,
  dados jsonb not null,
  versao bigint not null default 1,
  mudou_em timestamptz not null default now()
);
create table if not exists public.mesa_eventos (
  id bigint generated always as identity primary key,
  mesa_id uuid not null references public.mesas(id) on delete cascade,
  rev bigint not null,
  de uuid, para uuid,
  tipo text not null,
  texto text not null,
  privado boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists mesa_eventos_mesa on public.mesa_eventos(mesa_id, rev);
create table if not exists public.mesa_msgs (
  id bigint generated always as identity primary key,
  mesa_id uuid not null references public.mesas(id) on delete cascade,
  rev bigint not null,
  de uuid not null, para uuid,
  texto text not null,
  criado_em timestamptz not null default now()
);
create index if not exists mesa_msgs_mesa on public.mesa_msgs(mesa_id, rev);
create table if not exists public.mesa_envios (
  id uuid primary key,
  mesa_id uuid not null references public.mesas(id) on delete cascade,
  rev bigint not null,
  de uuid not null, para uuid not null,
  tipo text not null check (tipo in ('item', 'dinheiro')),
  dados jsonb not null default '{}',
  valor bigint not null default 0,
  nota text,
  entregue boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists mesa_envios_mesa on public.mesa_envios(mesa_id, rev);
create index if not exists mesa_envios_para on public.mesa_envios(para) where not entregue;
create table if not exists public.mesa_quadros (
  id uuid primary key default gen_random_uuid(),
  mesa_id uuid not null references public.mesas(id) on delete cascade,
  titulo text not null default 'TEORIA',
  por uuid, rev bigint not null, apagado boolean not null default false,
  criado_em timestamptz not null default now()
);
create table if not exists public.mesa_quadro_itens (
  quadro_id uuid not null references public.mesa_quadros(id) on delete cascade,
  id text not null check (id ~ '^[a-z][a-zA-Z0-9]{1,40}$'),
  tipo text not null check (tipo in ('i', 'l')),
  dados jsonb not null default '{}',
  por uuid, rev bigint not null, apagado boolean not null default false,
  primary key (quadro_id, id)
);
create index if not exists mesa_quadro_itens_rev on public.mesa_quadro_itens(quadro_id, rev);
create table if not exists public.mesa_imagens (
  mesa_id uuid not null references public.mesas(id) on delete cascade,
  hash text not null check (hash ~ '^[0-9a-f]{24}$'),
  dados text not null check (char_length(dados) <= 200000 and dados ~ '^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$'),
  criado_em timestamptz not null default now(),
  primary key (mesa_id, hash)
);

do $$ declare t text; begin
  foreach t in array array['mesas','mesa_membros','mesa_sessoes','mesa_fichas','mesa_eventos','mesa_msgs','mesa_envios','mesa_quadros','mesa_quadro_itens','mesa_imagens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- internas ----------
create or replace function public.mesa__hash(p text) returns text language sql immutable set search_path to '' as $f$
  select encode(extensions.digest(coalesce(p, ''), 'sha256'), 'hex') $f$;

create or replace function public.mesa__codigo(n int) returns text language plpgsql volatile set search_path to '' as $f$
declare abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea := extensions.gen_random_bytes(n * 2); s text := ''; i int;
begin
  for i in 0..n-1 loop s := s || substr(abc, ((get_byte(b, i*2) * 256 + get_byte(b, i*2+1)) % 31) + 1, 1); end loop;
  return s;
end $f$;

create or replace function public.mesa__rev(p_mesa uuid) returns bigint language sql volatile set search_path to '' as $f$
  update public.mesas set rev = rev + 1, usado_em = now() where id = p_mesa returning rev $f$;

create or replace function public.mesa__eu(p_token text) returns public.mesa_membros language plpgsql stable security definer set search_path to '' as $f$
declare m public.mesa_membros;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'MESA_SESSAO'; end if;
  select mm.* into m from public.mesa_sessoes s join public.mesa_membros mm on mm.id = s.membro_id
   where s.token_hash = public.mesa__hash(p_token) and not mm.fora;
  if not found then raise exception 'MESA_SESSAO'; end if;
  return m;
end $f$;

create or replace function public.mesa__sessao(p_membro uuid) returns text language plpgsql volatile set search_path to '' as $f$
declare t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into public.mesa_sessoes(token_hash, membro_id) values (public.mesa__hash(t), p_membro);
  delete from public.mesa_sessoes where membro_id = p_membro and token_hash not in
    (select token_hash from public.mesa_sessoes where membro_id = p_membro order by criado_em desc limit 8);
  return t;
end $f$;

create or replace function public.mesa__evento(p_mesa uuid, p_rev bigint, p_de uuid, p_para uuid, p_tipo text, p_texto text, p_priv boolean) returns void
language sql volatile set search_path to '' as $f$
  insert into public.mesa_eventos(mesa_id, rev, de, para, tipo, texto, privado) values (p_mesa, p_rev, p_de, p_para, left(p_tipo, 16), left(p_texto, 240), p_priv) $f$;

create or replace function public.mesa__yen(v bigint) returns text language sql immutable set search_path to '' as $f$
  select '¥' || replace(to_char(v, 'FM999,999,999,990'), ',', '.') $f$;

-- outro membro da mesma mesa
create or replace function public.mesa__outro(p_eu public.mesa_membros, p_id uuid) returns public.mesa_membros language plpgsql stable set search_path to '' as $f$
declare o public.mesa_membros;
begin
  select * into o from public.mesa_membros where id = p_id and mesa_id = p_eu.mesa_id and not fora;
  if not found then raise exception 'MESA_JOGADOR'; end if;
  return o;
end $f$;

-- ---------- criar / entrar ----------
create or replace function public.mesa_criar(p_nome text, p_mestre text) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare v_mesa public.mesas; m public.mesa_membros; rec text := public.mesa__codigo(12);
begin
  if btrim(coalesce(p_nome, '')) = '' or btrim(coalesce(p_mestre, '')) = '' then raise exception 'MESA_NOME'; end if;
  if (select count(*) from public.mesas where criado_em > now() - interval '1 hour') >= 20 then raise exception 'MESA_MUITAS'; end if;
  if (select count(*) from public.mesas) >= 300 then
    delete from public.mesas where usado_em < now() - interval '180 days';
    if (select count(*) from public.mesas) >= 300 then raise exception 'MESA_MUITAS'; end if;
  end if;
  insert into public.mesas(codigo, nome) values (public.mesa__codigo(6), left(btrim(p_nome), 60)) returning * into v_mesa;
  insert into public.mesa_membros(mesa_id, nome, papel, cor, recuperar_hash) values (v_mesa.id, left(btrim(p_mestre), 32), 'mestre', '#ffcf59', public.mesa__hash(rec)) returning * into m;
  perform public.mesa__evento(v_mesa.id, 1, m.id, null, 'mesa', 'abriu a mesa', false);
  return jsonb_build_object('token', public.mesa__sessao(m.id), 'recuperar', rec, 'id', m.id, 'nome', m.nome, 'papel', m.papel, 'mesa', v_mesa.nome, 'codigo', v_mesa.codigo);
end $f$;

create or replace function public.mesa_convite(p_codigo text) returns jsonb language plpgsql stable security definer set search_path to '' as $f$
declare v public.mesas;
begin
  select * into v from public.mesas where codigo = upper(btrim(p_codigo));
  if not found then raise exception 'MESA_CODIGO'; end if;
  return jsonb_build_object('nome', v.nome, 'trancada', v.trancada,
    'mestre', (select nome from public.mesa_membros where mesa_id = v.id and papel = 'mestre' and not fora limit 1),
    'jogadores', (select count(*) from public.mesa_membros where mesa_id = v.id and papel = 'jogador' and not fora));
end $f$;

create or replace function public.mesa_entrar(p_codigo text, p_nome text, p_saldo bigint default 0) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare v public.mesas; m public.mesa_membros; rec text := public.mesa__codigo(12); n int; r bigint;
  cores text[] := array['#ef2b97','#46d9ff','#96ff45','#b47cff','#ff8a3c','#4f7dff','#ff5a5a','#3ee0b0','#ffe14d','#ff9ec7','#9fdcff','#c9a27a'];
begin
  select * into v from public.mesas where codigo = upper(btrim(p_codigo)) for update;
  if not found then raise exception 'MESA_CODIGO'; end if;
  if v.trancada then raise exception 'MESA_TRANCADA'; end if;
  if btrim(coalesce(p_nome, '')) = '' then raise exception 'MESA_NOME'; end if;
  select count(*) into n from public.mesa_membros where mesa_id = v.id and papel = 'jogador' and not fora;
  if n >= 12 then raise exception 'MESA_CHEIA'; end if;
  if exists (select 1 from public.mesa_membros where mesa_id = v.id and not fora and lower(nome) = lower(left(btrim(p_nome), 32))) then raise exception 'MESA_NOME_USADO'; end if;
  r := public.mesa__rev(v.id);
  insert into public.mesa_membros(mesa_id, nome, cor, recuperar_hash, saldo, rev)
    values (v.id, left(btrim(p_nome), 32), cores[(n % 12) + 1], public.mesa__hash(rec), least(greatest(coalesce(p_saldo, 0), 0), 10000000), r) returning * into m;
  perform public.mesa__evento(v.id, r, m.id, null, 'mesa', 'entrou na mesa', false);
  return jsonb_build_object('token', public.mesa__sessao(m.id), 'recuperar', rec, 'id', m.id, 'nome', m.nome, 'papel', m.papel, 'mesa', v.nome, 'codigo', v.codigo);
end $f$;

create or replace function public.mesa_voltar(p_recuperar text) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare m public.mesa_membros; v public.mesas;
begin
  select * into m from public.mesa_membros where recuperar_hash = public.mesa__hash(regexp_replace(upper(coalesce(p_recuperar, '')), '[^A-Z0-9]', '', 'g')) and not fora;
  if not found then raise exception 'MESA_RECUPERAR'; end if;
  select * into v from public.mesas where id = m.mesa_id;
  return jsonb_build_object('token', public.mesa__sessao(m.id), 'id', m.id, 'nome', m.nome, 'papel', m.papel, 'mesa', v.nome, 'codigo', v.codigo);
end $f$;

create or replace function public.mesa_sair(p_token text) returns void language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); r bigint;
begin
  if eu.papel = 'mestre' then delete from public.mesa_sessoes where token_hash = public.mesa__hash(p_token); return; end if;
  r := public.mesa__rev(eu.mesa_id);
  update public.mesa_membros set fora = true, rev = r where id = eu.id;
  delete from public.mesa_sessoes where membro_id = eu.id;
  perform public.mesa__evento(eu.mesa_id, r, eu.id, null, 'mesa', 'saiu da mesa', false);
end $f$;

-- ---------- sincronizar ----------
create or replace function public.mesa_sync(p_token text, p_rev bigint default 0, p_onde text default null, p_sel text default null) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); v public.mesas; gm boolean := eu.papel = 'mestre'; pres jsonb; r jsonb; d bigint := coalesce(p_rev, 0);
begin
  if eu.visto_em < now() - interval '5 seconds' or eu.onde is distinct from left(p_onde, 60) or eu.sel is distinct from left(p_sel, 80) then
    update public.mesa_membros set visto_em = now(), onde = left(p_onde, 60), sel = left(p_sel, 80) where id = eu.id;
  end if;
  select * into v from public.mesas where id = eu.mesa_id;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'on', visto_em > now() - interval '25 seconds', 'onde', case when aberto or gm or id = eu.id then onde end, 'sel', sel, 'ha', extract(epoch from now() - visto_em)::int)), '[]')
    into pres from public.mesa_membros where mesa_id = v.id and not fora;
  if d >= v.rev then return jsonb_build_object('rev', v.rev, 'pres', pres); end if;
  select jsonb_build_object('rev', v.rev, 'pres', pres, 'agora', now(),
    'mesa', jsonb_build_object('id', v.id, 'nome', v.nome, 'codigo', v.codigo, 'campanha', v.campanha, 'trancada', v.trancada),
    'eu', jsonb_build_object('id', eu.id, 'nome', eu.nome, 'papel', eu.papel, 'aberto', eu.aberto, 'saldo', eu.saldo, 'conta', eu.conta_id),
    'membros', coalesce((select jsonb_agg(case when m.fora then jsonb_build_object('id', m.id, 'nome', m.nome, 'cor', m.cor, 'fora', true) else
        jsonb_build_object('id', m.id, 'nome', m.nome, 'papel', m.papel, 'cor', m.cor, 'aberto', m.aberto, 'conta', m.conta_id,
          'pub', case when m.aberto or gm or m.id = eu.id then m.resumo -> 'pub' else jsonb_build_object('nome', m.resumo #> '{pub,nome}', 'foto', m.resumo #> '{pub,foto}') end)
        || case when gm or m.id = eu.id then jsonb_build_object('saldo', m.saldo, 'priv', m.resumo -> 'priv', 'versao', (select f.versao from public.mesa_fichas f where f.membro_id = m.id)) else '{}'::jsonb end end order by m.criado_em)
      from public.mesa_membros m where m.mesa_id = v.id and m.rev > d and (d > 0 or not m.fora
        or exists (select 1 from public.mesa_msgs g where g.mesa_id = v.id and g.de = m.id))), '[]'),
    'eventos', coalesce((select jsonb_agg(x order by x.id) from (select e.id, e.de, e.para, e.tipo, e.texto, e.privado, e.criado_em em from public.mesa_eventos e
      where e.mesa_id = v.id and e.rev > d and (not e.privado or gm or e.de = eu.id or e.para = eu.id) order by e.id desc limit 80) x), '[]'),
    'msgs', coalesce((select jsonb_agg(x order by x.id) from (select g.id, g.de, g.para, g.texto, g.criado_em em from public.mesa_msgs g
      where g.mesa_id = v.id and g.rev > d and (g.para is null or g.para = eu.id or g.de = eu.id) order by g.id desc limit 200) x), '[]'),
    'envios', coalesce((select jsonb_agg(x order by x.em) from (select s.id, s.de, s.para, s.tipo, s.valor, s.nota, s.entregue, s.criado_em em,
          case when s.para = eu.id and not s.entregue then s.dados else jsonb_build_object('nome', s.dados -> 'nome', 'qtd', s.dados -> 'qtd') end dados
        from public.mesa_envios s where s.mesa_id = v.id and (gm or s.de = eu.id or s.para = eu.id) and (s.rev > d or (s.para = eu.id and not s.entregue)) order by s.criado_em desc limit 60) x), '[]'),
    'quadros', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'titulo', q.titulo, 'por', q.por, 'apagado', q.apagado) order by q.criado_em)
      from public.mesa_quadros q where q.mesa_id = v.id and q.rev > d and (d > 0 or not q.apagado)), '[]'),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('q', i.quadro_id, 'id', i.id, 't', i.tipo, 'd', case when i.apagado then null else i.dados end, 'x', i.apagado, 'por', i.por))
      from public.mesa_quadro_itens i join public.mesa_quadros q on q.id = i.quadro_id
      where q.mesa_id = v.id and not q.apagado and i.rev > d and (d > 0 or not i.apagado)), '[]')
  ) into r;
  return r;
end $f$;

-- ---------- ficha ----------
create or replace function public.mesa_ficha_enviar(p_token text, p_ficha jsonb, p_resumo jsonb, p_eventos jsonb default '[]') returns bigint language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); r bigint; e jsonb; n int := 0;
begin
  if pg_column_size(p_resumo) > 40000 or pg_column_size(p_ficha) > 3000000 then raise exception 'MESA_GRANDE'; end if;
  r := public.mesa__rev(eu.mesa_id);
  update public.mesa_membros set resumo = coalesce(p_resumo, resumo), rev = r where id = eu.id;
  if p_ficha is not null and eu.papel = 'jogador' then
    insert into public.mesa_fichas(membro_id, dados) values (eu.id, p_ficha)
      on conflict (membro_id) do update set dados = excluded.dados, versao = public.mesa_fichas.versao + 1, mudou_em = now();
  end if;
  for e in select * from jsonb_array_elements(coalesce(p_eventos, '[]')) loop
    n := n + 1; exit when n > 8;
    if btrim(coalesce(e ->> 'texto', '')) <> '' then
      perform public.mesa__evento(eu.mesa_id, r, eu.id, null, coalesce(e ->> 'tipo', 'ficha'), e ->> 'texto', coalesce((e ->> 'privado')::boolean, false) or not eu.aberto);
    end if;
  end loop;
  delete from public.mesa_eventos where mesa_id = eu.mesa_id and id < (select min(id) from (select id from public.mesa_eventos where mesa_id = eu.mesa_id order by id desc limit 400) z);
  return r;
end $f$;

create or replace function public.mesa_ficha_ver(p_token text, p_membro uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); o public.mesa_membros; f public.mesa_fichas;
begin
  if eu.papel <> 'mestre' and eu.id <> p_membro then raise exception 'MESA_SO_MESTRE'; end if;
  o := public.mesa__outro(eu, p_membro);
  select * into f from public.mesa_fichas where membro_id = o.id;
  if not found then raise exception 'MESA_SEM_FICHA'; end if;
  return jsonb_build_object('nome', o.nome, 'ficha', f.dados, 'versao', f.versao, 'mudou_em', f.mudou_em);
end $f$;

create or replace function public.mesa_opcoes(p_token text, p_aberto boolean) returns void language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); r bigint;
begin r := public.mesa__rev(eu.mesa_id); update public.mesa_membros set aberto = coalesce(p_aberto, aberto), rev = r where id = eu.id; end $f$;

-- ---------- imagens (guardadas uma vez por mesa, pelo hash) ----------
create or replace function public.mesa_img_faltam(p_token text, p_hashes text[]) returns jsonb language plpgsql stable security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token);
begin return coalesce((select jsonb_agg(h) from unnest(p_hashes[1:200]) h where not exists (select 1 from public.mesa_imagens i where i.mesa_id = eu.mesa_id and i.hash = h)), '[]'); end $f$;

create or replace function public.mesa_img_enviar(p_token text, p_hash text, p_dados text) returns void language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token);
begin
  if (select count(*) from public.mesa_imagens where mesa_id = eu.mesa_id) >= 500 then
    delete from public.mesa_imagens i where i.mesa_id = eu.mesa_id and i.criado_em < now() - interval '1 day'
      and not exists (select 1 from public.mesa_membros m left join public.mesa_fichas f on f.membro_id = m.id where m.mesa_id = i.mesa_id and not m.fora and (f.dados::text like '%' || i.hash || '%' or m.resumo::text like '%' || i.hash || '%'))
      and not exists (select 1 from public.mesa_quadro_itens q join public.mesa_quadros b on b.id = q.quadro_id where b.mesa_id = i.mesa_id and not b.apagado and not q.apagado and q.dados::text like '%' || i.hash || '%')
      and not exists (select 1 from public.mesa_envios s where s.mesa_id = i.mesa_id and not s.entregue and s.dados::text like '%' || i.hash || '%');
    if (select count(*) from public.mesa_imagens where mesa_id = eu.mesa_id) >= 500 then raise exception 'MESA_IMAGENS'; end if;
  end if;
  insert into public.mesa_imagens(mesa_id, hash, dados) values (eu.mesa_id, p_hash, p_dados) on conflict do nothing;
end $f$;

create or replace function public.mesa_img_pegar(p_token text, p_hashes text[]) returns jsonb language plpgsql stable security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token);
begin return coalesce((select jsonb_object_agg(hash, dados) from public.mesa_imagens where mesa_id = eu.mesa_id and hash = any(p_hashes[1:15])), '{}'); end $f$;

-- ---------- conversa ----------
create or replace function public.mesa_falar(p_token text, p_texto text, p_para uuid default null) returns bigint language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); r bigint; v bigint;
begin
  if btrim(coalesce(p_texto, '')) = '' then raise exception 'MENSAGEM_VAZIA'; end if;
  if (select count(*) from public.mesa_msgs where de = eu.id and criado_em > now() - interval '1 minute') >= 40 then raise exception 'DEVAGAR'; end if;
  if p_para is not null then perform public.mesa__outro(eu, p_para); end if;
  r := public.mesa__rev(eu.mesa_id);
  insert into public.mesa_msgs(mesa_id, rev, de, para, texto) values (eu.mesa_id, r, eu.id, p_para, left(btrim(p_texto), 2000)) returning id into v;
  return v;
end $f$;

-- ---------- dinheiro e itens ----------
-- p_id vem do aparelho: repetir o mesmo pedido (internet caiu) não envia duas vezes.
create or replace function public.mesa_dinheiro(p_token text, p_id uuid, p_valor bigint, p_para uuid default null, p_nota text default null) returns bigint language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); o public.mesa_membros; r bigint; gm boolean := eu.papel = 'mestre'; v bigint := p_valor; k uuid; nota text := nullif(left(btrim(coalesce(p_nota, '')), 140), '');
begin
  if v is null or v = 0 or abs(v) > 100000000 or (v < 0 and not gm) then raise exception 'MESA_VALOR'; end if;
  if p_para is null and not gm then raise exception 'MESA_JOGADOR'; end if;
  r := public.mesa__rev(eu.mesa_id);  -- trava a mesa: um envio por vez
  if exists (select 1 from public.mesa_envios where id = p_id and mesa_id = eu.mesa_id) then return (select saldo from public.mesa_membros where id = eu.id); end if;
  if not gm then
    if p_para = eu.id then raise exception 'MESA_JOGADOR'; end if;
    update public.mesa_membros set saldo = saldo - v, rev = r where id = eu.id and saldo >= v;
    if not found then raise exception 'MESA_SALDO'; end if;
  end if;
  for o in select * from public.mesa_membros where mesa_id = eu.mesa_id and not fora and papel = 'jogador' and (p_para is null or id = p_para) loop
    k := case when p_para is null then md5(p_id::text || o.id::text)::uuid else p_id end;
    if exists (select 1 from public.mesa_envios where id = k) then continue; end if;
    v := case when p_valor < 0 then -least(-p_valor, o.saldo) else p_valor end;
    if v = 0 then continue; end if;
    update public.mesa_membros set saldo = saldo + v, rev = r where id = o.id;
    insert into public.mesa_envios(id, mesa_id, rev, de, para, tipo, valor, nota, entregue) values (k, eu.mesa_id, r, eu.id, o.id, 'dinheiro', v, nota, true);
    perform public.mesa__evento(eu.mesa_id, r, eu.id, o.id, 'dinheiro', case when v < 0 then 'tirou ' || public.mesa__yen(-v) || ' de ' else 'enviou ' || public.mesa__yen(v) || ' para ' end || o.nome || coalesce(' · ' || nota, ''), true);
  end loop;
  if p_para is not null and not exists (select 1 from public.mesa_membros where id = p_para and mesa_id = eu.mesa_id and papel = 'jogador' and not fora) then raise exception 'MESA_JOGADOR'; end if;
  return (select saldo from public.mesa_membros where id = eu.id);
end $f$;

-- o próprio jogador anota um gasto ou ganho
create or replace function public.mesa_caixa(p_token text, p_id uuid, p_valor bigint, p_nota text default null) returns bigint language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); r bigint; s bigint; nota text := nullif(left(btrim(coalesce(p_nota, '')), 140), '');
begin
  if p_valor is null or p_valor = 0 or abs(p_valor) > 100000000 then raise exception 'MESA_VALOR'; end if;
  r := public.mesa__rev(eu.mesa_id);
  if exists (select 1 from public.mesa_envios where id = p_id and mesa_id = eu.mesa_id) then return (select saldo from public.mesa_membros where id = eu.id); end if;
  update public.mesa_membros set saldo = saldo + p_valor, rev = r where id = eu.id and saldo + p_valor >= 0 returning saldo into s;
  if not found then raise exception 'MESA_SALDO'; end if;
  insert into public.mesa_envios(id, mesa_id, rev, de, para, tipo, valor, nota, entregue) values (p_id, eu.mesa_id, r, eu.id, eu.id, 'dinheiro', p_valor, nota, true);
  perform public.mesa__evento(eu.mesa_id, r, eu.id, null, 'dinheiro', case when p_valor < 0 then 'gastou ' || public.mesa__yen(-p_valor) else 'recebeu ' || public.mesa__yen(p_valor) end || coalesce(' · ' || nota, ''), true);
  return s;
end $f$;

create or replace function public.mesa_item(p_token text, p_id uuid, p_dados jsonb, p_para uuid default null, p_nota text default null) returns void language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); o public.mesa_membros; r bigint; k uuid; nm text := left(btrim(coalesce(p_dados ->> 'nome', '')), 90); q int := greatest(1, least(9999, coalesce((p_dados ->> 'qtd')::int, 1))); n int := 0;
begin
  if nm = '' or pg_column_size(p_dados) > 30000 then raise exception 'MESA_ITEM'; end if;
  if p_para is null and eu.papel <> 'mestre' then raise exception 'MESA_JOGADOR'; end if;
  if p_para = eu.id then raise exception 'MESA_JOGADOR'; end if;
  r := public.mesa__rev(eu.mesa_id);
  if exists (select 1 from public.mesa_envios where id = p_id and mesa_id = eu.mesa_id) then return; end if;
  if (select count(*) from public.mesa_envios where de = eu.id and not entregue) >= 200 then raise exception 'DEVAGAR'; end if;
  for o in select * from public.mesa_membros where mesa_id = eu.mesa_id and not fora and papel = 'jogador' and id <> eu.id and (p_para is null or id = p_para) loop
    k := case when p_para is null then md5(p_id::text || o.id::text)::uuid else p_id end; n := n + 1;
    if exists (select 1 from public.mesa_envios where id = k) then continue; end if;
    insert into public.mesa_envios(id, mesa_id, rev, de, para, tipo, dados, nota) values (k, eu.mesa_id, r, eu.id, o.id, 'item', p_dados || jsonb_build_object('nome', nm, 'qtd', q), nullif(left(btrim(coalesce(p_nota, '')), 140), ''));
    perform public.mesa__evento(eu.mesa_id, r, eu.id, o.id, 'item', 'enviou ' || nm || case when q > 1 then ' ×' || q else '' end || ' para ' || o.nome, not eu.aberto or not o.aberto);
  end loop;
  if n = 0 then raise exception 'MESA_JOGADOR'; end if;
end $f$;

create or replace function public.mesa_receber(p_token text, p_ids uuid[]) returns void language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); r bigint;
begin
  r := public.mesa__rev(eu.mesa_id);
  update public.mesa_envios set entregue = true, rev = r where id = any(p_ids) and para = eu.id and tipo = 'item' and not entregue;
  delete from public.mesa_envios where mesa_id = eu.mesa_id and entregue and criado_em < now() - interval '60 days';
end $f$;

-- ---------- quadros de teorias ----------
create or replace function public.mesa_quadro_criar(p_token text, p_titulo text) returns uuid language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); r bigint; v uuid; t text := coalesce(nullif(left(btrim(coalesce(p_titulo, '')), 48), ''), 'TEORIA');
begin
  if (select count(*) from public.mesa_quadros where mesa_id = eu.mesa_id and not apagado) >= 12 then raise exception 'MESA_QUADROS'; end if;
  r := public.mesa__rev(eu.mesa_id);
  insert into public.mesa_quadros(mesa_id, titulo, por, rev) values (eu.mesa_id, t, eu.id, r) returning id into v;
  perform public.mesa__evento(eu.mesa_id, r, eu.id, null, 'quadro', 'abriu o quadro “' || t || '”', false);
  return v;
end $f$;

create or replace function public.mesa_quadro_mexer(p_token text, p_quadro uuid, p_itens jsonb default '[]', p_titulo text default null) returns bigint language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); q public.mesa_quadros; r bigint; e jsonb;
begin
  select * into q from public.mesa_quadros where id = p_quadro and mesa_id = eu.mesa_id and not apagado;
  if not found then raise exception 'MESA_QUADRO'; end if;
  if jsonb_array_length(coalesce(p_itens, '[]')) > 400 then raise exception 'MESA_GRANDE'; end if;
  r := public.mesa__rev(eu.mesa_id);
  if p_titulo is not null then update public.mesa_quadros set titulo = left(p_titulo, 48), rev = r where id = q.id; end if;
  for e in select * from jsonb_array_elements(coalesce(p_itens, '[]')) loop
    if pg_column_size(e -> 'd') > 12000 then raise exception 'MESA_GRANDE'; end if;
    insert into public.mesa_quadro_itens(quadro_id, id, tipo, dados, por, rev, apagado)
      values (q.id, e ->> 'id', case when e ->> 't' = 'l' then 'l' else 'i' end, case when coalesce((e ->> 'x')::boolean, false) then '{}'::jsonb else coalesce(e -> 'd', '{}') end, eu.id, r, coalesce((e ->> 'x')::boolean, false))
      on conflict (quadro_id, id) do update set dados = excluded.dados, por = excluded.por, rev = excluded.rev, apagado = excluded.apagado;
  end loop;
  if (select count(*) from public.mesa_quadro_itens where quadro_id = q.id and not apagado) > 600 then raise exception 'MESA_GRANDE'; end if;
  return r;
end $f$;

create or replace function public.mesa_quadro_apagar(p_token text, p_quadro uuid) returns void language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); q public.mesa_quadros; r bigint;
begin
  select * into q from public.mesa_quadros where id = p_quadro and mesa_id = eu.mesa_id and not apagado;
  if not found then return; end if;
  if eu.papel <> 'mestre' and q.por is distinct from eu.id then raise exception 'MESA_SO_MESTRE'; end if;
  r := public.mesa__rev(eu.mesa_id);
  update public.mesa_quadros set apagado = true, rev = r where id = q.id;
  perform public.mesa__evento(eu.mesa_id, r, eu.id, null, 'quadro', 'apagou o quadro “' || q.titulo || '”', false);
end $f$;

-- ---------- mestre ----------
create or replace function public.mesa_mestre(p_token text, p_acao text, p_alvo uuid default null, p_texto text default null) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); o public.mesa_membros; r bigint; c text;
begin
  if eu.papel <> 'mestre' then raise exception 'MESA_SO_MESTRE'; end if;
  if p_acao = 'encerrar' then delete from public.mesas where id = eu.mesa_id; return '{}'; end if;
  r := public.mesa__rev(eu.mesa_id);
  if p_acao = 'nome' then update public.mesas set nome = left(btrim(p_texto), 60) where id = eu.mesa_id and btrim(coalesce(p_texto, '')) <> '';
  elsif p_acao = 'trancar' then update public.mesas set trancada = not trancada where id = eu.mesa_id;
  elsif p_acao = 'convite' then c := public.mesa__codigo(6); update public.mesas set codigo = c where id = eu.mesa_id; return jsonb_build_object('codigo', c);
  elsif p_acao = 'aviso' then
    if btrim(coalesce(p_texto, '')) = '' then raise exception 'MENSAGEM_VAZIA'; end if;
    perform public.mesa__evento(eu.mesa_id, r, eu.id, null, 'aviso', btrim(p_texto), false);
  else
    o := public.mesa__outro(eu, p_alvo);
    if p_acao = 'remover' and o.papel = 'jogador' then
      update public.mesa_membros set fora = true, rev = r where id = o.id; delete from public.mesa_sessoes where membro_id = o.id;
      perform public.mesa__evento(eu.mesa_id, r, eu.id, null, 'mesa', 'tirou ' || o.nome || ' da mesa', false);
    elsif p_acao = 'codigo' then
      c := public.mesa__codigo(12); update public.mesa_membros set recuperar_hash = public.mesa__hash(c) where id = o.id;
      return jsonb_build_object('recuperar', c);
    else raise exception 'MESA_ACAO'; end if;
  end if;
  return '{}';
end $f$;

-- ---------- Messenger e Rewind ----------
-- só o Narrador da campanha (login do Portal) liga uma mesa às contas do Messenger e do Rewind.
create or replace function public.mesa_ligar(p_token text) returns void language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); r bigint;
begin
  if eu.papel <> 'mestre' or not public.tanaka_is_admin() then raise exception 'SO_NARRADOR'; end if;
  r := public.mesa__rev(eu.mesa_id); update public.mesas set campanha = true where id = eu.mesa_id;
  perform public.mesa__evento(eu.mesa_id, r, eu.id, null, 'mesa', 'ligou o Messenger e o Rewind à mesa', false);
end $f$;

create or replace function public.mesa_conta(p_token text, p_msg text default null) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token); p public.phobia_players; pid uuid; tok text; r bigint;
begin
  if eu.papel <> 'jogador' or not (select campanha from public.mesas where id = eu.mesa_id) then raise exception 'MESA_SEM_CAMPANHA'; end if;
  pid := eu.conta_id;
  if p_msg is not null then
    pid := public.phobia__player(p_msg);
    if exists (select 1 from public.mesa_membros where mesa_id = eu.mesa_id and conta_id = pid and id <> eu.id and not fora) then raise exception 'MESA_CONTA_USADA'; end if;
  elsif pid is null then
    if exists (select 1 from public.phobia_players where lower(name) = lower(eu.nome)) then raise exception 'MESA_CONTA_EXISTE'; end if;
    insert into public.phobia_players(name, pin_hash, color) values (eu.nome, extensions.crypt(encode(extensions.gen_random_bytes(18), 'hex'), extensions.gen_salt('bf')), eu.cor) returning id into pid;
  end if;
  select * into p from public.phobia_players where id = pid and active;
  if not found then raise exception 'MESA_CONTA_EXISTE'; end if;
  if eu.conta_id is distinct from pid then r := public.mesa__rev(eu.mesa_id); update public.mesa_membros set conta_id = pid, rev = r where id = eu.id; end if;
  if p_msg is not null then return jsonb_build_object('token', p_msg, 'id', p.id, 'name', p.name); end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.phobia_sessions(token_hash, player_id) values (encode(extensions.digest(tok, 'sha256'), 'hex'), pid);
  return jsonb_build_object('token', tok, 'id', p.id, 'name', p.name);
end $f$;

create or replace function public.mesa_rewind(p_token text) returns jsonb language plpgsql stable security definer set search_path to '' as $f$
declare eu public.mesa_membros := public.mesa__eu(p_token);
begin
  if not (select campanha from public.mesas where id = eu.mesa_id) then return '[]'; end if;
  return coalesce((select jsonb_agg(x order by x.em desc) from (
    select po.id, coalesce(m.nome, n.name, pl.name, '?') quem, coalesce(m.cor, n.color, pl.color) cor, left(po.body, 220) texto, t.title topico, c.name comunidade, po.created_at em
      from public.rw_posts po join public.rw_topics t on t.id = po.topic_id join public.rw_communities c on c.id = t.community_id
      left join public.mesa_membros m on m.conta_id = po.author_id and m.mesa_id = eu.mesa_id and not m.fora
      left join public.phobia_npcs n on n.id = po.author_id left join public.phobia_players pl on pl.id = po.author_id
     order by po.id desc limit 20) x), '[]');
end $f$;

-- ---------- permissões: só as funções públicas ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mesa\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not like 'mesa\_\_%' then execute format('grant execute on function %s to anon, authenticated', f.sig); end if;
  end loop;
end $$;
