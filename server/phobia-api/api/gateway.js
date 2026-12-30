/* ==========================================================
   PERSONA // PHOBIA — phobia-api (Vercel + Neon + Blob)
   Substitui o Supabase da campanha sem mudar os sites:
   fala o mesmo "idioma" que a biblioteca supabase-js usa.

   /rest/v1/rpc/<função>   → chama a função SQL (mesmas funções do Supabase)
   /rest/v1/<tabela>?...   → select / insert / update / delete com RLS
   /auth/v1/...            → login do mestre (e-mail + senha, hash bcrypt)
   /storage/v1/...         → imagens no Vercel Blob

   Segurança: cada pedido roda numa transação com o papel
   "anon" ou "authenticated" (como no Supabase), então as mesmas
   políticas de RLS e permissões das funções continuam valendo.
   ========================================================== */
import { Pool, neonConfig } from '@neondatabase/serverless';
import { put, head, del } from '@vercel/blob';
import ws from 'ws';
import crypto from 'node:crypto';

neonConfig.webSocketConstructor = ws;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const JWT_SECRET = process.env.PHOBIA_JWT_SECRET || '';
const ID = /^[a-z_][a-z0-9_]*$/;
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', '__p']);

/* ---------------- utilidades ---------------- */
const b64u = b => Buffer.from(b).toString('base64url');
function sign(payload) {
  const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), p = b64u(JSON.stringify(payload));
  return h + '.' + p + '.' + crypto.createHmac('sha256', JWT_SECRET).update(h + '.' + p).digest('base64url');
}
function verify(tok) {
  if (!tok || !JWT_SECRET) return null;
  const [h, p, s] = String(tok).split('.'); if (!s) return null;
  const want = crypto.createHmac('sha256', JWT_SECRET).update(h + '.' + p).digest('base64url');
  if (want.length !== s.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(s))) return null;
  try { const c = JSON.parse(Buffer.from(p, 'base64url').toString()); return c.exp && c.exp * 1000 < Date.now() ? null : c; } catch { return null; }
}
const qi = s => '"' + s + '"';
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS,HEAD');
  res.setHeader('Access-Control-Allow-Headers', 'apikey,authorization,content-type,x-client-info,prefer,accept,accept-profile,content-profile,range,x-upsert,cache-control,x-supabase-api-version,x-migracao');
  res.setHeader('Access-Control-Expose-Headers', 'content-range,x-total-count');
  res.setHeader('Access-Control-Max-Age', '86400');
}
function send(res, status, body) {
  if (body === undefined) { res.statusCode = status; return res.end(); }
  res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
function pgErr(res, e) {
  const status = e.code === '42501' ? 403 : e.code === 'P0001' ? 400 : e.code === '23505' ? 409 : e.code && /^2/.test(e.code) ? 400 : 400;
  send(res, status, { code: e.code || 'PGRST000', message: e.message, details: e.detail || null, hint: e.hint || null });
}
async function readBody(req) {
  const chunks = []; for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}
function claimsOf(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  const c = m && verify(m[1]);
  return c && c.typ === 'access' ? c : null;
}

/* transação com o papel do pedido (anon / authenticated), como o PostgREST */
async function asRole(claims, fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const role = claims ? 'authenticated' : 'anon';
    const jwt = claims ? { sub: claims.sub, email: claims.email, role, aud: 'authenticated' } : { role };
    await client.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true), set_config('request.jwt.claim.role', $3, true)", [JSON.stringify(jwt), claims ? claims.sub : '', role]);
    await client.query('set local role ' + role);
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) { try { await client.query('rollback'); } catch {} throw e; }
  finally { client.release(); }
}

