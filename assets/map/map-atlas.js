/* ==========================================================
   PERSONA // PHOBIA — map-atlas.js
   Mapa 2D de Tokyo no espírito do mapa da cidade de Persona 5
   Royal: fundo vermelho com retícula, baía preta, rios, a linha
   Yamanote em anel com trens andando e os selos ilustrados dos
   distritos presos por um alfinete no ponto REAL da cidade.

   • Posições vêm de latitude/longitude reais (ATLAS_GEO), então o
     mapa fica fiel à geografia e aceita região nova com uma linha:
       1) adicione o distrito em DEFAULT.districts (index.html);
       2) coloque [lat, lon] em ATLAS_GEO aqui embaixo;
       3) salve a arte em assets/district-badges/<id>.webp.
     Distritos criados com d.geo = {lat, lon} também aparecem.
   • Selos que ficariam em cima um do outro se afastam sozinhos e
     ganham uma linha até o alfinete.
   • Arraste para mover, roda/pinça para zoom, clique abre o dossiê.
   ========================================================== */
(function () {
  'use strict';
  if (window.PhobiaAtlas) return;
  var NS = 'http://www.w3.org/2000/svg';
  var W = 1600, H = 1061, LON0 = 139.555, LAT0 = 35.745, KY = 1061 / 0.14, KX = KY * Math.cos(35.68 * Math.PI / 180);
  function P(lat, lon) { return [(lon - LON0) * KX, (LAT0 - lat) * KY]; }

  var ATLAS_GEO = {
    shibuya: [35.6595, 139.7005], shinjuku: [35.6950, 139.7020], harajuku: [35.6702, 139.7027], ikebukuro: [35.7295, 139.7109],
    akihabara: [35.6984, 139.7731], asakusa: [35.7148, 139.7967], ginza: [35.6717, 139.7650], roppongi: [35.6628, 139.7314],
    odaiba: [35.6268, 139.7753], meguro: [35.6339, 139.7158], nakano: [35.7074, 139.6658], kichijoji: [35.7032, 139.5797],
    koenji: [35.7053, 139.6496], shimokitazawa: [35.6614, 139.6680], yoyogi: [35.6717, 139.6949]
  };
  window.ATLAS_GEO = ATLAS_GEO;

  /* ---------- geografia (simplificada, coordenadas reais) ---------- */
  var BAY = [[35.700, 139.900], [35.652, 139.858], [35.646, 139.830], [35.652, 139.800], [35.656, 139.784], [35.663, 139.774], [35.655, 139.760], [35.640, 139.755], [35.628, 139.748], [35.612, 139.746], [35.590, 139.748], [35.560, 139.760], [35.560, 139.900]];
  var ODAIBA = [[35.636, 139.766], [35.634, 139.786], [35.622, 139.792], [35.614, 139.781], [35.618, 139.768], [35.628, 139.763]];
  var RIVERS = [
    [[35.770, 139.800], [35.735, 139.802], [35.712, 139.800], [35.695, 139.788], [35.680, 139.787], [35.664, 139.776]],
    [[35.700, 139.575], [35.703, 139.610], [35.704, 139.640], [35.699, 139.672], [35.696, 139.700], [35.709, 139.718], [35.705, 139.748], [35.700, 139.766], [35.697, 139.787]],
    [[35.651, 139.688], [35.643, 139.700], [35.633, 139.715], [35.621, 139.734], [35.613, 139.746]],
    [[35.790, 139.775], [35.760, 139.815], [35.720, 139.845], [35.680, 139.858], [35.652, 139.862]]
  ];
  var PARKS = [[35.6717, 139.6949, 28], [35.6764, 139.6993, 22], [35.6852, 139.7100, 24], [35.7148, 139.7730, 22], [35.6852, 139.7528, 34], [35.6998, 139.5730, 22]];
  var YAMANOTE = [[35.6812, 139.7671], [35.6750, 139.7630], [35.6663, 139.7583], [35.6555, 139.7570], [35.6457, 139.7476], [35.6285, 139.7388], [35.6197, 139.7286], [35.6262, 139.7235], [35.6339, 139.7158], [35.6467, 139.7101], [35.6580, 139.7016], [35.6702, 139.7027], [35.6830, 139.7020], [35.6896, 139.7006], [35.7013, 139.7000], [35.7128, 139.7038], [35.7212, 139.7066], [35.7295, 139.7109], [35.7318, 139.7286], [35.7334, 139.7393], [35.7365, 139.7470], [35.7380, 139.7608], [35.7278, 139.7708], [35.7206, 139.7781], [35.7138, 139.7773], [35.7075, 139.7748], [35.6984, 139.7731], [35.6917, 139.7709]];
  var LINES = [
    { id: 'chuo', name: 'Linha Chūō', color: '#ff8a1f', pts: [[35.6812, 139.7671], [35.6917, 139.7709], [35.6995, 139.7650], [35.6860, 139.7300], [35.6896, 139.7006], [35.7006, 139.6970], [35.7060, 139.6830], [35.7058, 139.6657], [35.7053, 139.6496], [35.7049, 139.6359], [35.7046, 139.6200], [35.7037, 139.5994], [35.7031, 139.5798]] },
    { id: 'ginza', name: 'Linha Ginza', color: '#f6b100', pts: [[35.6580, 139.7016], [35.6650, 139.7120], [35.6727, 139.7241], [35.6770, 139.7370], [35.6700, 139.7500], [35.6663, 139.7583], [35.6717, 139.7640], [35.6820, 139.7740], [35.6917, 139.7709], [35.7075, 139.7748], [35.7138, 139.7773], [35.7117, 139.7977]] },
    { id: 'inokashira', name: 'Linha Inokashira', color: '#b06bff', pts: [[35.6580, 139.7016], [35.6605, 139.6730], [35.6614, 139.6680], [35.6680, 139.6500], [35.6900, 139.6000], [35.7031, 139.5798]] },
    { id: 'hibiya', name: 'Linha Hibiya', color: '#b5b5ac', pts: [[35.6467, 139.7101], [35.6628, 139.7314], [35.6630, 139.7450], [35.6717, 139.7640], [35.6812, 139.7760], [35.6984, 139.7731]] },
    { id: 'yurikamome', name: 'Yurikamome', color: '#28c8e8', dash: true, pts: [[35.6663, 139.7583], [35.6620, 139.7610], [35.6480, 139.7590], [35.6370, 139.7640], [35.6300, 139.7780], [35.6255, 139.7714]] }
  ];
  var STATIONS = { 'Shibuya': [35.6580, 139.7016], 'Shinjuku': [35.6896, 139.7006], 'Ikebukuro': [35.7295, 139.7109], 'Ueno': [35.7138, 139.7773], 'Tokyo': [35.6812, 139.7671], 'Shinagawa': [35.6285, 139.7388], 'Akihabara': [35.6984, 139.7731] };

  var root = null, svg = null, vb = { x: 0, y: 0, w: W, h: H }, built = false, layout = {}, hoverId = null, tip = null;
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function pathOf(list, close) { return list.map(function (ll, i) { var p = P(ll[0], ll[1]); return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('') + (close ? 'Z' : ''); }
  function smooth(list, close) {
    var pts = list.map(function (ll) { return P(ll[0], ll[1]); }), n = pts.length, d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 0; i < (close ? n : n - 1); i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      if (!close) { p0 = pts[Math.max(0, i - 1)]; p3 = pts[Math.min(n - 1, i + 2)]; }
      var c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += 'C' + c1[0].toFixed(1) + ' ' + c1[1].toFixed(1) + ' ' + c2[0].toFixed(1) + ' ' + c2[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d + (close ? 'Z' : '');
  }
  function S() { try { return state; } catch (e) { return null; } }
  function badgeSrc(id, d) { if (d && typeof d.badge === 'string' && /^data:image\//.test(d.badge)) return d.badge; try { return DISTRICT_BADGE_IMAGES[id] || ''; } catch (e) { return ''; } }
  function geoOf(id, d) { if (d && d.geo && isFinite(d.geo.lat) && isFinite(d.geo.lon)) return [d.geo.lat, d.geo.lon]; return ATLAS_GEO[id] || null; }
  function statusLabel(s) { try { return STATUS[s] || s; } catch (e) { return s; } }

  /* ---------- camadas fixas ---------- */
  function buildStatic() {
    svg.innerHTML = '';
    var defs = el('defs', {}, svg);
    defs.innerHTML = '<pattern id="atpDots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="2.1" fill="#fff" opacity=".22"/></pattern>' +
      '<pattern id="atpDotsDark" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="5" cy="5" r="1.7" fill="#000" opacity=".2"/></pattern>' +
      '<pattern id="atpStreets" width="64" height="64" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)"><path d="M0 22H64M0 50H64M18 0V64M44 0V64" stroke="#fff" stroke-width="1.4" opacity=".09"/><path d="M0 0L64 64" stroke="#fff" stroke-width="1" opacity=".05"/></pattern>' +
      '<pattern id="atpStripes" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><rect width="9" height="26" fill="#000" opacity=".11"/></pattern>' +
      '<radialGradient id="atpGlow" cx="58%" cy="42%" r="70%"><stop offset="0" stop-color="var(--atp-land2)"/><stop offset="1" stop-color="var(--atp-land)"/></radialGradient>';
    var g = el('g', { class: 'atp-cam' }, svg);
    el('rect', { x: -800, y: -600, width: W + 1600, height: H + 1200, fill: 'url(#atpGlow)' }, g);
    el('rect', { x: -800, y: -600, width: W + 1600, height: H + 1200, fill: 'url(#atpStreets)' }, g);
    el('rect', { x: -800, y: -600, width: W + 1600, height: H + 1200, fill: 'url(#atpStripes)', class: 'atp-stripes' }, g);
    el('rect', { x: -800, y: -600, width: W + 1600, height: H + 1200, fill: 'url(#atpDotsDark)' }, g);
    PARKS.forEach(function (p) { var c = P(p[0], p[1]); el('circle', { cx: c[0], cy: c[1], r: p[2], class: 'atp-park' }, g); });
    RIVERS.forEach(function (r) { var d = smooth(r); el('path', { d: d, class: 'atp-river-o' }, g); el('path', { d: d, class: 'atp-river' }, g); });
    var bay = pathOf(BAY, true);
    el('path', { d: bay, class: 'atp-bay-o' }, g); el('path', { d: bay, class: 'atp-bay' }, g); el('path', { d: bay, fill: 'url(#atpDots)' }, g);
    var isl = pathOf(ODAIBA, true); el('path', { d: isl, class: 'atp-isle' }, g);
    var bayLbl = P(35.598, 139.815); var t = el('text', { x: bayLbl[0], y: bayLbl[1], class: 'atp-sea' }, g); t.textContent = 'BAÍA DE TÓQUIO 東京湾';
    LINES.forEach(function (L) { var d = smooth(L.pts); el('path', { d: d, class: 'atp-line-o' }, g); el('path', { d: d, class: 'atp-line' + (L.dash ? ' dash' : ''), style: 'stroke:' + L.color }, g); });
    var yd = smooth(YAMANOTE, true);
    el('path', { d: yd, class: 'atp-yama-o' }, g); el('path', { d: yd, class: 'atp-yama' }, g); el('path', { d: yd, class: 'atp-yama-c' }, g);
    var yamaPath = el('path', { d: yd, id: 'atpYamaPath', fill: 'none', stroke: 'none' }, g);
    for (var i = 0; i < 4; i++) {
      var tr = el('g', { class: 'atp-train' }, g);
      el('rect', { x: -9, y: -4, width: 18, height: 8, rx: 3 }, tr);
      var am = el('animateMotion', { dur: (64 + i * 3) + 's', repeatCount: 'indefinite', rotate: 'auto', begin: (-i * 16) + 's', keyPoints: i % 2 ? '1;0' : '0;1', keyTimes: '0;1', calcMode: 'linear' }, tr);
      var mp = el('mpath', {}, am); mp.setAttributeNS('http://www.w3.org/1999/xlink', 'href', '#atpYamaPath'); mp.setAttribute('href', '#atpYamaPath');
    }
    Object.keys(STATIONS).forEach(function (k) { var c = P(STATIONS[k][0], STATIONS[k][1]); el('circle', { cx: c[0], cy: c[1], r: 7, class: 'atp-st' }, g); });
    var yl = P(35.7180, 139.7560); var ylt = el('text', { x: yl[0], y: yl[1], class: 'atp-yama-lbl' }, g); ylt.textContent = 'JR YAMANOTE';
    var comp = el('g', { class: 'atp-compass', transform: 'translate(' + (W - 70) + ' 80)' }, g);
    comp.innerHTML = '<circle r="34"/><path d="M0 -28 L9 4 L0 -2 L-9 4Z" class="n"/><path d="M0 28 L9 -4 L0 2 L-9 -4Z"/><text y="-38">N</text>';
    el('g', { id: 'atpLeaders' }, g);
    el('g', { id: 'atpPins' }, g);
    el('g', { id: 'atpBadges' }, g);
    built = true;
  }

  /* ---------- distribui os selos sem sobrepor ---------- */
  function computeLayout(ids, size) {
    var items = ids.map(function (id) { var a = P(layout[id].geo[0], layout[id].geo[1]); return { id: id, ax: a[0], ay: a[1], x: a[0], y: a[1] - size * .35 }; });
    var minD = size * .92;
    for (var it = 0; it < 260; it++) {
      for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) {
        var A = items[i], B = items[j], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || .01;
        if (d < minD) { var push = (minD - d) / 2, ux = dx / d, uy = dy / d; A.x -= ux * push; A.y -= uy * push; B.x += ux * push; B.y += uy * push; }
      }
      items.forEach(function (o) { o.x += (o.ax - o.x) * .04; o.y += (o.ay - size * .35 - o.y) * .04; o.x = Math.max(size / 2, Math.min(W - size / 2, o.x)); o.y = Math.max(size / 2, Math.min(H - size / 2, o.y)); });
    }
    items.forEach(function (o) { layout[o.id].x = o.x; layout[o.id].y = o.y; layout[o.id].ax = o.ax; layout[o.id].ay = o.ay; });
  }
  function rot(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997; return (h % 9) - 4; }

  function render() {
    if (!root) return;
    var st = S(); if (!st || !st.districts) return;
    if (!built) buildStatic();
    var ids = Object.keys(st.districts).filter(function (id) { return geoOf(id, st.districts[id]); });
    var sig = ids.join(',');
    if (render.sig !== sig) { layout = {}; ids.forEach(function (id) { layout[id] = { geo: geoOf(id, st.districts[id]) }; }); computeLayout(ids, 150); render.sig = sig; }
    var LG = svg.querySelector('#atpLeaders'), PG = svg.querySelector('#atpPins'), BG = svg.querySelector('#atpBadges');
    LG.innerHTML = ''; PG.innerHTML = ''; BG.innerHTML = '';
    var order = ids.slice().sort(function (a, b) { return (a === st.selected) - (b === st.selected) || layout[a].y - layout[b].y; });
    order.forEach(function (id) {
      var d = st.districts[id], L = layout[id], locked = st.mode === 'player' && d.state === 'locked', sel = st.selected === id, size = sel ? 176 : 150, src = badgeSrc(id, d);
      if (Math.hypot(L.x - L.ax, L.y + 60 - L.ay) > 40) el('path', { d: 'M' + L.ax + ' ' + L.ay + 'L' + L.x + ' ' + (L.y + size * .3), class: 'atp-leader' }, LG);
      el('circle', { cx: L.ax, cy: L.ay, r: sel ? 9 : 6.5, class: 'atp-pin s-' + d.state }, PG);
      var g = el('g', { class: 'atp-d s-' + d.state + (locked ? ' locked' : '') + (sel ? ' sel' : ''), transform: 'translate(' + L.x.toFixed(1) + ' ' + L.y.toFixed(1) + ') rotate(' + rot(id) + ')', tabindex: '0', role: 'button', 'data-id': id, 'aria-label': locked ? 'Distrito bloqueado' : 'Abrir ' + d.name }, BG);
      var inner = el('g', { class: 'atp-d-in' }, g);
      if (sel) el('circle', { r: size * .62, class: 'atp-ring' }, inner);
      if (src && !locked) el('image', { href: src, x: -size / 2, y: -size / 2, width: size, height: size, preserveAspectRatio: 'xMidYMid meet', class: 'atp-img' }, inner);
      else {
        el('path', { d: 'M' + (-size * .45) + ' ' + (-size * .32) + 'L' + (size * .42) + ' ' + (-size * .42) + 'L' + (size * .47) + ' ' + (size * .36) + 'L' + (-size * .4) + ' ' + (size * .44) + 'Z', class: 'atp-fallback' }, inner);
        var tx = el('text', { y: locked ? -4 : 8, class: 'atp-fb-name' }, inner); tx.textContent = locked ? '???' : (d.name || id).toUpperCase();
        if (locked) { var l2 = el('text', { y: 26, class: 'atp-fb-sub' }, inner); l2.textContent = '🔒 BLOQUEADO'; }
      }
      if (!locked && d.state && d.state !== 'discovered' && d.state !== 'locked') { var chip = el('g', { class: 'atp-chip', transform: 'translate(' + (size * .32) + ' ' + (-size * .44) + ')' }, inner); el('rect', { x: -2, y: -11, width: 86, height: 20, rx: 3 }, chip); var ct = el('text', { x: 41, y: 4 }, chip); ct.textContent = String(statusLabel(d.state)).toUpperCase().slice(0, 12); }
    });
    var n = root.querySelector('.atp-count'); if (n) n.textContent = ids.length + ' REGIÕES';
    applyView();
  }

  /* ---------- câmera ---------- */
  function applyView() { if (!svg) return; svg.setAttribute('viewBox', vb.x.toFixed(1) + ' ' + vb.y.toFixed(1) + ' ' + vb.w.toFixed(1) + ' ' + vb.h.toFixed(1)); if (document.body.classList.contains('map3d-on')) return; var z = document.getElementById('atlasTokyoZoom'); if (z) z.textContent = Math.round(W / vb.w * 100) + '%'; }
  function clampView() { var r = svg.getBoundingClientRect(), ar = r.width && r.height ? r.height / r.width : H / W; vb.w = Math.max(W / 4, Math.min(W * 1.6, vb.w)); vb.h = vb.w * ar; vb.x = Math.max(-W * .3, Math.min(W * 1.3 - vb.w, vb.x)); vb.y = Math.max(-H * .3, Math.min(H * 1.3 - vb.h, vb.y)); }
  function fit() {
    var r = svg.getBoundingClientRect(); if (!r.width) return;
    var ids = Object.keys(layout); var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    ids.forEach(function (id) { var L = layout[id]; if (L.x == null) return; x0 = Math.min(x0, L.x - 95, L.ax - 20); y0 = Math.min(y0, L.y - 95); x1 = Math.max(x1, L.x + 95, L.ax + 20); y1 = Math.max(y1, L.y + 95, L.ay + 20); });
    if (x0 > x1) { x0 = 0; y0 = 0; x1 = W; y1 = H; }
    /* área livre na tela: tira o HUD de cima e o dossiê da direita, se estiver aberto */
    var dos = document.getElementById('districtDossierPanel'), dr = dos && dos.getBoundingClientRect(), padR = dr && dr.width && dr.left < r.right && dr.right > r.left + r.width * .5 ? r.right - dr.left + 16 : 24;
    var padT = Math.min(r.height * .22, 190), padL = 24, padB = 70, fw = Math.max(200, r.width - padL - padR), fh = Math.max(200, r.height - padT - padB);
    var k = Math.max((x1 - x0) / fw, (y1 - y0) / fh);
    vb.w = r.width * k; vb.h = r.height * k; vb.x = x0 - padL * k - (fw * k - (x1 - x0)) / 2; vb.y = y0 - padT * k - (fh * k - (y1 - y0)) / 2;
    vb.h = vb.w * r.height / r.width; applyView();
  }
  function zoomAt(f, cx, cy) { var r = svg.getBoundingClientRect(); var px = vb.x + (cx - r.left) / r.width * vb.w, py = vb.y + (cy - r.top) / r.height * vb.h; vb.w *= f; vb.h *= f; clampView(); vb.x = px - (cx - r.left) / r.width * vb.w; vb.y = py - (cy - r.top) / r.height * vb.h; clampView(); applyView(); }
  function focusOn(id, f) { var L = layout[id]; if (!L) return; var tw = W / (f || 2), th = tw * H / W, sx = vb.x, sy = vb.y, sw = vb.w, t0 = performance.now(); var tx = L.x - tw / 2, ty = L.y - th / 2;
    (function step(t) { var k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3); vb.w = sw + (tw - sw) * e; vb.x = sx + (tx - sx) * e; vb.y = sy + (ty - sy) * e; clampView(); applyView(); if (k < 1) requestAnimationFrame(step); })(t0); }

  function showTip(id, ev) {
    var st = S(), d = st && st.districts[id]; if (!d || !tip) return;
    var locked = st.mode === 'player' && d.state === 'locked';
    tip.innerHTML = locked ? '<b>???</b><span>Distrito ainda bloqueado</span>' : '<small>' + (d.code || '') + ' · ' + (d.jp || '') + '</small><b>' + (d.name || id) + '</b><span>' + String(statusLabel(d.state || '')).toUpperCase() + (d.tags && d.tags.length ? ' · ' + d.tags.slice(0, 3).join(' · ') : '') + '</span>';
    var r = root.getBoundingClientRect(); tip.style.left = (ev.clientX - r.left + 16) + 'px'; tip.style.top = (ev.clientY - r.top + 14) + 'px'; tip.hidden = false;
  }

  function init() {
    var shell = document.querySelector('#mapPage .map-shell') || document.querySelector('.map-shell'); if (!shell || root) return;
    root = document.createElement('div'); root.id = 'atlasP5'; root.className = 'atp';
    root.innerHTML = '<svg class="atp-svg" xmlns="http://www.w3.org/2000/svg" aria-label="Mapa de Tokyo" role="img"></svg>' +
      '<div class="atp-legend"><span class="atp-count"></span><span><i style="background:#7ad04a"></i>Yamanote</span><span><i style="background:#ff8a1f"></i>Chūō</span><span><i style="background:#f6b100"></i>Ginza</span><span><i style="background:#b06bff"></i>Inokashira</span><span><i style="background:#28c8e8"></i>Yurikamome</span></div>' +
      '<div class="atp-tip" hidden></div>';
    var vp = shell.querySelector('#atlasTokyoViewport'); shell.insertBefore(root, vp || shell.firstChild); shell.classList.add('atp-on');
    svg = root.querySelector('svg'); tip = root.querySelector('.atp-tip');
    var drag = null, pts = new Map(), moved = false;
    svg.addEventListener('pointerdown', function (e) { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { var tg = e.target.closest && e.target.closest('.atp-d'); drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y, id: tg ? tg.dataset.id : null }; moved = false; } svg.setPointerCapture(e.pointerId); });
    svg.addEventListener('pointermove', function (e) {
      var g = e.target.closest && e.target.closest('.atp-d');
      if (!pts.size) { if (g) { hoverId = g.dataset.id; showTip(hoverId, e); } else if (tip) tip.hidden = true; return; }
      var prev = pts.get(e.pointerId); if (!prev) return;
      if (pts.size === 2) { var arr = Array.from(pts.values()), other = arr[0] === prev ? arr[1] : arr[0], d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y); if (d0 > 0 && d1 > 0) zoomAt(d0 / d1, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = true; return; }
      if (!drag) return; var r = svg.getBoundingClientRect(), dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      vb.x = drag.vx - dx / r.width * vb.w; vb.y = drag.vy - dy / r.height * vb.h; clampView(); applyView(); if (tip) tip.hidden = true;
    });
    var up = function (e) { pts.delete(e.pointerId); if (!pts.size) drag = null; };
    svg.addEventListener('pointerup', function (e) { var id = drag && drag.id, wasMove = moved; up(e); if (id && !wasMove) open(id); });
    svg.addEventListener('pointercancel', up); svg.addEventListener('pointerleave', function () { if (tip) tip.hidden = true; });
    svg.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener('dblclick', function (e) { var g = e.target.closest && e.target.closest('.atp-d'); if (g) { focusOn(g.dataset.id, 2.4); return; } zoomAt(.6, e.clientX, e.clientY); });
    svg.addEventListener('keydown', function (e) { var g = e.target.closest && e.target.closest('.atp-d'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(g.dataset.id); } });
    /* usa os botões − / + / Ajustar que já existem no canto do mapa */
    var ctl = shell.querySelector('.map-controls');
    if (ctl) ctl.addEventListener('click', function (e) {
      if (document.body.classList.contains('map3d-on') || shell.classList.contains('submap-active')) return;
      var b = e.target.closest('button'); if (!b) return; var r = svg.getBoundingClientRect();
      if (b.id === 'zoomIn') zoomAt(1 / 1.25, r.left + r.width / 2, r.top + r.height / 2); else if (b.id === 'zoomOut') zoomAt(1.25, r.left + r.width / 2, r.top + r.height / 2); else if (b.id === 'resetView') fit(); else return;
      e.stopPropagation(); e.preventDefault();
    }, true);
    window.addEventListener('resize', function () { clearTimeout(init.rt); init.rt = setTimeout(fit, 150); });
    render(); requestAnimationFrame(fit);
  }
  function open(id) { try { if (typeof selectDistrict === 'function') selectDistrict(id); } catch (e) { console.warn(e); } }

  /* re-desenha sempre que o mapa antigo re-desenha (seleção, status, modo jogador/mestre) */
  function hook() {
    try {
      if (typeof window.renderDistricts === 'function' && !window.renderDistricts.__atp) {
        var old = window.renderDistricts; var wrapped = function () { var r = old.apply(this, arguments); try { render(); } catch (e) { console.warn('[atlas]', e); } return r; }; wrapped.__atp = true; window.renderDistricts = wrapped;
      }
    } catch (e) {}
  }
  window.PhobiaAtlas = { render: render, fit: function () { fit(); }, focus: focusOn, geo: ATLAS_GEO };
  function start() { hook(); init(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 0); }); else setTimeout(start, 0);
})();
