/* ==========================================================
   PERSONA // PHOBIA — mesa.js   (botão MESA)
   O lugar do grupo: o mestre cria a mesa e manda o convite, os
   jogadores entram e todo mundo se vê mexendo nas coisas.

   • Fala só com as funções mesa_* do phobia-api
     (server/phobia-api/sql/mesa.sql). Sem websocket: pergunta
     "o que mudou desde o rev N?" a cada 1,5 s com a mesa ou um
     quadro da mesa aberto, e a cada 4 s no resto da ficha.
   • A ficha continua salva no navegador. Para a mesa vai uma cópia
     (só o mestre abre) e um resumo (PV, PM, foto) para o grupo.
     Notas, notas do mapa e quadros particulares NÃO vão.
   • Dinheiro mora no servidor. Itens saem de uma ficha e entram na
     outra; o que está no meio do caminho fica anotado em
     charSheet.mesaFila até o servidor confirmar.
   ========================================================== */
(function () {
  'use strict';
  if (window.PhobiaMesa) return;
  var API = 'https://phobia-api.vercel.app', KEY = 'phobia-mesa-v1', MSG = 'phobia-msg-session';
  var VER = window.PHOBIA_VER_FICHA || null;

  /* ---------- ajudantes ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function E(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function yen(n) { return '¥' + Number(n || 0).toLocaleString('pt-BR'); }
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) { return (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16); }); }
  function sfx(k) { try { window.PhobiaSfx && PhobiaSfx.play(k, 0); } catch (e) {} }
  function say(t) { try { toast(t); } catch (e) {} }
  function okImg(s) { return /^data:image\/(png|jpeg|webp|gif);base64,/.test(String(s || '')); }
  function hora(s) { var d = new Date(s), h = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); return d.toDateString() === new Date().toDateString() ? h : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + h; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var ERR = {
    MESA_SESSAO: 'Você não está mais nesta mesa neste aparelho. Entre de novo com o seu código pessoal.', MESA_CODIGO: 'Não existe mesa com esse código. Confira o convite.',
    MESA_TRANCADA: 'O mestre trancou a mesa. Peça para ele abrir.', MESA_CHEIA: 'A mesa já tem 12 jogadores.', MESA_NOME: 'Preencha o nome.',
    MESA_NOME_USADO: 'Já tem alguém com esse nome na mesa. Se for você em outro aparelho, use "Já faço parte".', MESA_RECUPERAR: 'Código pessoal não encontrado. O mestre pode gerar outro para você.',
    MESA_MUITAS: 'Muitas mesas criadas agora há pouco. Tente daqui a uma hora.', MESA_SALDO: 'Não tem dinheiro suficiente.', MESA_VALOR: 'Digite um valor maior que zero.',
    MESA_JOGADOR: 'Esse jogador não está mais na mesa.', MESA_ITEM: 'Dê um nome ao item.', MESA_GRANDE: 'Isso ficou grande demais para enviar.', MESA_SO_MESTRE: 'Só o mestre pode fazer isso.',
    MESA_SEM_FICHA: 'Esse jogador ainda não mandou a ficha. Ela sobe sozinha quando ele abrir o site.', MESA_QUADROS: 'A mesa já tem 12 quadros. Apague um antes.', MESA_QUADRO: 'Esse quadro foi apagado.',
    MESA_IMAGENS: 'A mesa chegou ao limite de imagens.', MESA_CONTA_USADA: 'Outra pessoa da mesa já usa essa conta do Messenger.', SO_NARRADOR: 'Entre no Portal do Narrador com o seu login primeiro.',
    DEVAGAR: 'Calma! Muitos envios seguidos.', MENSAGEM_VAZIA: 'Escreva alguma coisa.', LOGIN_INVALIDO: 'PIN incorreto.', LOGIN_BLOQUEADO: 'Muitas tentativas. Espere 5 minutos.'
  };
  async function rpc(name, args, auth) {
    if (window.PHOBIA_ONLINE === false) { var o = new Error(window.PHOBIA_OFFLINE_MSG || 'Serviço em pausa.'); o.code = 'REDE'; throw o; }
    var r, t, j = null, h = { 'Content-Type': 'application/json' }; if (auth) h.Authorization = 'Bearer ' + auth;
    try { r = await fetch(API + '/rest/v1/rpc/' + name, { method: 'POST', headers: h, body: JSON.stringify(args || {}) }); t = await r.text(); }
    catch (e) { e = new Error('Sem conexão com a mesa.'); e.code = 'REDE'; throw e; }
    try { j = t ? JSON.parse(t) : null; } catch (e) {}
    if (!r.ok) { var m = (j && j.message) || '', x = new Error(ERR[m] || (r.status >= 500 || !j ? 'O servidor da mesa não respondeu.' : 'Não deu certo: ' + m)); x.code = r.status >= 500 || !j ? 'REDE' : m; throw x; }
    return j;
  }
  function call(name, args) { var s = sess(); return rpc(name, Object.assign({ p_token: s && s.token }, args)); }

  /* ---------- quem sou eu neste navegador ---------- */
  var M = { cur: '', list: [] };
  try { var m0 = JSON.parse(localStorage.getItem(KEY) || 'null'); if (m0 && Array.isArray(m0.list)) M = m0; } catch (e) {}
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) {} }
  function sess() { return M.list.find(function (s) { return s.id === M.cur; }) || null; }
  function fichaId() { try { return (state.saveMeta && state.saveMeta.fichaId) || ''; } catch (e) { return ''; } }
  function gm() { var s = sess(); return !!s && s.papel === 'mestre'; }
  /* a mesa pertence a UMA ficha: com outra ficha aberta, nada é enviado nem recebido */
  function fichaOk() { var s = sess(); return !!s && (s.papel === 'mestre' || !s.ficha || s.ficha === fichaId()); }

  var D = null, net = 'ok';
  function zero() { D = { rev: 0, mesa: {}, eu: {}, membros: {}, eventos: [], msgs: [], envios: {}, quadros: {}, pres: {}, rewind: null }; SH = {}; }
  var SH = {};
  zero();
  function me() { return D.eu.id; }
  function membro(id) { return D.membros[id] || { nome: 'Alguém', cor: '#888' }; }
  function gente(f) { return Object.keys(D.membros).map(function (k) { return D.membros[k]; }).filter(function (x) { return !x.fora && (!f || f(x)); }); }
  function jogadores() { return gente(function (x) { return x.papel === 'jogador'; }); }
  function on(id) { return id === me() || !!(D.pres[id] && D.pres[id].on); }
  function nomeDe(id) { return id === me() ? 'Você' : membro(id).nome; }

  /* ==========================================================
     IMAGENS: cada uma sobe uma vez, guardada pelo hash
     ========================================================== */
  var IMG = {}, HK = new Map(), sent = new Set(), want = new Set(), wantT = 0;
  async function sha(t) { var b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))); return Array.from(b.slice(0, 12)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }
  async function encolhe(src, max) {
    var img = new Image(); img.src = src; await img.decode();
    var q = .82, d = '';
    for (var i = 0; i < 5; i++) {
      var s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      d = c.toDataURL('image/webp', q); if (d.indexOf('data:image/webp') !== 0) d = c.toDataURL('image/jpeg', q);
      if (d.length < 150000) return d; max *= .75; q -= .06;
    }
    return d.length < 195000 ? d : '';
  }
  function ikey(src, max) { return src.length + ':' + src.slice(60, 100) + src.slice(-60) + ':' + (max || 0); }
  function hashSync(src, max) { return HK.get(ikey(src, max)); }
  async function hashImg(src, max) {
    if (!okImg(src)) return ''; var k = ikey(src, max); if (HK.has(k)) return HK.get(k);
    var h = '';
    try { var d = max || src.length > 150000 ? await encolhe(src, max || 900) : src; if (d) { h = await sha(d); IMG[h] = d; } } catch (e) {}
    HK.set(k, h); return h;
  }
  async function subir(hs) {
    hs = Array.from(new Set(hs)).filter(function (h) { return h && !sent.has(h) && IMG[h]; }); if (!hs.length) return;
    var falta = await call('mesa_img_faltam', { p_hashes: hs });
    for (var i = 0; i < falta.length; i++) await call('mesa_img_enviar', { p_hash: falta[i], p_dados: IMG[falta[i]] });
    hs.forEach(function (h) { sent.add(h); });
  }
  async function pegar(hs, chamar) {
    hs = Array.from(new Set(hs)).filter(function (h) { return /^[0-9a-f]{24}$/.test(h) && IMG[h] === undefined; });
    for (var i = 0; i < hs.length; i += 12) { var p = hs.slice(i, i + 12), r = await (chamar || call)('mesa_img_pegar', { p_hashes: p }); p.forEach(function (h) { IMG[h] = okImg(r[h]) ? r[h] : ''; if (IMG[h]) sent.add(h); }); }
  }
  function img(h) {   /* devolve na hora se já tem; senão busca e repinta */
    if (!h) return ''; if (IMG[h] !== undefined) return IMG[h]; want.add(h);
    clearTimeout(wantT); wantT = setTimeout(function () { var l = Array.from(want); want.clear(); pegar(l).then(function () { paint(); mapa(); }).catch(function () {}); }, 120);
    return '';
  }

  /* ==========================================================
     MINHA FICHA → MESA
     ========================================================== */
  function num(v, f) { return v === null || v === '' || v === undefined || !isFinite(v) ? f : Number(v); }
  function itens() {
    var cs = state.charSheet, o = [];
    ((cs.backpack || {}).items || []).forEach(function (i) { if (num(i.qty, 0) > 0) o.push({ o: 'mochila', id: i.id, nome: i.name || 'Item', qtd: num(i.qty, 1), efeito: i.effect || '', cat: i.category }); });
    ((cs.equipment || {}).items || []).forEach(function (i) { if (num(i.qty, 1) > 0) o.push({ o: 'equip', id: i.id, nome: i.name || 'Equipamento', qtd: num(i.qty, 1), efeito: '', cat: i.type, img: i.imageData, posto: Object.keys(cs.equipment.slots || {}).some(function (k) { return cs.equipment.slots[k] === i.id; }) }); });
    return o;
  }
  async function resumo() {
    var cs = state.charSheet, p = cs.profile || {}, c = {}; try { c = calculateSheet(); } catch (e) {}
    var foto = await hashImg(cs.photoData, 260), L = itens();
    return {
      pub: { nome: String(p.name || p.codename || '').slice(0, 40), cod: String(p.codename || '').slice(0, 40), foto: foto, cnv: num(cs.cnv, 1), pnv: num(cs.pnv, 1), pv: num(cs.resources.pvCurrent, c.pvMax || 0), pvMax: num(c.pvMax, 0), pm: num(cs.resources.pmCurrent, c.pmMax || 0), pmMax: num(c.pmMax, 0), int: num(cs.integrity, 50), banda: String(p.band || '').slice(0, 40), instr: String(p.mainInstrument || '').slice(0, 40) },
      priv: { arcana: String(p.arcana || '').slice(0, 40), persona: String(p.persona || '').slice(0, 40), attrs: ['FOR', 'MAG', 'TEC', 'AGI', 'VIT', 'SOR'].map(function (k) { return [k, num(c[k], 0)]; }),
        itens: L.slice(0, 60).map(function (i) { return [i.nome.slice(0, 60), i.qtd]; }), equip: L.filter(function (i) { return i.posto; }).map(function (i) { return i.nome.slice(0, 60); }),
        laços: ((cs.bonds || {}).items || []).filter(function (b) { return b.name; }).slice(0, 30).map(function (b) { return [String(b.name).slice(0, 40), num(b.level, 0)]; }) }
    };
  }
  function diff(a, b) {
    var o = []; if (!a || !b || !a.pub || !a.priv) return o; function p(t, k) { o.push({ texto: t, tipo: k || 'ficha' }); }
    if (a.pub.pv !== b.pub.pv) p('PV ' + a.pub.pv + ' → ' + b.pub.pv + (b.pub.pv <= 0 ? ' · CAIU!' : ''), 'pv');
    if (a.pub.pm !== b.pub.pm) p('PM ' + a.pub.pm + ' → ' + b.pub.pm, 'pm');
    if (a.pub.cnv !== b.pub.cnv) p('foi para o CNv ' + b.pub.cnv, 'nivel'); if (a.pub.pnv !== b.pub.pnv) p('foi para o PNv ' + b.pub.pnv, 'nivel');
    if (a.pub.int !== b.pub.int) p('Integridade ' + a.pub.int + '% → ' + b.pub.int + '%');
    b.priv.equip.filter(function (x) { return a.priv.equip.indexOf(x) < 0; }).forEach(function (x) { p('equipou ' + x, 'item'); });
    var qa = {}, qb = {}, c = []; a.priv.itens.forEach(function (x) { qa[x[0]] = (qa[x[0]] || 0) + x[1]; }); b.priv.itens.forEach(function (x) { qb[x[0]] = (qb[x[0]] || 0) + x[1]; });
    Object.keys(Object.assign({}, qa, qb)).forEach(function (k) { var d = (qb[k] || 0) - (qa[k] || 0); if (d) c.push((d > 0 ? '+' : '−') + Math.abs(d) + ' ' + k); });
    if (c.length) p('Mochila: ' + c.slice(0, 5).join(', ') + (c.length > 5 ? '…' : ''), 'item');
    var la = {}; a.priv.laços.forEach(function (x) { la[x[0]] = x[1]; }); b.priv.laços.forEach(function (x) { if (la[x[0]] !== undefined && la[x[0]] !== x[1]) p('vínculo com ' + x[0] + ': rank ' + x[1], 'nivel'); });
    return o;
  }
  /* cópia da ficha para o mestre, com as imagens trocadas por "img:<hash>" */
  async function copia() {
    var s = JSON.parse(JSON.stringify(state)), hs = [];
    ['page', 'workspace', 'lastNavPage', 'selected', 'mapMode', 'layer', 'time', 'mode', 'saveMeta', 'notes', 'mapNotes', 'mediaPlayer', 'mapAppearance', 'unlockHashes'].forEach(function (k) { delete s[k]; });
    ['caseBoards', 'caseBoard', 'mesaFila', 'sheetSection'].forEach(function (k) { delete s.charSheet[k]; });
    async function anda(o) { for (var k in o) { var v = o[k]; if (typeof v === 'string') { if (v.length > 200 && v.slice(0, 5) === 'data:') { var h = await hashImg(v); o[k] = h ? 'img:' + h : ''; if (h) hs.push(h); } } else if (v && typeof v === 'object') await anda(v); } }
    await anda(s); return { s: s, hs: hs };
  }
  var pushT = 0, pushing = false, lastFicha = '', quieto = false;
  function mudou() { if (!sess() || gm() || VER) return; clearTimeout(pushT); pushT = setTimeout(empurra, 2500); }
  async function empurra() {
    var s = sess(); if (!s || gm() || !fichaOk() || pushing || !D.rev) return; pushing = true;
    try {
      var r = await resumo(), c = await copia(), txt = JSON.stringify(c.s), ev = quieto ? [] : diff(s.ult, r), rt = JSON.stringify(r);
      quieto = false;
      if (txt !== lastFicha || rt !== JSON.stringify(s.ult) || ev.length) {
        await subir(c.hs.concat(r.pub.foto));
        await call('mesa_ficha_enviar', { p_ficha: txt !== lastFicha ? c.s : null, p_resumo: r, p_eventos: ev });
        lastFicha = txt; s.ult = r; keep(); logo();
      }
    } catch (e) { if (e.code === 'REDE') { clearTimeout(pushT); pushT = setTimeout(empurra, 8000); } else console.warn('[mesa]', e.message); }
    pushing = false;
  }
  function evento(texto, tipo) { if (!sess() || !D.rev || !fichaOk()) return; call('mesa_ficha_enviar', { p_ficha: null, p_resumo: null, p_eventos: [{ texto: texto, tipo: tipo }] }).then(logo).catch(function () {}); }

  /* onde a pessoa está: "tipo|id|texto" */
  var ABA = { core: 'Status', persona: 'Persona', magic: 'Magias', social: 'Social', awakening: 'Despertares', equipment: 'Equipamentos', traits: 'Vantagens', bonds: 'Vínculos', record: 'Dossiê' };
  function onde() {
    try {
      var q = window.PhobiaCaseBoard && PhobiaCaseBoard.info();
      if (hub && !hub.hidden) return 'mesa||Na mesa';
      if (q && q.aberto) return q.b.mesa ? 'quadro|' + q.b.mesa.slice(0, 8) + '|Quadro · ' + String(q.b.title).slice(0, 24) : 'quadro||Quadro particular';
      if (document.body.classList.contains('cm-open')) return 'combate||Em combate';
      if (state.workspace === 'sheet') return 'ficha||Ficha · ' + (ABA[state.charSheet.sheetSection] || 'Status');
      if (state.page === 'mapPage') return 'mapa|' + state.selected + '|Mapa · ' + state.districts[state.selected].name;
      return 'site||' + ({ areasPage: 'Guia', calendarPage: 'Agenda', hackPage: 'NET//TRACE' }[state.page] || 'No site');
    } catch (e) { return ''; }
  }
  function ondeTxt(m) {
    var p = D.pres[m.id]; if (m.id === me() || !p) return '';
    if (!p.on) return p.ha < 3600 ? 'Saiu há ' + Math.max(1, Math.round(p.ha / 60)) + ' min' : p.ha < 86400 ? 'Saiu há ' + Math.round(p.ha / 3600) + ' h' : 'Não entra há ' + Math.round(p.ha / 86400) + ' d';
    var w = String(p.onde || '').split('|'); if (w[0] === 'mapa') { try { if (state.mode === 'player' && state.districts[w[1]].state === 'locked') return 'Mapa · ???'; } catch (e) {} }
    return w[2] || 'Online';
  }

  /* ==========================================================
     SINCRONIZAR
     ========================================================== */
  var loopT = 0, busy = false, again = false;
  function rapido() { var q = window.PhobiaCaseBoard && PhobiaCaseBoard.info(); return (hub && !hub.hidden) || (q && q.aberto && q.b.mesa); }
  /* aba esquecida não pode manter o banco acordado: para depois de 3 min escondida ou 30 min sem mexer */
  var ativo = Date.now(), sumiu = 0;
  function dorme() { return (document.hidden && sumiu && Date.now() - sumiu > 180000) || Date.now() - ativo > 1800000; }
  function agenda(ms) { clearTimeout(loopT); if (!sess() || VER) return; if (dorme()) { loopT = 0; return; } loopT = setTimeout(sync, ms != null ? ms : document.hidden ? 20000 : net !== 'ok' ? 6000 : rapido() ? 1500 : 4000); }
  function logo() { if (busy) again = true; else agenda(60); }
  async function sync() {
    var s = sess(); if (!s || busy) return; busy = true; again = false;
    try {
      var q = window.PhobiaCaseBoard && PhobiaCaseBoard.info(), sel = q && q.aberto && q.b.mesa && q.sel ? q.b.mesa + ':' + q.sel : null;
      var r = await rpc('mesa_sync', { p_token: s.token, p_rev: D.rev, p_onde: onde(), p_sel: sel });
      if (sess() !== s) { busy = false; return agenda(50); }
      net = 'ok'; aplica(r);
    } catch (e) {
      if (e.code === 'MESA_SESSAO') { solta(s.id); say(e.message); }
      else if (e.code === 'REDE') net = 'off'; else { console.warn('[mesa]', e); net = 'off'; }
      paint(); botao();
    }
    busy = false; agenda(again ? 60 : null);
  }
  function aplica(r) {
    var s = sess(), novo = D.rev === 0, mexeu = r.mesa !== undefined, i;
    D.pres = {}; (r.pres || []).forEach(function (p) { D.pres[p.id] = p; });
    if (mexeu) {
      D.mesa = r.mesa; D.eu = r.eu; s.nome = r.eu.nome; s.mesa = r.mesa.nome; s.codigo = r.mesa.codigo;
      r.membros.forEach(function (m) { D.membros[m.id] = Object.assign({ pub: {} }, m, { pub: m.pub || {} }); });
      var tem = {}; D.eventos.forEach(function (e) { tem['e' + e.id] = 1; }); D.msgs.forEach(function (e) { tem['m' + e.id] = 1; });
      var ev = r.eventos.filter(function (e) { return !tem['e' + e.id]; }), ms = r.msgs.filter(function (e) { return !tem['m' + e.id]; });
      D.eventos = D.eventos.concat(ev).slice(-150); D.msgs = D.msgs.concat(ms).slice(-500);
      var env = r.envios.filter(function (e) { return !D.envios[e.id]; }); r.envios.forEach(function (e) { D.envios[e.id] = e; });
      /* avisos na tela */
      if (!novo) {
        ev.forEach(function (e) { if (e.de !== me() && !(e.para === me() && (e.tipo === 'dinheiro' || e.tipo === 'item'))) pop(membro(e.de), e.texto, e.tipo === 'aviso' ? 'aviso' : e.tipo); });
        ms.forEach(function (m) { if (m.de !== me() && !lendo(canalDe(m))) { pop(membro(m.de), (m.para ? '(só para você) ' : '') + m.texto, 'msg', function () { ui.canal = canalDe(m); abre('conversa'); }); sfx('notify'); } });
      }
      env.forEach(function (e) { if (e.para === me() && e.de !== me() && e.tipo === 'dinheiro' && (!novo || (s.visto && Date.parse(e.em) > s.visto))) { pop(membro(e.de), (e.valor < 0 ? 'tirou ' : 'te mandou ') + yen(Math.abs(e.valor)) + (e.nota ? ' · ' + e.nota : ''), 'presente'); sfx('confirm'); } });
      if (r.agora) { s.visto = Date.parse(r.agora); keep(); }
      quadros(r, novo); D.rev = r.rev; recebe(); conta();
      if (novo) empurra();
    }
    var temFila = fila().saida; for (i in temFila) { if (!temFila[i].ind) despacha(i); }
    mapa(); marcas(); botao(); paint();
  }
  function canalDe(m) { return !m.para ? 'mesa' : m.de === me() ? m.para : m.de; }
  function lendo(c) { return hub && !hub.hidden && ui.aba === 'conversa' && ui.canal === c && !document.hidden; }
  function naoLidas(c) { var s = sess(), l = (s && s.lidas) || {}; return D.msgs.filter(function (m) { return m.de !== me() && (!c || canalDe(m) === c) && m.id > (l[canalDe(m)] || 0); }).length; }
  function marcaLida(c) { var s = sess(), u = 0; D.msgs.forEach(function (m) { if (canalDe(m) === c) u = Math.max(u, m.id); }); s.lidas = s.lidas || {}; if (u > (s.lidas[c] || 0)) { s.lidas[c] = u; keep(); botao(); } }
  function mapa() { try { if (window.PhobiaAtlas && PhobiaAtlas.people) PhobiaAtlas.people(!sess() ? [] : gente(function (m) { var p = D.pres[m.id]; return m.id !== me() && p && p.on && /^mapa\|/.test(p.onde || ''); }).map(function (m) { return { id: m.id, nome: m.nome, cor: m.cor, d: D.pres[m.id].onde.split('|')[1], foto: img(m.pub.foto) }; })); } catch (e) {} }

  /* ==========================================================
     ITENS: saem de uma ficha e entram na outra
     ========================================================== */
  function fila() { var c = state.charSheet, f = c.mesaFila; if (!f || typeof f !== 'object') f = c.mesaFila = {}; if (!f.saida) f.saida = {}; if (!Array.isArray(f.rec)) f.rec = []; return f; }
  var CATS = { consumable: 'Consumível', material: 'Material', key: 'Importante', other: 'Outros' }, EQT = { instrument: 1, protection: 1, accessory: 1 };
  function limpo(o, img) {   /* só texto, número e sim/não: nada que veio de fora entra cru na ficha */
    var r = {}; Object.keys(o || {}).slice(0, 60).forEach(function (k) { if (!/^\w{1,30}$/.test(k) || k === '__proto__' || k === 'id' || k === 'imageData') return; var v = o[k]; if (typeof v === 'string') r[k] = v.slice(0, 3000); else if (typeof v === 'number' && isFinite(v)) r[k] = v; else if (typeof v === 'boolean') r[k] = v; else if (k === 'statBonuses' && v && typeof v === 'object') { r[k] = {}; ['FOR', 'MAG', 'TEC', 'AGI', 'VIT', 'SOR'].forEach(function (a) { r[k][a] = num(v[a], 0); }); } });
    if (img) r.imageData = img; return r;
  }
  function tira(o, id, n) {
    var c = state.charSheet, L = o === 'equip' ? c.equipment.items : c.backpack.items, it = L.find(function (x) { return x.id === id; }); if (!it) return null;
    var q = num(it.qty, 1); if (n > q) return null; var cp = JSON.parse(JSON.stringify(it));
    it.qty = q - n; if (it.qty <= 0) { L.splice(L.indexOf(it), 1); if (o === 'equip') Object.keys(c.equipment.slots).forEach(function (k) { if (c.equipment.slots[k] === id) c.equipment.slots[k] = ''; }); }
    return cp;
  }
  function poe(o, item, n) {
    var c = state.charSheet, eq = o === 'equip' && EQT[item.type], B = eq ? c.equipment : c.backpack, nome = String(item.name || 'Item').slice(0, 90);
    if (!eq && !CATS[item.category]) item.category = 'other';
    var igual = B.items.find(function (x) { return x.name === nome && (eq ? x.type === item.type && x.damage === item.damage && !!x.imageData === !!item.imageData : x.category === item.category && (x.effect || '') === (item.effect || '')); });
    if (igual) igual.qty = num(igual.qty, 1) + n;
    else { var nid = Math.max(1, num(B.nextId, 1)); while (B.items.some(function (x) { return x.id === (eq ? 'eq' : 'bag') + nid; })) nid++; B.nextId = nid + 1; B.items.push(Object.assign(eq ? {} : { weight: 0, carried: true, effect: '', notes: '', price: '' }, item, { id: (eq ? 'eq' : 'bag') + nid, name: nome, qty: n })); }
  }
  function redesenha() { ['renderBackpackPage', 'renderEquipmentPage', 'hydrateCharacterSheet'].forEach(function (f) { try { window[f] && window[f](); } catch (e) { console.warn('[mesa]', f, e); } }); }
  async function enviaItem(o, id, n, para, nota) {
    var it = tira(o, id, n); if (!it) { say('Você não tem essa quantidade.'); return false; }
    var k = uuid(); fila().saida[k] = { o: o, item: it, n: n, para: para, nota: nota || '' }; quieto = true; saveState(true); redesenha(); return despacha(k);
  }
  async function despacha(k) {
    var f = fila().saida[k]; if (!f || f.ind || !fichaOk()) return false; f.ind = true;
    try {
      var h = await hashImg(f.item.imageData || ''); if (h) await subir([h]);
      await call('mesa_item', { p_id: k, p_para: f.para, p_nota: f.nota || null, p_dados: { nome: String(f.item.name || 'Item').slice(0, 90), qtd: f.n, o: f.o, item: limpo(f.item), im: h || undefined } });
      delete fila().saida[k]; saveState(true); logo(); return true;
    } catch (e) {
      if (e.code === 'REDE') { delete f.ind; say('Sem conexão: o item vai assim que a internet voltar.'); return true; }
      poe(f.o, f.item, f.n); delete fila().saida[k]; quieto = true; saveState(true); redesenha(); say(e.message); return false;
    }
  }
  var recebendo = false;
  async function recebe() {
    if (recebendo || gm() || !fichaOk()) return; var L = Object.keys(D.envios).map(function (k) { return D.envios[k]; }).filter(function (e) { return e.tipo === 'item' && e.para === me() && !e.entregue; }); if (!L.length) return;
    recebendo = true;
    try {
      await pegar(L.map(function (e) { return e.dados.im; }).filter(Boolean));
      var novos = 0; L.forEach(function (e) {
        if (fila().rec.indexOf(e.id) >= 0) return; var d = e.dados, it = limpo(d.item || {}, okImg(IMG[d.im]) ? IMG[d.im] : ''); it.name = d.nome;
        poe(d.o === 'equip' ? 'equip' : 'mochila', it, Math.max(1, Math.min(9999, num(d.qtd, 1)))); fila().rec.push(e.id); fila().rec = fila().rec.slice(-200); novos++;
        pop(membro(e.de), 'te mandou ' + d.nome + (d.qtd > 1 ? ' ×' + d.qtd : '') + (e.nota ? ' · ' + e.nota : ''), 'presente');
      });
      if (novos) { quieto = true; saveState(true); redesenha(); sfx('rankup'); await wait(700); }
      await call('mesa_receber', { p_ids: L.map(function (e) { return e.id; }) }); L.forEach(function (e) { e.entregue = true; }); mudou();
    } catch (e) { console.warn('[mesa] receber', e.message); }
    recebendo = false;
  }

  /* ==========================================================
     QUADROS DE TEORIAS
     Cada quadro da mesa vira um quadro comum na lista do Quadro de
     Investigação (com b.mesa = id). SH guarda o que o servidor já sabe.
     ========================================================== */
  function CB() { return window.PhobiaCaseBoard; }
  function local(q) { try { return CB().boards().list.find(function (b) { return b.mesa === q; }); } catch (e) { return null; } }
  function fio(t, o) { return t === 'l' ? { a: o.a, b: o.b, c: o.c } : { t: o.t, x: o.x, y: o.y, r: o.r, z: o.z, w: o.w, title: o.title, text: o.text, color: o.color, im: o.im }; }
  function txt(t, o) { var f = fio(t, o); return JSON.stringify(Object.keys(f).map(function (k) { return f[k] === undefined || f[k] === null ? 0 : f[k]; })); }
  var qT = {}, qBusy = {};
  function quadroMudou(b, ms) { if (!sess() || !b.mesa || !SH[b.mesa]) return; clearTimeout(qT[b.mesa]); qT[b.mesa] = setTimeout(function () { mandaQuadro(b.mesa); }, ms || 350); }
  async function mandaQuadro(q) {
    var b = local(q), sh = SH[q]; if (!b || !sh) return; if (qBusy[q]) return quadroMudou(b, 400); qBusy[q] = true;
    try {
      var out = [], hs = [], novo = {}, vivo = {}, i, o, t;
      for (i = 0; i < b.items.length; i++) { o = b.items[i]; if (okImg(o.img)) { o.im = await hashImg(o.img) || o.im; } vivo[o.id] = 1; t = txt('i', o); if (sh[o.id] !== t) { out.push({ id: o.id, t: 'i', d: fio('i', o) }); novo[o.id] = t; if (o.im) hs.push(o.im); } }
      b.links.forEach(function (l) { vivo[l.id] = 1; var z = txt('l', l); if (sh[l.id] !== z) { out.push({ id: l.id, t: 'l', d: fio('l', l) }); novo[l.id] = z; } });
      Object.keys(sh).forEach(function (id) { if (!vivo[id]) { out.push({ id: id, x: true, t: id.charAt(0) === 'l' ? 'l' : 'i' }); novo[id] = null; } });
      if (out.length) { await subir(hs); await call('mesa_quadro_mexer', { p_quadro: q, p_itens: out }); Object.keys(novo).forEach(function (k) { if (novo[k] === null) delete sh[k]; else sh[k] = novo[k]; }); logo(); }
    } catch (e) { if (e.code === 'REDE') quadroMudou(b, 4000); else if (e.code !== 'MESA_QUADRO') say(e.message); }
    qBusy[q] = false;
  }
  var tT = 0;
  function quadroTitulo(b) { clearTimeout(tT); tT = setTimeout(function () { call('mesa_quadro_mexer', { p_quadro: b.mesa, p_titulo: b.title || 'TEORIA' }).then(logo).catch(function () {}); }, 700); }
  function quadros(r, novo) {
    if (!CB() || !fichaOk()) return; var L = CB().boards(), mex = false, imgs = [], tocados = {};
    r.quadros.forEach(function (q) { if (q.apagado) { delete D.quadros[q.id]; delete SH[q.id]; } else D.quadros[q.id] = q; });
    L.list.filter(function (b) { return b.mesa && !D.quadros[b.mesa]; }).forEach(function (b) { CB().drop(b.id); mex = true; }); L = CB().boards();
    Object.keys(D.quadros).forEach(function (id) {
      var q = D.quadros[id], b = local(id);
      if (!b) { if (SH[id] && !novo) { zero(); mex = true; return; } b = { id: 'm' + id.replace(/-/g, '').slice(0, 14), mesa: id, title: q.titulo, items: [], links: [], next: 1, seeded: true, view: { z: .8, x: 0, y: 0 } }; L.list.push(b); mex = true; }
      if (!SH[id]) { SH[id] = {}; }
      if (b.title !== q.titulo && document.activeElement !== $('#cbRoot .cb-case')) { b.title = q.titulo; mex = true; tocados[id] = 1; }
      if (novo) { var ids = {}; r.itens.forEach(function (i) { if (i.q === id) ids[i.id] = 1; }); b.items = b.items.filter(function (i) { return ids[i.id]; }); b.links = b.links.filter(function (i) { return ids[i.id]; }); tocados[id] = 1; }
    });
    r.itens.forEach(function (i) {
      var b = local(i.q), sh = SH[i.q]; if (!b || !sh) return; var arr = i.t === 'l' ? b.links : b.items, o = arr.find(function (x) { return x.id === i.id; }), sujo = !novo && o && sh[i.id] !== undefined && txt(i.t, o) !== sh[i.id];
      if (i.x) { delete sh[i.id]; if (o && !sujo) { arr.splice(arr.indexOf(o), 1); tocados[i.q] = 1; } return; }
      var d = i.d || {}; sh[i.id] = txt(i.t, d); if (sujo) return quadroMudou(b);   /* estou mexendo nessa pista agora: vale a minha */
      if (!o) { o = { id: i.id }; arr.push(o); } else if (txt(i.t, o) === sh[i.id]) return;
      if (i.t === 'l') { o.a = String(d.a); o.b = String(d.b); o.c = String(d.c || 'red'); }
      else { ['x', 'y', 'r', 'z', 'w'].forEach(function (k) { if (d[k] == null) delete o[k]; else o[k] = num(d[k], 0); }); ['title', 'text', 'color'].forEach(function (k) { if (d[k] == null) delete o[k]; else o[k] = String(d[k]).slice(0, 4000); }); o.t = ({ photo: 1, note: 1, card: 1, clip: 1, stamp: 1 })[d.t] ? d.t : 'note'; if (d.im !== o.im) { o.im = d.im; o.img = ''; } if (o.im && !o.img) { if (IMG[o.im]) o.img = IMG[o.im]; else imgs.push(o); } }
      tocados[i.q] = 1;
    });
    if (Object.keys(tocados).length) { mex = true; CB().remote(); }
    if (imgs.length) pegar(imgs.map(function (o) { return o.im; })).then(function () { imgs.forEach(function (o) { if (IMG[o.im]) o.img = IMG[o.im]; }); CB().remote(); saveState(true); }).catch(function () {});
    if (mex) saveState(true);
  }
  async function novoQuadro(b) {
    try {
      var t = b ? b.title : 'TEORIA DA MESA', id = await call('mesa_quadro_criar', { p_titulo: t });
      if (b) {   /* leva uma cópia: ids novos para nunca bater com os de outra pessoa */
        var mp = {}, out = [], hs = []; for (var i = 0; i < (b.items || []).length; i++) { var o = Object.assign({}, b.items[i]); mp[o.id] = 'i' + Date.now().toString(36) + 'x' + i; o.im = await hashImg(o.img || ''); if (o.im) hs.push(o.im); out.push({ id: mp[o.id], t: 'i', d: fio('i', o) }); }
        (b.links || []).forEach(function (l, n) { if (mp[l.a] && mp[l.b]) out.push({ id: 'l' + Date.now().toString(36) + 'x' + n, t: 'l', d: { a: mp[l.a], b: mp[l.b], c: l.c } }); });
        await subir(hs); await call('mesa_quadro_mexer', { p_quadro: id, p_itens: out });
      }
      while (busy) await wait(60); await sync(); var n = local(id); if (n) vaiQuadro(id); say(b ? 'Cópia levada para a mesa.' : 'Quadro da mesa criado. Todos podem mexer.');
    } catch (e) { say(e.message); }
  }
  function vaiQuadro(q) { var b = local(q); if (!b) return say(fichaOk() ? 'O quadro ainda está chegando.' : 'Abra a ficha que está na mesa para usar os quadros.'); fecha(); CB().go(b.id); agenda(50); }
  async function apagarQuadro(q) { try { await call('mesa_quadro_apagar', { p_quadro: q }); say('Quadro apagado para todos.'); logo(); } catch (e) { say(e.code === 'MESA_SO_MESTRE' ? 'Só quem criou ou o mestre pode apagar.' : e.message); } }
  /* mostra quem está no mesmo quadro e qual pista cada um segura */
  function marcas() {
    var root = document.getElementById('cbRoot'); if (!root || root.hidden) return; var q = CB().info().b, box = $('.mesa-aqui', root), aqui = [];
    root.querySelectorAll('.mesa-quem').forEach(function (n) { n.remove(); }); root.querySelectorAll('.cb-it.outro').forEach(function (n) { n.classList.remove('outro'); });
    if (q && q.mesa) Object.keys(D.pres).forEach(function (id) {
      var p = D.pres[id], m = membro(id); if (id === me() || !p.on) return; if (!(p.sel && p.sel.indexOf(q.mesa) === 0) && String(p.onde || '').split('|')[1] !== q.mesa.slice(0, 8)) return; aqui.push(m);
      var n = p.sel && root.querySelector('.cb-it[data-id="' + CSS.escape(p.sel.slice(37)) + '"]'); if (!n) return; n.classList.add('outro'); n.style.setProperty('--quem', m.cor); var t = document.createElement('span'); t.className = 'mesa-quem'; t.textContent = m.nome; n.appendChild(t);
    });
    if (!q || !q.mesa) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.className = 'mesa-aqui'; root.appendChild(box); }
    var h = '<b>QUADRO DA MESA</b>' + (net !== 'ok' ? '<span>sem conexão: tudo sobe quando voltar</span>' : aqui.length ? aqui.map(function (m) { return rosto(m, 's'); }).join('') + '<span>' + E(aqui.map(function (m) { return m.nome; }).join(', ')) + (aqui.length > 1 ? ' estão aqui' : ' está aqui') + '</span>' : '<span>só você aqui agora</span>');
    if (box.innerHTML !== h) box.innerHTML = h;
  }

  /* ==========================================================
     MESSENGER E REWIND: a mesa entra com a pessoa
     ========================================================== */
  var contaBusy = false, contaErr = '';
  function msgSess() { try { return JSON.parse(localStorage.getItem(MSG) || 'null'); } catch (e) { return null; } }
  function usaConta(c) { try { localStorage.setItem(MSG, JSON.stringify({ token: c.token, id: c.id, name: c.name })); } catch (e) {} if (window.PhobiaChat) { var S = PhobiaChat.state; S.sess = { token: c.token, id: c.id, name: c.name }; S.me = null; S.since = null; S.msgs = {}; S.loaded = {}; S.cur = null; PhobiaChat.poll(true); } }
  async function conta() {
    if (!D.mesa.campanha || gm() || contaBusy || contaErr || !fichaOk()) return; var s = msgSess(); if (s && D.eu.conta) return; contaBusy = true;
    try { var c = await call('mesa_conta', { p_msg: s ? s.token : null }); if (!s) usaConta(c); logo(); }
    catch (e) { if (e.code === 'SESSAO_INVALIDA') { try { localStorage.removeItem(MSG); } catch (x) {} } else if (e.code !== 'REDE') contaErr = e.code; paint(); }
    contaBusy = false;
  }
  async function bearer() {
    var k = 'sb-phobia-api-auth-token', a = null; try { a = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) {} if (!a || !a.refresh_token) return null;
    if (a.expires_at && a.expires_at * 1000 > Date.now() + 60000) return a.access_token;
    var r = await fetch(API + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: a.refresh_token }) }); if (!r.ok) return null; return (await r.json()).access_token;
  }
  async function verRewind() { try { D.rewind = await call('mesa_rewind'); paint(); } catch (e) {} }

  /* ==========================================================
     BOTÃO NO TOPO + AVISOS
     ========================================================== */
  var btn = null, pops = null, hub = null, ui = { aba: 'grupo', canal: 'mesa', dlg: null, cod: '', conv: null, err: '', busy: false };
  function rosto(m, c) { var f = img((m.pub || {}).foto); return '<i class="mr ' + (c || '') + (on(m.id) ? ' on' : '') + '" style="--c:' + E(m.cor) + '" title="' + E(m.nome) + '">' + (okImg(f) ? '<img src="' + f + '" alt="">' : '<b>' + E(m.papel === 'mestre' ? '♛' : (m.nome || '?').charAt(0).toUpperCase()) + '</b>') + '</i>'; }
  function botao() {
    var ref = document.getElementById('openNotesTop'); if (!ref) return;
    if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.id = 'openMesaTop'; btn.className = 'global-tab mesa-tab'; btn.addEventListener('click', function () { abre(); }); ref.parentNode.insertBefore(btn, ref); }
    var g = sess() ? gente(function (m) { return m.id !== me() && on(m.id); }) : [], n = sess() ? naoLidas() : 0;
    var h = 'MESA' + (g.length ? '<span class="mesa-rs">' + g.slice(0, 4).map(function (m) { return rosto(m, 's'); }).join('') + '</span>' : '') + (n ? '<em>' + (n > 99 ? '99+' : n) + '</em>' : '');
    if (btn.innerHTML !== h) btn.innerHTML = h; btn.classList.toggle('viva', !!sess()); btn.setAttribute('aria-label', 'Mesa' + (g.length ? ', ' + g.length + ' online' : '') + (n ? ', ' + n + ' mensagens novas' : ''));
  }
  function pop(m, t, tipo, fn) {
    if (!pops) { pops = document.createElement('div'); pops.className = 'mesa-pops'; pops.setAttribute('role', 'status'); pops.setAttribute('aria-live', 'polite'); document.body.appendChild(pops); }
    if (hub && !hub.hidden && tipo !== 'presente' && tipo !== 'aviso' && tipo !== 'msg') return;
    var d = document.createElement('button'); d.type = 'button'; d.className = 'mesa-pop t-' + tipo; d.style.setProperty('--c', m.cor); d.innerHTML = rosto(m, 's') + '<span><b>' + E(tipo === 'aviso' ? 'AVISO DO MESTRE' : m.nome) + '</b><small>' + E(t) + '</small></span>';
    var fim = function () { if (d.dataset.x) return; d.dataset.x = 1; d.classList.add('sai'); setTimeout(function () { d.remove(); }, 260); };
    d.addEventListener('click', function () { fim(); if (fn) fn(); else abre(tipo === 'presente' ? 'itens' : 'grupo'); });
    pops.appendChild(d); while (pops.children.length > 4) pops.firstChild.remove(); setTimeout(fim, tipo === 'aviso' || tipo === 'presente' ? 11000 : 6000);
    if (tipo === 'aviso') sfx('notify');
  }

  /* ==========================================================
     TELA DA MESA
     ========================================================== */
  function abas() { return [['grupo', 'Grupo'], ['conversa', 'Conversa', naoLidas()], ['itens', gm() ? 'Dar itens e ¥' : 'Itens e ¥'], ['quadros', 'Quadros'], ['rewind', 'Rewind'], ['ajustes', 'Convite e ajustes']]; }
  function abre(a) {
    if (!hub) monta(); if (a) ui.aba = a; ui.dlg = null; hub.hidden = false; document.body.classList.add('mesa-open'); try { document.body.classList.remove('hud-menu-open'); } catch (e) {}
    ui.html = null; paint(); sfx('open'); agenda(30); if (ui.aba === 'rewind') verRewind(); setTimeout(function () { var i = $('.mh-x', hub); if (i) i.focus(); }, 40);
  }
  function fecha() { if (!hub || hub.hidden) return; hub.hidden = true; ui.dlg = null; document.body.classList.remove('mesa-open'); sfx('back'); if (btn) btn.focus(); }
  function monta() {
    hub = document.createElement('div'); hub.id = 'mesaHub'; hub.className = 'mesa-hub'; hub.hidden = true; hub.setAttribute('role', 'dialog'); hub.setAttribute('aria-modal', 'true'); hub.setAttribute('aria-label', 'Mesa'); document.body.appendChild(hub);
    hub.addEventListener('click', clique); hub.addEventListener('submit', function (e) { e.preventDefault(); envia(e.target); });
    hub.addEventListener('change', function (e) { var t = e.target; if (t.name === 'origem' || t.name === 'modo') { ui.dlg[t.name] = t.value; paint(); } if (t.dataset.op === 'aberto') call('mesa_opcoes', { p_aberto: t.checked }).then(logo).catch(function (x) { say(x.message); }); });
    hub.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && e.target.name === 'fala') { e.preventDefault(); envia(e.target.form); }
      if (e.key === 'Tab') { var f = Array.from(hub.querySelectorAll('button,input,select,textarea,a[href],summary')).filter(function (n) { return n.offsetParent && !n.disabled; }), a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    });
    document.addEventListener('keydown', function (e) { if (e.key !== 'Escape' || !hub || hub.hidden) return; e.stopImmediatePropagation(); if (ui.dlg) { ui.dlg = null; paint(); } else fecha(); }, true);
  }
  /* troca o HTML só quando muda, sem perder o que está sendo digitado */
  function paint() {
    if (!hub || hub.hidden) return; var h = sess() ? telaMesa() : telaEntrar(); if (h === ui.html) return; ui.html = h;
    var vals = {}, foco = null, a = document.activeElement, chave = ui.aba + ui.canal + (ui.dlg ? ui.dlg.t + ui.dlg.modo + ui.dlg.origem : ''), abertos = [], rol = {};
    if (ui.chave === chave) {
      hub.querySelectorAll('[name]').forEach(function (n) { vals[(n.form ? n.form.dataset.f : '') + '.' + n.name] = n.type === 'checkbox' ? n.checked : n.value; });
      if (a && hub.contains(a)) foco = a.name ? { f: a.form && a.form.dataset.f, n: a.name, s: a.selectionStart, z: a.selectionEnd } : { d: a.dataset.a, v: a.dataset.v };
      hub.querySelectorAll('details[open]').forEach(function (d) { abertos.push(d.dataset.k); }); hub.querySelectorAll('[data-rola]').forEach(function (n) { rol[n.dataset.rola] = [n.scrollTop, n.scrollHeight - n.scrollTop - n.clientHeight < 60]; });
    }
    ui.chave = chave; hub.innerHTML = h;
    Object.keys(vals).forEach(function (k) { var p = k.split('.'), n = hub.querySelector((p[0] ? 'form[data-f="' + p[0] + '"] ' : '') + '[name="' + p[1] + '"]'); if (n) { if (n.type === 'checkbox') n.checked = vals[k]; else n.value = vals[k]; } });
    abertos.forEach(function (k) { var d = hub.querySelector('details[data-k="' + k + '"]'); if (d) d.open = true; });
    hub.querySelectorAll('[data-rola]').forEach(function (n) { var r = rol[n.dataset.rola]; if (n.dataset.fim !== undefined && (!r || r[1])) n.scrollTop = n.scrollHeight; else if (r) n.scrollTop = r[0]; });
    if (foco) { var n = foco.n ? hub.querySelector((foco.f ? 'form[data-f="' + foco.f + '"] ' : '') + '[name="' + foco.n + '"]') : foco.d ? hub.querySelector('[data-a="' + foco.d + '"]' + (foco.v ? '[data-v="' + CSS.escape(foco.v) + '"]' : '')) : null; if (n) { n.focus({ preventScroll: true }); try { if (foco.s != null) n.setSelectionRange(foco.s, foco.z); } catch (e) {} } }
    if (sess() && ui.aba === 'conversa') marcaLida(ui.canal);
  }
  function topo(t, s, extra) { return '<header class="mh-top"><div class="mh-t"><small>' + E(s) + '</small><h2>' + E(t) + '</h2></div>' + (extra || '') + '<button type="button" class="mh-x" data-a="fecha" aria-label="Fechar">×</button></header>'; }
  function erro() { return ui.err ? '<p class="mh-err" role="alert">' + E(ui.err) + '</p>' : ''; }

  function telaEntrar() {
    var p = (state.charSheet && state.charSheet.profile) || {}, nome = p.name || p.codename || '', fin = renda(), outras = M.list, c = ui.conv;
    return topo('MESA', 'PERSONA // PHOBIA') + '<div class="mh-in"><section class="me-card a"><h3>Entrar na mesa</h3><p>Seu mestre mandou um convite? Cole o código aqui.</p>' +
      '<form data-f="entrar"><label>Código do convite<input name="codigo" required maxlength="12" autocomplete="off" autocapitalize="characters" value="' + E(ui.cod) + '" placeholder="ABC123" class="cod"></label>' +
      (c ? '<p class="me-ok"><b>' + E(c.nome) + '</b> de ' + E(c.mestre || 'mestre') + ' · ' + c.jogadores + (c.jogadores === 1 ? ' jogador' : ' jogadores') + '</p>' : '') +
      '<label>Seu nome na mesa<input name="nome" required maxlength="32" autocomplete="off" value="' + E(nome) + '" placeholder="Nome do personagem"></label>' +
      '<label>Dinheiro que você tem agora<input name="saldo" type="number" min="0" max="10000000" value="' + fin.startingYen + '"></label>' +
      '<button class="mb go" ' + (ui.busy ? 'disabled' : '') + '>Entrar</button></form><p class="me-n">A mesa fica ligada à ficha que está aberta agora' + (nome ? ': <b>' + E(nome) + '</b>' : '') + '.</p></section>' +
      (ui.cod ? '' : '<section class="me-card b"><h3>Criar uma mesa</h3><p>Para o mestre. Você recebe um link para mandar aos jogadores.</p><form data-f="criar"><label>Nome da mesa<input name="nome" required maxlength="60" autocomplete="off" placeholder="Ex.: Phobia de sexta"></label><label>Seu nome<input name="mestre" required maxlength="32" autocomplete="off" value="Mestre"></label><button class="mb go" ' + (ui.busy ? 'disabled' : '') + '>Criar mesa</button></form></section>') +
      '<section class="me-card c"><h3>Já faço parte</h3><p>Trocou de aparelho? Use o seu código pessoal.</p><form data-f="voltar"><label>Código pessoal<input name="rec" required maxlength="20" autocomplete="off" placeholder="XXXX-XXXX-XXXX" class="cod"></label><button class="mb go" ' + (ui.busy ? 'disabled' : '') + '>Voltar para a mesa</button></form>' +
      (outras.length ? '<div class="me-l"><small>Mesas neste navegador</small>' + outras.map(function (s) { return '<button type="button" class="mb" data-a="troca" data-v="' + E(s.id) + '">' + E(s.mesa) + ' <i>' + E(s.nome) + '</i></button>'; }).join('') + '</div>' : '') + '</section>' + erro() + '</div>';
  }
  function telaMesa() {
    var s = sess(), corpo = !D.rev ? '<div class="mh-load"><b>' + (net === 'ok' ? 'Abrindo a mesa…' : 'Sem conexão. Tentando de novo…') + '</b></div>' : ({ grupo: tGrupo, conversa: tConversa, itens: tItens, quadros: tQuadros, rewind: tRewind, ajustes: tAjustes }[ui.aba] || tGrupo)();
    return topo(s.mesa || 'MESA', gm() ? 'VOCÊ É O MESTRE' : 'MESA DE ' + ((gente(function (m) { return m.papel === 'mestre'; })[0] || {}).nome || 'PHOBIA'), '<div class="mh-on">' + gente(function (m) { return on(m.id); }).slice(0, 8).map(function (m) { return rosto(m); }).join('') + '<span>' + gente(function (m) { return on(m.id); }).length + ' online</span></div><button type="button" class="mb go" data-a="convidar">Convidar</button>') +
      '<nav class="mh-nav" aria-label="Partes da mesa">' + abas().map(function (a) { return '<button type="button" data-a="aba" data-v="' + a[0] + '"' + (ui.aba === a[0] ? ' aria-current="page"' : '') + '>' + a[1] + (a[2] ? '<em>' + a[2] + '</em>' : '') + '</button>'; }).join('') + '</nav>' +
      '<div class="mh-body" data-rola="corpo">' + (net !== 'ok' && D.rev ? '<p class="mh-warn">Sem conexão. O que você fizer vai quando a internet voltar.</p>' : '') + (!fichaOk() ? '<p class="mh-warn">A ficha aberta agora não é a que está nesta mesa. Nada dela está sendo enviado. ' + ((D.membros[me()] || {}).versao ? '<button type="button" class="mb" data-a="trazer">Trazer minha ficha da mesa</button>' : '') + '<button type="button" class="mb" data-a="usaficha">' + (ui.arm === 'uf' ? 'Ela substitui a que está na mesa. Usar?' : 'Usar a ficha aberta') + '</button></p>' : '') + corpo + '</div>' + (ui.dlg ? dialogo() : '');
  }
  function barra(n, v, m, c) { var p = m > 0 ? Math.max(0, Math.min(100, v / m * 100)) : 0; return '<div class="mv ' + c + '"><b>' + n + '</b><i><u style="width:' + p.toFixed(1) + '%"></u></i><span>' + E(v) + '/' + E(m) + '</span></div>'; }
  function tGrupo() {
    var L = jogadores().concat(gente(function (m) { return m.papel === 'mestre'; }));
    return '<div class="mg"><div class="mg-l">' + (jogadores().length ? '' : '<div class="mvazio"><b>Ninguém entrou ainda</b><p>Mande o convite para os jogadores. Assim que alguém abrir o link, aparece aqui.</p><button type="button" class="mb go" data-a="convidar">Convidar jogadores</button></div>') + L.map(function (m) {
      var p = m.pub || {}, eu = m.id === me(), f = img(p.foto), pr = m.priv;
      return '<article class="mc' + (on(m.id) ? ' on' : '') + (m.papel === 'mestre' ? ' gm' : '') + (p.pvMax && p.pv <= 0 ? ' ko' : '') + '" style="--c:' + E(m.cor) + '"><div class="mc-f">' + (okImg(f) ? '<img src="' + f + '" alt="">' : '<b>' + (m.papel === 'mestre' ? '♛' : E(m.nome.charAt(0).toUpperCase())) + '</b>') + '</div><div class="mc-d"><h3>' + E(m.nome) + (eu ? ' <small>você</small>' : '') + '</h3><p class="mc-o">' + E(m.papel === 'mestre' && !eu ? (on(m.id) ? 'Mestre · online' : 'Mestre') : ondeTxt(m)) + '</p>' +
        (p.pvMax ? barra('PV', p.pv, p.pvMax, 'pv') + barra('PM', p.pm, p.pmMax, 'pm') + '<p class="mc-n">CNv ' + E(p.cnv) + ' · PNv ' + E(p.pnv) + ' · Integridade ' + E(p.int) + '%</p>' : m.papel === 'jogador' ? '<p class="mc-n">' + (m.aberto ? 'A ficha ainda não chegou.' : 'Prefere não mostrar a ficha.') + '</p>' : '') +
        (eu ? '' : '<div class="mc-b"><button type="button" class="mb" data-a="falar" data-v="' + m.id + '">Mensagem</button>' + (m.papel === 'jogador' ? '<button type="button" class="mb" data-a="dar" data-v="' + m.id + '">' + (gm() ? 'Dar' : 'Mandar item ou ¥') + '</button>' : '') + (gm() ? '<button type="button" class="mb go" data-a="ver" data-v="' + m.id + '"' + (m.versao ? '' : ' disabled') + '>Ver ficha</button>' : '') + '</div>') +
        (gm() && pr && m.papel === 'jogador' ? '<details data-k="' + m.id + '"><summary>Resumo rápido</summary><p><b>' + yen(m.saldo) + '</b>' + (pr.arcana ? ' · ' + E(pr.arcana) : '') + (pr.persona ? ' · Persona ' + E(pr.persona) : '') + '</p><p class="mat">' + (pr.attrs || []).map(function (a) { return '<span>' + E(a[0]) + ' <b>' + E(a[1]) + '</b></span>'; }).join('') + '</p>' + (pr.equip && pr.equip.length ? '<p><b>Equipado:</b> ' + E(pr.equip.join(', ')) + '</p>' : '') + '<p><b>Itens:</b> ' + (pr.itens && pr.itens.length ? E(pr.itens.map(function (i) { return i[0] + (i[1] > 1 ? ' ×' + i[1] : ''); }).join(', ')) : 'nenhum') + '</p></details>' : '') + '</div></article>';
    }).join('') + '</div><aside class="mg-r"><h3>Acontecendo agora</h3>' + (gm() ? '<form data-f="aviso" class="mlinha"><input name="aviso" maxlength="200" placeholder="Aviso que aparece na tela de todos" autocomplete="off" aria-label="Aviso para todos"><button class="mb go">Avisar</button></form>' : '') + '<ol class="mfeed" data-rola="feed">' + D.eventos.slice(-60).reverse().map(function (e) { var m = membro(e.de); return '<li class="t-' + E(e.tipo) + '" style="--c:' + E(m.cor) + '"><b>' + E(nomeDe(e.de)) + '</b> <span>' + E(e.texto) + '</span><time>' + hora(e.em) + '</time></li>'; }).join('') + '</ol></aside></div>';
  }
  function tConversa() {
    var cs = [{ id: 'mesa', nome: 'Todo mundo', s: gente().length + ' na conversa' }].concat(gente(function (m) { return m.id !== me(); }).map(function (m) { return { id: m.id, nome: m.nome, m: m, s: ondeTxt(m) }; }));
    if (!cs.some(function (c) { return c.id === ui.canal; })) ui.canal = 'mesa'; var cur = cs.find(function (c) { return c.id === ui.canal; }), ult = null;
    var L = D.msgs.filter(function (m) { return canalDe(m) === ui.canal; });
    return '<div class="mchat"><nav aria-label="Conversas">' + cs.map(function (c) { var n = c.id === ui.canal ? 0 : naoLidas(c.id); return '<button type="button" data-a="canal" data-v="' + c.id + '"' + (c.id === ui.canal ? ' aria-current="true"' : '') + '>' + (c.m ? rosto(c.m, 's') : '<i class="mr s all"><b>★</b></i>') + '<span><b>' + E(c.nome) + '</b><small>' + E(c.s) + '</small></span>' + (n ? '<em>' + n + '</em>' : '') + '</button>'; }).join('') + '</nav><section><div class="mmsgs" data-rola="msgs' + ui.canal + '" data-fim aria-live="polite">' +
      (L.length ? L.map(function (m) { var w = membro(m.de), eu = m.de === me(), j = ult === m.de; ult = m.de; return '<div class="mm' + (eu ? ' eu' : '') + (j ? ' j' : '') + '" style="--c:' + E(w.cor) + '">' + (j ? '' : '<b>' + E(eu ? 'Você' : w.nome) + '</b>') + '<p>' + E(m.texto).replace(/\n/g, '<br>') + '<time>' + hora(m.em) + '</time></p></div>'; }).join('') : '<div class="mvazio"><b>Nada por aqui ainda</b><p>' + (cur.m ? 'Só você e ' + E(cur.nome) + ' leem esta conversa.' : 'Todos da mesa leem esta conversa.') + '</p></div>') +
      '</div><form data-f="fala" class="mlinha"><textarea name="fala" rows="1" maxlength="2000" placeholder="Mensagem para ' + E(cur.m ? cur.nome : 'todos') + '" aria-label="Mensagem"></textarea><button class="mb go">Enviar</button></form></section></div>';
  }
  function extrato() {
    var L = Object.keys(D.envios).map(function (k) { return D.envios[k]; }).sort(function (a, b) { return a.em < b.em ? 1 : -1; }).slice(0, 40);
    return '<h3>Histórico</h3>' + (L.length ? '<ol class="mext">' + L.map(function (e) {
      var din = e.tipo === 'dinheiro', v = din ? (gm() || e.para === me() ? e.valor : -e.valor) : 0, q = gm() ? (e.de === e.para ? membro(e.de).nome : nomeDe(e.de) + ' → ' + membro(e.para).nome) : e.de === e.para ? (e.valor < 0 ? 'Gasto' : 'Ganho') : e.de === me() ? 'Para ' + membro(e.para).nome : 'De ' + membro(e.de).nome;
      return '<li><span><b>' + E(q) + '</b><small>' + E(e.nota || '') + '</small></span>' + (din ? '<strong class="' + (v < 0 ? 'neg' : 'pos') + '">' + (v < 0 ? '−' : '+') + yen(Math.abs(v)) + '</strong>' : '<strong>' + E((e.dados || {}).nome) + ((e.dados || {}).qtd > 1 ? ' ×' + E(e.dados.qtd) : '') + (e.entregue ? '' : ' <small>a caminho</small>') + '</strong>') + '<time>' + hora(e.em) + '</time></li>';
    }).join('') + '</ol>' : '<p class="mnada">Nenhum envio ainda.</p>');
  }
  function tItens() {
    if (gm()) return '<div class="mi"><section><div class="mi-b"><button type="button" class="mb go" data-a="dar" data-v="">Dar item</button><button type="button" class="mb go" data-a="dar$" data-v="">Dar ou tirar dinheiro</button></div><h3>Carteiras</h3><ul class="mcart">' + jogadores().map(function (m) { return '<li>' + rosto(m, 's') + '<b>' + E(m.nome) + '</b><strong>' + yen(m.saldo) + '</strong><button type="button" class="mb" data-a="dar$" data-v="' + m.id + '" aria-label="Dar dinheiro para ' + E(m.nome) + '">¥</button><button type="button" class="mb" data-a="dar" data-v="' + m.id + '" aria-label="Dar item para ' + E(m.nome) + '">Item</button></li>'; }).join('') + '</ul></section><section>' + extrato() + '</section></div>';
    var L = itens(), f = renda();
    return '<div class="mi"><section><div class="mcar"><small>SUA CARTEIRA</small><strong>' + yen(D.eu.saldo) + '</strong><div class="mi-b"><button type="button" class="mb go" data-a="dar$" data-v="">Mandar</button><button type="button" class="mb" data-a="caixa" data-v="-1">Gastei</button><button type="button" class="mb" data-a="caixa" data-v="1">Ganhei</button><button type="button" class="mb" data-a="renda" title="Condição financeira: ' + E(f.name) + '">Renda da semana ' + yen(f.weeklyYen) + '</button></div></div><h3>Seus itens</h3>' +
      (!fichaOk() ? '' : L.length ? '<ul class="mitens">' + L.map(function (i) { return '<li>' + (okImg(i.img) ? '<img src="' + i.img + '" alt="">' : '<i>' + (i.o === 'equip' ? '♫' : '◆') + '</i>') + '<span><b>' + E(i.nome) + (i.qtd > 1 ? ' ×' + i.qtd : '') + '</b><small>' + E(i.posto ? 'Equipado' : i.efeito || (i.o === 'equip' ? 'Equipamento' : CATS[i.cat] || 'Mochila')) + '</small></span><button type="button" class="mb" data-a="mandar" data-v="' + i.o + ':' + E(i.id) + '">Mandar</button></li>'; }).join('') + '</ul>' : '<p class="mnada">Sua mochila está vazia. Os itens de Equipamentos e da Mochila aparecem aqui.</p>') + '</section><section>' + extrato() + '</section></div>';
  }
  function pist(n) { return n + (n === 1 ? ' pista' : ' pistas'); }
  function tQuadros() {
    var L = Object.keys(D.quadros).map(function (k) { return D.quadros[k]; }), meus = []; try { meus = CB().boards().list.filter(function (b) { return !b.mesa && (b.items || []).length; }); } catch (e) {}
    return '<div class="mq"><div class="mi-b"><button type="button" class="mb go" data-a="novoq">Novo quadro da mesa</button></div>' + (L.length ? '<div class="mq-l">' + L.map(function (q) { var b = local(q.id), aqui = gente(function (m) { var p = D.pres[m.id]; return m.id !== me() && p && p.on && String(p.onde || '').split('|')[1] === q.id.slice(0, 8); }), cor = { note: '#ffe873', photo: '#fff', card: '#f4f1e8', clip: '#e9e4d6', stamp: '#e2263b' }, xs = b ? b.items : [], x0 = Math.min.apply(0, xs.map(function (i) { return i.x; })), y0 = Math.min.apply(0, xs.map(function (i) { return i.y; })), w = Math.max(700, Math.max.apply(0, xs.map(function (i) { return i.x; })) - x0 + 260), h = Math.max(420, Math.max.apply(0, xs.map(function (i) { return i.y; })) - y0 + 260);
      return '<article><button type="button" class="mq-m" data-a="irq" data-v="' + q.id + '" aria-label="Abrir ' + E(q.titulo) + '"><svg viewBox="-40 -40 ' + (w + 80) + ' ' + (h + 80) + '" aria-hidden="true">' + (b ? b.links.map(function (l) { var A = xs.find(function (i) { return i.id === l.a; }), Z = xs.find(function (i) { return i.id === l.b; }); return A && Z ? '<path d="M' + (A.x - x0 + 90) + ' ' + (A.y - y0 + 20) + 'L' + (Z.x - x0 + 90) + ' ' + (Z.y - y0 + 20) + '" stroke="#d4142a" stroke-width="7"/>' : ''; }).join('') + xs.map(function (i) { return '<rect x="' + (i.x - x0) + '" y="' + (i.y - y0) + '" width="180" height="' + (i.t === 'stamp' ? 50 : 150) + '" fill="' + (cor[i.t] || '#fff') + '"/>'; }).join('') : '') + '</svg></button><div><h3>' + E(q.titulo) + '</h3><p>' + pist(xs.length) + ' · por ' + E(nomeDe(q.por)) + '</p>' + (aqui.length ? '<p class="mq-a">' + aqui.map(function (m) { return rosto(m, 's'); }).join('') + ' mexendo agora</p>' : '') + '<div class="mi-b"><button type="button" class="mb go" data-a="irq" data-v="' + q.id + '">Abrir</button>' + (gm() || q.por === me() ? '<button type="button" class="mb" data-a="delq" data-v="' + q.id + '">' + (ui.arm === 'q' + q.id ? 'Apagar para todos?' : 'Apagar') + '</button>' : '') + '</div></div></article>'; }).join('') + '</div>' : '<div class="mvazio"><b>Nenhum quadro da mesa</b><p>Num quadro da mesa todos prendem fotos, notas e fios juntos, e cada um vê quem está mexendo em quê.</p></div>') +
      (meus.length ? '<h3>Levar um quadro seu para a mesa</h3><p class="mnada">Vai uma cópia. O seu continua só seu.</p><ul class="mitens">' + meus.map(function (b) { return '<li><i>▦</i><span><b>' + E(b.title) + '</b><small>' + pist(b.items.length) + '</small></span><button type="button" class="mb" data-a="levaq" data-v="' + E(b.id) + '">Levar cópia</button></li>'; }).join('') + '</ul>' : '') + '</div>';
  }
  function tRewind() {
    var s = msgSess(), h = '<div class="mr-w"><section>';
    if (!D.mesa.campanha) h += gm() ? '<h3>Ligar o Rewind e o Messenger</h3><p>Cada jogador da mesa ganha a conta dele no Rewind e no Phobia Messenger, já conectada. Quem já tem conta continua com a mesma.</p><p>Isso usa o seu login do Portal do Narrador. Entre lá neste navegador e volte aqui.</p><div class="mi-b"><button type="button" class="mb go" data-a="ligar">Ligar à mesa</button><a class="mb" href="gm.html" target="_blank" rel="noopener">Abrir o Portal do Narrador</a></div>' : '<h3>Rewind e Messenger</h3><p>O mestre ainda não ligou as contas desta mesa. Se você já tem nome e PIN, pode entrar direto.</p>';
    else if (contaErr && !gm()) h += '<h3>Conectar sua conta</h3><p>' + (contaErr === 'MESA_CONTA_EXISTE' ? 'Já existe uma conta com o nome <b>' + E(D.eu.nome) + '</b>. Digite o PIN dela uma vez para juntar com a mesa.' : E(ERR[contaErr] || 'Não deu para conectar a conta.')) + '</p><form data-f="pin" class="mlinha"><input name="cnome" value="' + E(D.eu.nome) + '" aria-label="Nome da conta" autocomplete="off"><input name="pin" type="password" inputmode="numeric" maxlength="8" placeholder="PIN" aria-label="PIN" required><button class="mb go">Conectar</button></form>';
    else h += '<h3>Rewind e Messenger ligados</h3><p>' + (gm() ? 'As contas dos jogadores entram sozinhas quando eles abrem a mesa. Perfis de NPC continuam no Portal do Narrador.' : s ? 'Você está conectado como <b>' + E(s.name) + '</b>.' : 'Conectando a sua conta…') + '</p>';
    h += '<div class="mi-b"><a class="mb go" href="rewind/" target="_blank" rel="noopener">Abrir o Rewind</a><button type="button" class="mb" data-a="messenger">Abrir o Messenger</button></div>' + erro() + '</section>';
    return h + '<section><h3>Últimos posts do grupo</h3>' + (!D.rewind ? '<p class="mnada">' + (D.mesa.campanha ? 'Carregando…' : 'Aparecem aqui depois de ligar as contas.') + '</p>' : D.rewind.length ? '<ol class="mposts">' + D.rewind.map(function (p) { return '<li style="--c:' + E(p.cor || '#888') + '"><b>' + E(p.quem) + '</b><small>' + E(p.comunidade) + ' · ' + E(p.topico) + '</small><p>' + E(p.texto) + '</p><time>' + hora(p.em) + '</time></li>'; }).join('') + '</ol>' : '<p class="mnada">Ninguém postou ainda.</p>') + '</section></div>';
  }
  function link() { var u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('mesa', D.mesa.codigo || (sess() || {}).codigo); return u.href; }
  function fmtRec(r) { return String(r || '').replace(/(.{4})(?=.)/g, '$1-'); }
  function tAjustes() {
    var s = sess(), h = '<div class="ma"><section><h3>Convite</h3><p>Quem abre o link já cai na mesa e só escolhe o nome.</p><div class="ma-cod"><strong>' + E(D.mesa.codigo) + '</strong><button type="button" class="mb go" data-a="convidar">Copiar convite</button></div>' + (D.mesa.trancada ? '<p class="mh-warn">A mesa está trancada: ninguém novo entra.</p>' : '') +
      (gm() ? '<div class="mi-b"><button type="button" class="mb" data-a="trancar">' + (D.mesa.trancada ? 'Destrancar a mesa' : 'Trancar a mesa') + '</button><button type="button" class="mb" data-a="novoconv">' + (ui.arm === 'conv' ? 'O código atual para de valer. Trocar?' : 'Trocar o código') + '</button></div>' : '') + '</section>' +
      '<section><h3>Seu código pessoal</h3><p>Serve para voltar à mesa e trazer a sua ficha em outro aparelho. Guarde e não mostre para ninguém.</p>' + (s.recuperar ? '<div class="ma-cod"><strong>' + (ui.mostra ? E(fmtRec(s.recuperar)) : '••••-••••-••••') + '</strong><button type="button" class="mb" data-a="mostra">' + (ui.mostra ? 'Esconder' : 'Mostrar') + '</button><button type="button" class="mb" data-a="copiarec">Copiar</button></div>' : '<p class="mnada">Você entrou neste aparelho com o código pessoal, então já tem ele guardado.</p>') + '</section>' +
      '<section><h3>O que os outros veem</h3><label class="mchk"><input type="checkbox" data-op="aberto"' + (D.eu.aberto ? ' checked' : '') + '><span>' + (gm() ? '<b>Mostrar minhas rolagens e onde estou</b><small>Desligado, os jogadores não veem nada do que você faz.</small>' : '<b>Mostrar PV, PM, rolagens e onde estou para o grupo</b><small>Desligado, só o mestre vê. A sua ficha completa, o seu dinheiro e os seus itens só o mestre vê, sempre.</small>') + '</span></label>' + (gm() ? '' : '<p class="me-n">Suas notas, notas do mapa e quadros particulares nunca vão para a mesa, nem para o mestre.</p>') + '</section>';
    if (gm()) h += '<section><h3>Jogadores</h3><ul class="mcart">' + jogadores().map(function (m) { return '<li>' + rosto(m, 's') + '<b>' + E(m.nome) + '</b><button type="button" class="mb" data-a="codigo" data-v="' + m.id + '">Novo código pessoal</button><button type="button" class="mb" data-a="remover" data-v="' + m.id + '">' + (ui.arm === 'r' + m.id ? 'Tirar mesmo?' : 'Tirar da mesa') + '</button></li>' + (ui.cods && ui.cods[m.id] ? '<li class="novo">Mande para ' + E(m.nome) + ': <strong>' + E(fmtRec(ui.cods[m.id])) + '</strong></li>' : ''); }).join('') + '</ul></section><section><h3>Nome da mesa</h3><form data-f="nomemesa" class="mlinha"><input name="nm" maxlength="60" required value="' + E(D.mesa.nome) + '" aria-label="Nome da mesa"><button class="mb go">Salvar</button></form></section>';
    return h + '<section><h3>Sair</h3><div class="mi-b">' + (M.list.length > 1 || gm() ? '<button type="button" class="mb" data-a="outra">Ir para outra mesa</button>' : '') + (gm() ? '<button type="button" class="mb del" data-a="encerrar">' + (ui.arm === 'fim' ? 'Apaga tudo da mesa, para todos. Encerrar?' : 'Encerrar a mesa') + '</button>' : '<button type="button" class="mb del" data-a="sair">' + (ui.arm === 'sair' ? 'Sair de vez? Sua carteira na mesa se perde' : 'Sair da mesa') + '</button>') + '</div>' + (gm() ? '' : '<p class="me-n">Sua ficha não muda se você sair.</p>') + '</section></div>';
  }
  /* mandar item ou dinheiro */
  function dialogo() {
    var d = ui.dlg, js = jogadores().filter(function (m) { return m.id !== me(); }), alvo = '<label>Para<select name="para"' + (gm() ? '' : ' required') + '>' + (gm() ? '<option value="">Todos os jogadores</option>' : js.length ? '' : '<option value="" disabled selected>ninguém na mesa ainda</option>') + js.map(function (m) { return '<option value="' + m.id + '"' + (d.para === m.id ? ' selected' : '') + '>' + E(m.nome) + '</option>'; }).join('') + '</select></label>', nota = '<label>Recado (opcional)<input name="nota" maxlength="140" autocomplete="off"></label>', t, c;
    if (d.t === 'din') { t = gm() ? 'Dar ou tirar dinheiro' : 'Mandar dinheiro'; c = (gm() ? '<label>O que fazer<select name="sinal"><option value="1">Dar</option><option value="-1">Tirar</option></select></label>' : '<p class="me-n">Você tem ' + yen(D.eu.saldo) + '.</p>') + '<label>Valor em ¥<input name="valor" type="number" min="1" max="' + (gm() ? 100000000 : D.eu.saldo) + '" step="1" required inputmode="numeric"></label>'; }
    else if (d.t === 'caixa') { t = d.s < 0 ? 'Anotar um gasto' : 'Anotar um ganho'; alvo = ''; c = '<p class="me-n">Você tem ' + yen(D.eu.saldo) + '.</p><label>Valor em ¥<input name="valor" type="number" min="1" step="1" required inputmode="numeric"' + (d.s < 0 ? ' max="' + D.eu.saldo + '"' : '') + '></label>'; nota = '<label>' + (d.s < 0 ? 'Com o quê?' : 'De onde veio?') + '<input name="nota" maxlength="140" autocomplete="off"></label>'; }
    else if (gm()) { t = 'Dar item'; c = '<label>Nome do item<input name="inome" maxlength="90" required autocomplete="off"></label><div class="m2"><label>Quantidade<input name="qtd" type="number" min="1" max="9999" value="1" required></label><label>Tipo<select name="cat">' + Object.keys(CATS).map(function (k) { return '<option value="' + k + '">' + CATS[k] + '</option>'; }).join('') + '</select></label><label>Peso<input name="peso" type="number" min="0" step="0.1" value="0"></label></div><label>Efeito<textarea name="efeito" rows="3" maxlength="2000" placeholder="O que o item faz"></textarea></label>'; }
    else { var L = itens(), cur = d.item || (L[0] ? L[0].o + ':' + L[0].id : ''); t = 'Mandar item'; c = L.length ? '<label>Item<select name="qual">' + L.map(function (i) { var v = i.o + ':' + i.id; return '<option value="' + E(v) + '"' + (v === cur ? ' selected' : '') + '>' + E(i.nome) + (i.qtd > 1 ? ' (você tem ' + i.qtd + ')' : '') + (i.posto ? ' · equipado' : '') + '</option>'; }).join('') + '</select></label><label>Quantidade<input name="qtd" type="number" min="1" max="9999" value="1" required></label>' : '<p class="mnada">Você não tem itens para mandar.</p>'; if (!L.length) d.vazio = true; }
    return '<div class="mdlg" data-a="dlgx"><form data-f="dlg" class="mdlg-c" role="dialog" aria-label="' + E(t) + '"><header><h3>' + t + '</h3><button type="button" class="mh-x" data-a="dlgx" aria-label="Fechar">×</button></header>' + (!gm() && d.t !== 'caixa' ? '<div class="mseg"><button type="button" data-a="modo" data-v="item" aria-pressed="' + (d.t === 'item') + '">Item</button><button type="button" data-a="modo" data-v="din" aria-pressed="' + (d.t === 'din') + '">Dinheiro</button></div>' : '') + alvo + c + nota + erro() + '<button class="mb go" ' + (ui.busy || d.vazio ? 'disabled' : '') + '>' + (d.t === 'caixa' ? 'Anotar' : 'Enviar') + '</button></form></div>';
  }
  function renda() { try { return FINANCIAL_TRAITS.find(function (i) { return traitIsOwned(i); }) || FINANCIAL_BASE; } catch (e) { return { name: 'Padrão', startingYen: 25000, weeklyYen: 6000 }; } }
  function dlg(o) { ui.dlg = Object.assign({ id: uuid() }, o); ui.err = ''; paint(); var i = $('.mdlg select,.mdlg input', hub); if (i) i.focus(); }
  /* ação que apaga algo pede um segundo clique */
  function arma(k, fn) { if (ui.arm === k) { ui.arm = ''; fn(); } else { ui.arm = k; paint(); clearTimeout(arma.t); arma.t = setTimeout(function () { ui.arm = ''; paint(); }, 4000); } }
  function mestre(acao, alvo, texto) { return call('mesa_mestre', { p_acao: acao, p_alvo: alvo || null, p_texto: texto || null }).then(function (r) { logo(); return r; }).catch(function (e) { say(e.message); throw e; }); }
  async function copiar(t, ok) { try { await navigator.clipboard.writeText(t); say(ok); } catch (e) { window.prompt('Copie:', t); } }
  function convidar() {
    var t = 'Entre na mesa "' + D.mesa.nome + '": ' + link(); if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({ title: D.mesa.nome, text: 'Entre na mesa "' + D.mesa.nome + '"', url: link() }).catch(function () {}); else copiar(t, 'Convite copiado! Mande para os jogadores.');
  }
  function clique(e) {
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, v = b.dataset.v;
    if (a === 'dlgx' && b.classList.contains('mdlg') && e.target !== b) return; if (b.tagName === 'A') return;
    if (a === 'fecha') return fecha(); if (a === 'dlgx') { ui.dlg = null; ui.err = ''; return paint(); }
    if (a === 'aba') { ui.aba = v; ui.err = ''; paint(); sfx('tab'); if (v === 'rewind') verRewind(); if (v === 'conversa') setTimeout(function () { var i = $('[name=fala]', hub); if (i && matchMedia('(pointer:fine)').matches) i.focus(); }, 30); return; }
    if (a === 'canal') { ui.canal = v; return paint(); } if (a === 'falar') { ui.canal = v; ui.aba = 'conversa'; return paint(); }
    if (a === 'convidar') return convidar(); if (a === 'troca') return entra(M.list.find(function (s) { return s.id === v; }));
    if (a === 'dar') return dlg({ t: 'item', para: v }); if (a === 'dar$') return dlg({ t: 'din', para: v }); if (a === 'mandar') return dlg({ t: 'item', item: v }); if (a === 'modo') return dlg({ t: v, para: ui.dlg.para, item: ui.dlg.item });
    if (a === 'caixa') return dlg({ t: 'caixa', s: +v });
    if (a === 'renda') return void call('mesa_caixa', { p_id: uuid(), p_valor: renda().weeklyYen, p_nota: 'Renda da semana' }).then(function () { sfx('confirm'); logo(); }).catch(function (x) { say(x.message); });
    if (a === 'ver') return void window.open(location.pathname + '?verficha=' + v, '_blank');
    if (a === 'novoq') return void novoQuadro(null); if (a === 'levaq') return void novoQuadro(CB().boards().list.find(function (x) { return x.id === v; })); if (a === 'irq') return vaiQuadro(v); if (a === 'delq') return arma('q' + v, function () { apagarQuadro(v); });
    if (a === 'trancar') return void mestre('trancar').catch(function () {}); if (a === 'novoconv') return arma('conv', function () { mestre('convite').then(function () { say('Código novo. O antigo não vale mais.'); }).catch(function () {}); });
    if (a === 'codigo') return void mestre('codigo', v).then(function (r) { ui.cods = ui.cods || {}; ui.cods[v] = r.recuperar; paint(); }).catch(function () {});
    if (a === 'remover') return arma('r' + v, function () { mestre('remover', v).catch(function () {}); });
    if (a === 'encerrar') return arma('fim', function () { mestre('encerrar').then(function () { solta(sess().id); say('Mesa encerrada.'); }).catch(function () {}); });
    if (a === 'sair') return arma('sair', function () { var s = sess(); call('mesa_sair').then(function () { solta(s.id); say('Você saiu da mesa.'); }).catch(function (x) { say(x.message); }); });
    if (a === 'outra') { M.cur = ''; keep(); limpa(); return paint(); }
    if (a === 'mostra') { ui.mostra = !ui.mostra; return paint(); } if (a === 'copiarec') return void copiar(fmtRec(sess().recuperar), 'Código pessoal copiado. Guarde num lugar só seu.');
    if (a === 'usaficha') return arma('uf', function () { var s = sess(); s.ficha = fichaId(); s.ult = null; lastFicha = ''; keep(); zero(); agenda(20); paint(); });
    if (a === 'trazer') { b.disabled = true; b.textContent = 'Trazendo…'; fichaDaMesa(call, me()).then(function (r) { return PhobiaFichas.trazer(r.ficha, function (id) { var s = sess(); s.ficha = id; s.ult = null; keep(); }); }).catch(function (x) { say(x.message); ui.html = null; paint(); }); return; }
    if (a === 'messenger') { fecha(); CB().open(); setTimeout(function () { var d = $('#cbRoot .cb-desk'); if (d && !d.classList.contains('big')) d.click(); window.PhobiaChat && PhobiaChat.open(); }, 80); return; }
    if (a === 'ligar') { ui.err = ''; bearer().then(function (t) { if (!t) throw Object.assign(new Error(ERR.SO_NARRADOR), {}); return rpc('mesa_ligar', { p_token: sess().token }, t); }).then(function () { say('Rewind e Messenger ligados à mesa.'); logo(); verRewind(); }).catch(function (x) { ui.err = x.message; paint(); }); }
  }
  async function envia(f) {
    var k = f.dataset.f, g = function (n) { var x = f.elements[n]; return x ? String(x.value).trim() : ''; }, r; if (ui.busy) return;
    if (k === 'fala') { var t = g('fala'); if (!t) return; f.elements.fala.value = ''; try { await call('mesa_falar', { p_texto: t, p_para: ui.canal === 'mesa' ? null : ui.canal }); sfx('tick'); logo(); } catch (e) { say(e.message); var c = $('[name=fala]', hub); if (c && !c.value) c.value = t; } return; }
    if (k === 'aviso') { if (!g('aviso')) return; try { await mestre('aviso', null, g('aviso')); f.elements.aviso.value = ''; var ax = $('[name=aviso]', hub); if (ax) ax.value = ''; } catch (e) {} return; }
    if (k === 'nomemesa') return void mestre('nome', null, g('nm')).then(function () { say('Nome salvo.'); }).catch(function () {});
    ui.busy = true; ui.err = ''; paint();
    try {
      if (k === 'criar') { r = await rpc('mesa_criar', { p_nome: g('nome'), p_mestre: g('mestre') }); ui.aba = 'ajustes'; entra(r); sfx('rankup'); }
      else if (k === 'entrar') { r = await rpc('mesa_entrar', { p_codigo: g('codigo'), p_nome: g('nome'), p_saldo: Math.max(0, Math.floor(+g('saldo') || 0)) }); r.ficha = fichaId(); ui.aba = 'grupo'; entra(r); sfx('rankup'); }
      else if (k === 'voltar') { r = await rpc('mesa_voltar', { p_recuperar: g('rec') }); if (r.papel === 'jogador') r.ficha = (M.list.find(function (s) { return s.id === r.id; }) || {}).ficha || '?'; ui.aba = 'grupo'; entra(r); }
      else if (k === 'pin') { var c2 = await rpc('phobia_login', { p_name: g('cnome'), p_pin: g('pin') }); await call('mesa_conta', { p_msg: c2.token }); contaErr = ''; usaConta(c2); logo(); }
      else if (k === 'dlg') {
        var d = ui.dlg, v = Math.floor(+g('valor') || 0), para = g('para') || null, nota = g('nota') || null;
        if (d.t === 'din') await call('mesa_dinheiro', { p_id: d.id, p_valor: v * (g('sinal') === '-1' ? -1 : 1), p_para: para, p_nota: nota });
        else if (d.t === 'caixa') await call('mesa_caixa', { p_id: d.id, p_valor: v * d.s, p_nota: nota });
        else if (gm()) await call('mesa_item', { p_id: d.id, p_para: para, p_nota: nota, p_dados: { nome: g('inome'), qtd: Math.max(1, +g('qtd') || 1), o: 'mochila', item: { category: g('cat'), weight: Math.max(0, +g('peso') || 0), effect: g('efeito') } } });
        else { var p = g('qual').split(':'); if (!await enviaItem(p[0], p.slice(1).join(':'), Math.max(1, +g('qtd') || 1), para, nota)) throw new Error('O item não saiu da sua mochila.'); }
        ui.dlg = null; sfx('confirm'); logo();
      }
    } catch (e) { ui.err = e.message; sfx('error'); }
    ui.busy = false; paint();
  }

  /* ---------- entrar e sair ---------- */
  function limpa() { clearTimeout(loopT); zero(); lastFicha = ''; contaErr = ''; sent.clear(); mapa(); botao(); try { CB().boards().list.filter(function (b) { return b.mesa; }).forEach(function (b) { CB().drop(b.id); }); saveState(true); } catch (e) {} }
  function entra(r) {
    if (!r) return; limpa(); var a = M.list.find(function (s) { return s.id === r.id; }); if (a) { if (a !== r) Object.assign(a, r); } else { a = r; M.list.push(a); } M.cur = r.id; keep(); ui.conv = null; ui.cod = ''; ui.canal = 'mesa'; botao(); paint(); agenda(10);
  }
  function solta(id) { M.list = M.list.filter(function (s) { return s.id !== id; }); if (M.cur === id) M.cur = ''; keep(); limpa(); ui.aba = 'grupo'; paint(); }

  /* ==========================================================
     VER FICHA (aba do mestre, isolada por ver-ficha.js)
     ========================================================== */
  async function fichaDaMesa(c, id) {   /* a cópia da mesa, com as imagens de volta no lugar */
    var r = await c('mesa_ficha_ver', { p_membro: id }), hs = [];
    function anda(o, fn) { for (var k in o) { if (typeof o[k] === 'string') fn(o, k); else if (o[k] && typeof o[k] === 'object') anda(o[k], fn); } }
    anda(r.ficha, function (o, k) { if (/^img:[0-9a-f]{24}$/.test(o[k])) hs.push(o[k].slice(4)); }); await pegar(hs, c);
    anda(r.ficha, function (o, k) { if (/^img:[0-9a-f]{24}$/.test(o[k])) o[k] = IMG[o[k].slice(4)] || ''; }); return r;
  }
  async function verFicha() {
    var L = (VER.mesa && VER.mesa.list) || [], s = L.find(function (x) { return x.id === VER.mesa.cur; }), b = document.createElement('div'); b.className = 'mesa-ver'; document.body.appendChild(b);
    function tela(t, n) { b.innerHTML = '<b>' + E(n || 'FICHA') + '</b><span>' + E(t) + '</span>'; }
    if (!s || s.papel !== 'mestre') return tela('Só o mestre abre a ficha de um jogador. Entre na mesa neste navegador e tente de novo.');
    function c(n, a) { return rpc(n, Object.assign({ p_token: s.token }, a)); }
    var versao = 0, rev = 0; document.addEventListener('beforeinput', function (e) { e.preventDefault(); }, true); ['pointerdown', 'pointermove', 'keydown'].forEach(function (t) { addEventListener(t, function () { ativo = Date.now(); }, { passive: true, capture: true }); });
    async function puxa() {
      var r = await fichaDaMesa(c, VER.id), f = r.ficha;
      var pg = versao ? state.page : 'characterPage', ws = versao ? state.workspace : 'sheet', sec = versao ? state.charSheet.sheetSection : 'core', y = scrollY;
      state = mergeDefaults(DEFAULT, f); state.mode = 'player'; state.mapMode = 'collage'; state.page = pg; state.workspace = ws; state.charSheet.sheetSection = sec; rehydrateAfterLargeRestore(); try { switchWorkspace(ws === 'sheet' ? 'sheet' : 'navigation'); } catch (e) {} scrollTo(0, y);
      versao = r.versao; document.title = r.nome + ' · Mesa'; tela('Ao vivo, só para ver. Mexer aqui não muda a ficha do jogador. Atualizada ' + hora(r.mudou_em), r.nome);
    }
    for (;;) {
      try { if (!document.hidden && Date.now() - ativo < 1800000) { var r = await c('mesa_sync', { p_rev: rev }); rev = r.rev; var m = (r.membros || []).find(function (x) { return x.id === VER.id; }); if (m && m.fora) return tela('Este jogador saiu da mesa.', m.nome); if (m && m.versao !== versao) await puxa(); if (!versao) await puxa(); } }
      catch (e) { tela(e.message); if (e.code === 'MESA_SESSAO') return; }
      await wait(3000);
    }
  }

  /* ---------- ligar ---------- */
  function depois(nome, fn) { var o = window[nome]; if (typeof o !== 'function' || o.__mesa) return; var w = function () { var r = o.apply(this, arguments); try { fn(); } catch (e) {} return r; }; w.__mesa = true; window[nome] = w; }
  function botoesMochila() {   /* "Mandar" direto no cartão do item */
    if (!sess() || gm() || !fichaOk()) return;
    document.querySelectorAll('#bpItemList .bp-item-card').forEach(function (c) { var a = $('.bp-item-actions', c); if (!a || $('.mesa-mandar', a)) return; var b = document.createElement('button'); b.type = 'button'; b.className = 'mesa-mandar'; b.title = 'Mandar para alguém da mesa'; b.textContent = '➜ MANDAR'; b.addEventListener('click', function (e) { e.stopPropagation(); abre('itens'); dlg({ t: 'item', item: 'mochila:' + c.dataset.bpId }); }); a.insertBefore(b, a.firstChild); });
  }
  async function init() {
    try { await phobiaReadyPromise; } catch (e) {} await wait(300);
    if (VER) return verFicha();
    depois('saveState', mudou); depois('renderBackpackList', botoesMochila); botao();
    document.addEventListener('phobia:dado', function (e) { var d = e.detail; evento('rolou ' + d.total + ' em ' + String(d.label || 'dados').slice(0, 60) + ' (' + String(d.expr).slice(0, 40) + ')', 'dado'); });
    document.addEventListener('visibilitychange', function () { sumiu = document.hidden ? Date.now() : 0; if (!document.hidden) { ativo = Date.now(); if (!busy) agenda(50); } });
    ['pointerdown', 'keydown', 'wheel'].forEach(function (t) { addEventListener(t, function () { var d = dorme(); ativo = Date.now(); if (d && !document.hidden && !busy) agenda(50); }, { passive: true, capture: true }); });
    var u = new URL(location.href), cod = u.searchParams.get('mesa');
    if (cod) {
      u.searchParams.delete('mesa'); try { history.replaceState(null, '', u.href); } catch (e) {} cod = cod.toUpperCase().slice(0, 12);
      var ja = M.list.find(function (s) { return s.codigo === cod && (s.papel === 'mestre' || !s.ficha || s.ficha === fichaId()); });
      if (ja) { M.cur = ja.id; keep(); abre('grupo'); } else { M.cur = ''; ui.cod = cod; abre(); rpc('mesa_convite', { p_codigo: cod }).then(function (r) { ui.conv = r; paint(); }).catch(function (e) { ui.err = e.message; paint(); }); }
    }
    if (sess()) { botoesMochila(); agenda(400); }
  }
  window.PhobiaMesa = { abrir: abre, fechar: fecha, ligada: function () { return !!sess() && !!D.rev && fichaOk(); }, quadroMudou: function (b) { quadroMudou(b); }, quadroPintou: marcas, quadroTitulo: quadroTitulo, novoQuadro: novoQuadro, apagarQuadro: apagarQuadro, _d: function () { return D; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