/* ---------------- RPC ---------------- */
const fnCache = new Map();
async function fnInfo(client, name) {
  if (fnCache.has(name)) return fnCache.get(name);
  const r = await client.query(`
    select p.proname, p.proretset, t.typname, t.typtype,
           coalesce(p.proargnames, '{}') as names,
           coalesce(p.proargmodes::text[], '{}') as modes,
           array(select format_type(x, null) from unnest(p.proargtypes) x) as types
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
     where n.nspname = 'public' and p.proname = $1`, [name]);
  const list = r.rows.map(x => {
    const ins = []; let ti = 0;
    x.names.forEach((nm, i) => { const md = x.modes[i] || 'i'; if (md === 'i' || md === 'b' || md === 'v') ins.push({ name: nm, type: x.types[ti++] }); });
    if (!x.names.length) x.types.forEach(t => ins.push({ name: null, type: t }));
    return { set: x.proretset, ret: x.typname, kind: x.typtype, args: ins };
  });
  fnCache.set(name, list); return list;
}
async function rpc(req, res, name, claims) {
  if (!ID.test(name)) return send(res, 404, { code: 'PGRST202', message: 'Função não encontrada' });
  let args = {};
  if (req.method === 'POST') { const b = await readBody(req); if (b.length) args = JSON.parse(b.toString()); }
  else { const u = new URL(req.url, 'http://x'); u.searchParams.forEach((v, k) => { if (k !== '__p') args[k] = v; }); }
  const keys = Object.keys(args || {});
  const out = await asRole(claims, async c => {
    const list = await fnInfo(c, name);
    const f = list.find(f => keys.every(k => f.args.some(a => a.name === k))) || list[0];
    if (!f) { const e = new Error('Função ' + name + ' não encontrada'); e.code = 'PGRST202'; throw e; }
    const used = f.args.filter(a => a.name && keys.includes(a.name));
    keys.forEach(k => { if (!ID.test(k)) throw Object.assign(new Error('Parâmetro inválido'), { code: '22023' }); });
    const call = 'public.' + qi(name) + '(' + used.map(a => qi(a.name) + ' => r.' + qi(a.name)).join(', ') + ')';
    const from = used.length ? ' from jsonb_to_record($1::jsonb) as r(' + used.map(a => qi(a.name) + ' ' + a.type).join(', ') + ')' : '';
    const params = used.length ? [JSON.stringify(args)] : [];
    if (f.ret === 'void') { await c.query('select ' + call + from, params); return null; }
    if (f.set || f.kind === 'c') {
      const q = 'select coalesce(json_agg(f), \'[]\'::json) as v' + (from ? from + ' cross join lateral ' : ' from ') + call + ' f';
      const v = (await c.query(q, params)).rows[0].v;
      return f.set ? v : (v[0] ?? null);
    }
    return (await c.query('select ' + call + ' as v' + from, params)).rows[0].v;
  });
  if (out === null && req.headers.prefer && /return=minimal/.test(req.headers.prefer)) return send(res, 204);
  send(res, 200, out);
}

/* ---------------- tabelas ---------------- */
function parseSelect(s) {
  if (!s || s === '*') return '*';
  const cols = s.split(',').map(x => x.trim()).filter(Boolean);
  cols.forEach(c => { if (!ID.test(c)) throw Object.assign(new Error('Coluna inválida: ' + c), { code: 'PGRST100' }); });
  return cols.map(qi).join(', ');
}
function parseFilters(u, params) {
  const where = [];
  u.searchParams.forEach((raw, col) => {
    if (RESERVED.has(col)) return;
    if (!ID.test(col)) throw Object.assign(new Error('Filtro inválido'), { code: 'PGRST100' });
    let neg = false, v = raw;
    if (v.startsWith('not.')) { neg = true; v = v.slice(4); }
    const dot = v.indexOf('.'), op = v.slice(0, dot), val = v.slice(dot + 1);
    let sql;
    const P = x => { params.push(x); return '$' + params.length; };
    switch (op) {
      case 'eq': sql = qi(col) + ' = ' + P(val); break;
      case 'neq': sql = qi(col) + ' <> ' + P(val); break;
      case 'gt': sql = qi(col) + ' > ' + P(val); break;
      case 'gte': sql = qi(col) + ' >= ' + P(val); break;
      case 'lt': sql = qi(col) + ' < ' + P(val); break;
      case 'lte': sql = qi(col) + ' <= ' + P(val); break;
      case 'like': sql = qi(col) + '::text like ' + P(val.replace(/\*/g, '%')); break;
      case 'ilike': sql = qi(col) + '::text ilike ' + P(val.replace(/\*/g, '%')); break;
      case 'is': sql = qi(col) + ' is ' + ({ null: 'null', true: 'true', false: 'false' }[val] || 'null'); break;
      case 'in': {
        const items = val.replace(/^\(|\)$/g, '').split(',').map(x => x.trim().replace(/^"|"$/g, ''));
        sql = qi(col) + '::text = any(' + P(items) + '::text[])'; break;
      }
      case 'cs': sql = qi(col) + ' @> ' + P(val); break;
      default: throw Object.assign(new Error('Operador não suportado: ' + op), { code: 'PGRST100' });
    }
    where.push(neg ? 'not (' + sql + ')' : sql);
  });
  return where.length ? ' where ' + where.join(' and ') : '';
}
function parseOrder(s) {
  if (!s) return '';
  return ' order by ' + s.split(',').map(p => {
    const [c, ...mods] = p.split('.');
    if (!ID.test(c)) throw Object.assign(new Error('Ordem inválida'), { code: 'PGRST100' });
    return qi(c) + (mods.includes('desc') ? ' desc' : ' asc') + (mods.includes('nullsfirst') ? ' nulls first' : mods.includes('nullslast') ? ' nulls last' : '');
  }).join(', ');
}
async function table(req, res, name, claims) {
  if (!ID.test(name)) return send(res, 404, { message: 'Tabela não encontrada' });
  const u = new URL(req.url, 'http://x'), params = [];
  const prefer = req.headers.prefer || '', wantRows = /return=representation/.test(prefer) || req.method === 'GET';
  const single = /vnd\.pgrst\.object/.test(req.headers.accept || '');
  const sel = parseSelect(u.searchParams.get('select'));
  const T = 'public.' + qi(name);
  let rows;
  const body = req.method === 'GET' || req.method === 'DELETE' || req.method === 'HEAD' ? null : JSON.parse((await readBody(req)).toString() || 'null');
  rows = await asRole(claims, async c => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      const lim = parseInt(u.searchParams.get('limit') || '', 10), off = parseInt(u.searchParams.get('offset') || '', 10);
      const q = 'select ' + sel + ' from ' + T + parseFilters(u, params) + parseOrder(u.searchParams.get('order')) + (lim >= 0 ? ' limit ' + lim : '') + (off > 0 ? ' offset ' + off : '');
      return (await c.query(q, params)).rows;
    }
    if (req.method === 'POST') {
      const list = Array.isArray(body) ? body : [body];
      const cols = [...new Set(list.flatMap(o => Object.keys(o || {})))];
      cols.forEach(k => { if (!ID.test(k)) throw Object.assign(new Error('Coluna inválida'), { code: 'PGRST100' }); });
      params.push(JSON.stringify(list));
      let q = 'insert into ' + T + ' (' + cols.map(qi).join(', ') + ') select ' + cols.map(qi).join(', ') + ' from json_populate_recordset(null::' + T + ', $1::json)';
      const oc = u.searchParams.get('on_conflict');
      if (/resolution=merge-duplicates/.test(prefer) && oc && oc.split(',').every(x => ID.test(x))) q += ' on conflict (' + oc.split(',').map(qi).join(', ') + ') do update set ' + cols.map(k => qi(k) + ' = excluded.' + qi(k)).join(', ');
      return (await c.query(q + ' returning ' + sel, params)).rows;
    }
    if (req.method === 'PATCH') {
      const cols = Object.keys(body || {});
      cols.forEach(k => { if (!ID.test(k)) throw Object.assign(new Error('Coluna inválida'), { code: 'PGRST100' }); });
      params.push(JSON.stringify(body));
      const q = 'update ' + T + ' set (' + cols.map(qi).join(', ') + ') = (select ' + cols.map(qi).join(', ') + ' from json_populate_record(null::' + T + ', $1::json))' + parseFilters(u, params) + ' returning ' + sel;
      return (await c.query(q, params)).rows;
    }
    if (req.method === 'DELETE') return (await c.query('delete from ' + T + parseFilters(u, params) + ' returning ' + sel, params)).rows;
    throw Object.assign(new Error('Método não suportado'), { code: 'PGRST000' });
  });
  if (single) {
    if (rows.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: 'The result contains ' + rows.length + ' rows', hint: null });
    return send(res, req.method === 'POST' ? 201 : 200, rows[0]);
  }
  res.setHeader('Content-Range', (rows.length ? '0-' + (rows.length - 1) : '*') + '/*');
  if (!wantRows) return send(res, req.method === 'POST' ? 201 : 204);
  send(res, req.method === 'POST' ? 201 : 200, rows);
}

/* ---------------- login (mestre) ---------------- */
function userObj(u) {
  return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.created_at, phone: '', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [], created_at: u.created_at, updated_at: u.created_at };
}
function session(u) {
  const now = Math.floor(Date.now() / 1000), exp = now + 3600;
  return {
    access_token: sign({ typ: 'access', sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', iat: now, exp }),
    token_type: 'bearer', expires_in: 3600, expires_at: exp,
    refresh_token: sign({ typ: 'refresh', sub: u.id, iat: now, exp: now + 60 * 60 * 24 * 60 }),
    user: userObj(u)
  };
}
const authErr = (res, status, code, msg) => send(res, status, { code: status, error_code: code, msg, error: code, error_description: msg });
async function auth(req, res, path) {
  const u = new URL(req.url, 'http://x');
  if (path === 'token' && req.method === 'POST') {
    const b = JSON.parse((await readBody(req)).toString() || '{}'), gt = u.searchParams.get('grant_type');
    if (gt === 'password') {
      const r = await pool.query('select id, email, created_at from auth.users where lower(email) = lower($1) and encrypted_password = extensions.crypt($2, encrypted_password)', [String(b.email || ''), String(b.password || '')]);
      if (!r.rows[0]) return authErr(res, 400, 'invalid_credentials', 'E-mail ou senha incorretos.');
      return send(res, 200, session(r.rows[0]));
    }
    if (gt === 'refresh_token') {
      const c = verify(b.refresh_token);
      if (!c || c.typ !== 'refresh') return authErr(res, 400, 'refresh_token_not_found', 'Sessão expirada. Entre de novo.');
      const r = await pool.query('select id, email, created_at from auth.users where id = $1', [c.sub]);
      if (!r.rows[0]) return authErr(res, 400, 'user_not_found', 'Usuário não existe mais.');
      return send(res, 200, session(r.rows[0]));
    }
    return authErr(res, 400, 'unsupported_grant_type', 'Tipo de login não suportado.');
  }
  if (path === 'logout') return send(res, 204);
  if (path === 'user') {
    const c = claimsOf(req); if (!c) return authErr(res, 401, 'no_authorization', 'Sessão inválida.');
    if (req.method === 'PUT') {
      const b = JSON.parse((await readBody(req)).toString() || '{}');
      if (b.password) {
        if (String(b.password).length < 6) return authErr(res, 422, 'weak_password', 'A senha precisa ter pelo menos 6 caracteres.');
        await pool.query("update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf', 10)) where id = $1", [c.sub, String(b.password)]);
      }
    }
    const r = await pool.query('select id, email, created_at from auth.users where id = $1', [c.sub]);
    return r.rows[0] ? send(res, 200, userObj(r.rows[0])) : authErr(res, 404, 'user_not_found', 'Usuário não encontrado.');
  }
  if (path === 'recover') return authErr(res, 400, 'email_disabled', 'A recuperação por e-mail foi desligada na mudança do Supabase. Para trocar a senha, peça ao Claude.');
  if (path === 'settings') return send(res, 200, { external: { email: true }, disable_signup: true, mailer_autoconfirm: false });
  return authErr(res, 404, 'not_found', 'Rota de login desconhecida.');
}

/* ---------------- imagens ---------------- */
async function storage(req, res, path, claims) {
  const m = /^object\/(public\/)?([a-z0-9_-]+)\/(.+)$/i.exec(path);
  if (!m) return send(res, 404, { statusCode: '404', error: 'not_found', message: 'Arquivo não encontrado' });
  const bucket = m[2], key = m[3];
  if (!/^[a-z0-9_-]+$/i.test(bucket) || key.includes('..')) return send(res, 400, { statusCode: '400', error: 'invalid', message: 'Caminho inválido' });
  if ((req.method === 'GET' || req.method === 'HEAD')) {
    try { const h = await head(bucket + '/' + key); res.statusCode = 302; res.setHeader('Location', h.url); res.setHeader('Cache-Control', 'public, max-age=3600'); return res.end(); }
    catch { return send(res, 404, { statusCode: '404', error: 'not_found', message: 'Arquivo não encontrado' }); }
  }
  if (req.method === 'POST' || req.method === 'PUT') {
    if (!claims) return send(res, 403, { statusCode: '403', error: 'Unauthorized', message: 'Só o mestre envia imagens.' });
    const data = await readBody(req);
    if (data.length > 6 * 1024 * 1024) return send(res, 413, { statusCode: '413', error: 'too_large', message: 'Imagem grande demais (máx. 6 MB).' });
    const type = req.headers['content-type'] || 'application/octet-stream';
    if (!/^image\/(png|jpeg|webp|gif)$/.test(type)) return send(res, 415, { statusCode: '415', error: 'invalid_mime', message: 'Envie PNG, JPG, WEBP ou GIF.' });
    await put(bucket + '/' + key, data, { access: 'public', contentType: type, addRandomSuffix: false, allowOverwrite: req.headers['x-upsert'] === 'true' });
    return send(res, 200, { Key: bucket + '/' + key, Id: key });
  }
  return send(res, 405, { statusCode: '405', error: 'method', message: 'Método não suportado' });
}


/* ---------------- Rewind: envio de imagens com cota (era a Edge Function rewind-media) ---------------- */
const RW = { MAX_FILE: 700000, PLAYER_FILES: 60, PLAYER_BYTES: 15000000, NPC_FILES: 150, NPC_BYTES: 40000000, GLOBAL_BYTES: 800000000 };
const sha256hex = t => crypto.createHash('sha256').update(t).digest('hex');
function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', type: 'image/png' };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: 'webp', type: 'image/webp' };
  return null;
}
async function rwActor(req, token, as) {
  if (as) {
    const c = claimsOf(req); if (!c) throw new Error('SEM_ACESSO');
    const adm = await pool.query('select 1 from public.tanaka_admins where user_id = $1', [c.sub]);
    if (!adm.rows[0]) throw new Error('SEM_ACESSO');
    const npc = await pool.query('select 1 from public.phobia_npcs where id::text = $1', [as]);
    if (!npc.rows[0]) throw new Error('SEM_ACESSO');
    return { id: as, npc: true, gm: true };
  }
  if (!token || token.length < 20) throw new Error('SESSAO_INVALIDA');
  const s = (await pool.query('select player_id, expires_at from public.phobia_sessions where token_hash = $1', [sha256hex(token)])).rows[0];
  if (!s || new Date(s.expires_at) < new Date()) throw new Error('SESSAO_INVALIDA');
  const p = (await pool.query('select id, active from public.phobia_players where id = $1', [s.player_id])).rows[0];
  if (!p || !p.active) throw new Error('SESSAO_INVALIDA');
  return { id: p.id, npc: false, gm: false };
}
async function rewindMedia(req, res) {
  const fail = (code, st = 400) => send(res, st, { error: code });
  if (req.method !== 'POST') return fail('METODO', 405);
  let form;
  try { form = await new Request('http://x', { method: 'POST', headers: { 'content-type': req.headers['content-type'] || '' }, body: await readBody(req) }).formData(); }
  catch { return fail('PEDIDO_INVALIDO'); }
  const action = String(form.get('action') || 'upload');
  let actor;
  try { actor = await rwActor(req, form.get('token'), form.get('as') || null); } catch (e) { return fail(e.message, 401); }
  if (action === 'delete') {
    const id = String(form.get('id') || '');
    const m = (await pool.query('select id, owner_id, path, url from public.rw_media where id::text = $1', [id])).rows[0];
    if (!m) return fail('IMAGEM_INEXISTENTE', 404);
    if (String(m.owner_id) !== String(actor.id) && !actor.gm) return fail('SEM_ACESSO', 403);
    try { await del('rewind/' + m.path); } catch {}
    await pool.query('delete from public.rw_media where id = $1', [m.id]);
    return send(res, 200, { ok: true });
  }
  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') return fail('SEM_ARQUIVO');
  if (file.size <= 0 || file.size > RW.MAX_FILE) return fail('IMAGEM_GRANDE');
  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return fail('FORMATO_INVALIDO');
  const mine = (await pool.query('select count(*)::int n, coalesce(sum(bytes),0)::bigint used from public.rw_media where owner_id::text = $1', [String(actor.id)])).rows[0];
  const n = mine.n, used = Number(mine.used);
  const maxFiles = actor.npc ? RW.NPC_FILES : RW.PLAYER_FILES, maxBytes = actor.npc ? RW.NPC_BYTES : RW.PLAYER_BYTES;
  if (n >= maxFiles || used + bytes.length > maxBytes) return fail('COTA_CHEIA');
  const total = Number((await pool.query('select coalesce(sum(bytes),0)::bigint t from public.rw_media')).rows[0].t);
  if (total + bytes.length > RW.GLOBAL_BYTES) return fail('ESPACO_CHEIO');
  const path = actor.id + '/' + crypto.randomUUID() + '.' + kind.ext;
  let up;
  try { up = await put('rewind/' + path, bytes, { access: 'public', contentType: kind.type, addRandomSuffix: false, cacheControlMaxAge: 31536000 }); }
  catch { return fail('ERRO_ENVIO', 500); }
  const w = Number(form.get('w')) || null, h = Number(form.get('h')) || null;
  const caption = String(form.get('caption') || '').trim().slice(0, 200) || null;
  const album = String(form.get('album') || '') === '1';
  try {
    const row = (await pool.query('insert into public.rw_media (owner_id, path, url, bytes, w, h, caption, in_album) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id, url', [actor.id, path, up.url, bytes.length, w, h, caption, album])).rows[0];
    return send(res, 200, { id: row.id, url: row.url, used: used + bytes.length, max: maxBytes, count: n + 1, maxCount: maxFiles });
  } catch { try { await del(up.url); } catch {} return fail('ERRO_ENVIO', 500); }
}

/* ---------------- migração (uso único, protegida) ---------------- */
async function migrate(req, res) {
  const t = process.env.MIGRACAO_TOKEN || '', h = String(req.headers['x-migracao'] || '');
  if (t.length < 32 || h.length !== t.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(h))) return send(res, 401, { message: 'Não autorizado' });
  const u = new URL(req.url, 'http://x'), body = await readBody(req);
  if (u.searchParams.get('blob')) {
    const r = await put(u.searchParams.get('blob'), body, { access: 'public', contentType: req.headers['content-type'] || 'application/octet-stream', addRandomSuffix: false, allowOverwrite: true });
    return send(res, 200, { url: r.url });
  }
  const client = await pool.connect();
  try { const r = await client.query(body.toString()); const last = Array.isArray(r) ? r[r.length - 1] : r; return send(res, 200, { ok: true, rows: last && last.rows ? last.rows.slice(0, 200) : [] }); }
  catch (e) { return send(res, 400, { ok: false, code: e.code, message: e.message, position: e.position }); }
  finally { client.release(); }
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return send(res, 204);
  const u = new URL(req.url, 'http://x');
  const path = (u.searchParams.get('__p') || '').replace(/^\/+/, '');
  /* a Vercel repete o caminho reescrito como parâmetro "path": tira para não virar filtro */
  u.searchParams.delete('__p');
  if (u.searchParams.getAll('path').some(v => v.replace(/^\/+/, '') === path)) u.searchParams.delete('path');
  req.url = u.pathname + (u.search || '');
  try {
    if (path === 'health') return send(res, 200, { ok: true, servico: 'phobia-api' });
    if (path === '') {
      res.statusCode = 200; res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end('<!doctype html><meta charset="utf-8"><title>phobia-api</title><body style="background:#111;color:#eee;font:15px/1.6 system-ui;display:grid;place-items:center;height:100vh;margin:0"><div style="max-width:440px;padding:24px;border:2px solid #ef2b97"><b style="color:#ef2b97">PERSONA // PHOBIA · phobia-api</b><p>Ponte funcionando ✓</p><p>Esta página é só o motor por trás dos sites. Para jogar, use <a style="color:#58d9ff" href="https://n4nd0-hub.github.io/Ficha-Phobia/">a ficha e o mapa</a>, o <a style="color:#58d9ff" href="https://n4nd0-hub.github.io/Ficha-Phobia/rewind/">Rewind</a> ou a <a style="color:#58d9ff" href="https://n4nd0-hub.github.io/Tanaka-Undergrounds/">loja da Tanaka</a>.</p></div>');
    }
    if (path === '__migrate') return await migrate(req, res);
    const claims = claimsOf(req);
    let m;
    if ((m = /^rest\/v1\/rpc\/([^/]+)$/.exec(path))) return await rpc(req, res, m[1], claims);
    if ((m = /^rest\/v1\/([^/]+)$/.exec(path))) return await table(req, res, m[1], claims);
    if ((m = /^auth\/v1\/(.+)$/.exec(path))) return await auth(req, res, m[1]);
    if ((m = /^storage\/v1\/(.+)$/.exec(path))) return await storage(req, res, m[1], claims);
    if (path === 'functions/v1/rewind-media') return await rewindMedia(req, res);
    if (/^realtime\//.test(path)) return send(res, 404, { message: 'Tempo real indisponível; o site usa verificação periódica.' });
    return send(res, 404, { message: 'Rota desconhecida' });
  } catch (e) {
    if (e && (e.code || e.message)) return pgErr(res, e);
    send(res, 500, { message: 'Erro interno' });
  }
}
