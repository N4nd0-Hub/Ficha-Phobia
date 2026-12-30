/* ==========================================================
   PERSONA // PHOBIA — map-atlas.js  (v2)
   Mapa 2D de Tokyo inspirado no mapa da cidade de Persona 5 Royal.

   • Posições partem de latitude/longitude reais (ATLAS_GEO). O mapa
     é "esticado" só na horizontal e na vertical para dar espaço entre
     os selos: quem está ao norte continua ao norte, quem está a leste
     continua a leste, e rios, trilhos e baía esticam junto.
   • Região nova: distrito em DEFAULT.districts (index.html), [lat, lon]
     em ATLAS_GEO e a arte em assets/district-badges/<id>.webp. O
     espaçamento se recalcula sozinho. Distritos com d.geo = {lat, lon}
     também aparecem.
   • Os selos são artes em preto e branco pintadas na cor do tema.
   • Rota: ao trocar de distrito, traça o caminho de trem entre os dois.
   • Sinais cognitivos e fundo personalizado funcionam aqui também.
   ========================================================== */
(function () {
  'use strict';
  if (window.PhobiaAtlas) return;
  var NS = 'http://www.w3.org/2000/svg', SZ = 156, ASP = 1650 / 1710;
  var LON0 = 139.555, LAT0 = 35.745, KY = 7579, KX = KY * Math.cos(35.68 * Math.PI / 180);
  var still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  var ATLAS_GEO = {
    shibuya: [35.6595, 139.7005], shinjuku: [35.6950, 139.7020], harajuku: [35.6702, 139.7060], ikebukuro: [35.7295, 139.7109],
    akihabara: [35.6984, 139.7731], asakusa: [35.7148, 139.7967], ginza: [35.6717, 139.7650], roppongi: [35.6628, 139.7314],
    odaiba: [35.6268, 139.7753], meguro: [35.6339, 139.7158], nakano: [35.7074, 139.6658], kichijoji: [35.7032, 139.5797],
    koenji: [35.7053, 139.6496], shimokitazawa: [35.6614, 139.6680], yoyogi: [35.6717, 139.6949]
  };
  window.ATLAS_GEO = ATLAS_GEO;

  /* ---------- geografia simplificada, em coordenadas reais ---------- */
  var BAY = [[35.30, 140.6], [35.648, 140.6], [35.640, 139.930], [35.634, 139.895], [35.646, 139.872], [35.642, 139.850], [35.648, 139.832], [35.645, 139.812], [35.653, 139.800], [35.655, 139.784], [35.664, 139.776], [35.657, 139.764], [35.648, 139.760], [35.638, 139.757], [35.629, 139.751], [35.617, 139.752], [35.606, 139.758], [35.594, 139.752], [35.578, 139.760], [35.560, 139.772], [35.545, 139.790], [35.530, 139.770], [35.30, 139.72]];
  var ISLES = [
    [[35.6365, 139.7665], [35.6350, 139.7860], [35.6250, 139.7930], [35.6160, 139.7850], [35.6175, 139.7720], [35.6270, 139.7650]],
    [[35.6590, 139.7770], [35.6500, 139.7690], [35.6460, 139.7750], [35.6550, 139.7835]],
    [[35.6120, 139.7640], [35.6060, 139.7700], [35.5930, 139.7680], [35.5950, 139.7600]]
  ];
  var RIVERS = [
    { w: 20, pts: [[35.830, 139.730], [35.790, 139.765], [35.752, 139.800], [35.733, 139.808], [35.712, 139.801], [35.695, 139.790], [35.680, 139.788], [35.664, 139.777]] },
    { w: 9, pts: [[35.700, 139.560], [35.697, 139.600], [35.689, 139.640], [35.697, 139.676], [35.706, 139.690], [35.713, 139.712], [35.706, 139.736], [35.700, 139.755], [35.6975, 139.772], [35.695, 139.790]] },
    { w: 9, pts: [[35.654, 139.684], [35.643, 139.700], [35.632, 139.711], [35.622, 139.727], [35.618, 139.745], [35.617, 139.752]] },
    { w: 26, pts: [[35.830, 139.700], [35.790, 139.760], [35.752, 139.822], [35.715, 139.846], [35.680, 139.852], [35.646, 139.851], [35.625, 139.851]] },
    { w: 22, pts: [[35.655, 139.480], [35.625, 139.580], [35.600, 139.640], [35.570, 139.690], [35.540, 139.730], [35.530, 139.770]] }
  ];
  /* avenidas: radiais e anéis que dão a cara da cidade */
  var ROADS = [
    [[35.760, 139.640], [35.720, 139.640], [35.690, 139.655], [35.660, 139.660], [35.625, 139.680], [35.590, 139.715]],
    [[35.745, 139.690], [35.715, 139.685], [35.690, 139.686], [35.660, 139.688], [35.635, 139.700], [35.615, 139.725]],
    [[35.690, 139.480], [35.672, 139.600], [35.678, 139.660], [35.689, 139.700], [35.686, 139.730], [35.681, 139.745]],
    [[35.722, 139.480], [35.712, 139.600], [35.699, 139.670], [35.694, 139.700], [35.693, 139.745], [35.692, 139.800], [35.700, 139.900]],
    [[35.630, 139.600], [35.650, 139.670], [35.659, 139.700], [35.672, 139.724], [35.679, 139.740]],
    [[35.780, 139.690], [35.730, 139.715], [35.711, 139.735], [35.692, 139.760]],
    [[35.780, 139.790], [35.728, 139.790], [35.707, 139.775], [35.680, 139.773], [35.660, 139.757], [35.630, 139.742], [35.560, 139.720]],
    [[35.663, 139.700], [35.661, 139.731], [35.658, 139.751]]
  ];
  /* lat, lon, meia-largura e meia-altura no desenho */
  var PARKS = [[35.6722, 139.6920, 44, 34], [35.6852, 139.7120, 34, 20], [35.7170, 139.7720, 24, 26], [35.6985, 139.5730, 30, 18], [35.6852, 139.7528, 48, 38]];
  var LINES = [
    { id: 'yamanote', name: 'Yamanote', color: '#8ddc4e', loop: true, pts: [[35.6812, 139.7671], [35.6750, 139.7630], [35.6663, 139.7583], [35.6555, 139.7570], [35.6457, 139.7476], [35.6285, 139.7388], [35.6197, 139.7286], [35.6262, 139.7235], [35.6339, 139.7158], [35.6467, 139.7101], [35.6580, 139.7016], [35.6702, 139.7027], [35.6830, 139.7020], [35.6896, 139.7006], [35.7013, 139.7000], [35.7128, 139.7038], [35.7212, 139.7066], [35.7295, 139.7109], [35.7318, 139.7286], [35.7334, 139.7393], [35.7365, 139.7470], [35.7380, 139.7608], [35.7278, 139.7708], [35.7206, 139.7781], [35.7138, 139.7773], [35.7075, 139.7748], [35.6984, 139.7731], [35.6917, 139.7709]] },
    { id: 'chuo', name: 'Chūō', color: '#ff9a2e', pts: [[35.6812, 139.7671], [35.6917, 139.7709], [35.6995, 139.7650], [35.7020, 139.7530], [35.6860, 139.7300], [35.6800, 139.7130], [35.6896, 139.7006], [35.7006, 139.6970], [35.7060, 139.6830], [35.7058, 139.6657], [35.7053, 139.6496], [35.7049, 139.6359], [35.7046, 139.6200], [35.7037, 139.5994], [35.7031, 139.5798]] },
    { id: 'ginza', name: 'Ginza', color: '#ffd23c', pts: [[35.6580, 139.7016], [35.6650, 139.7120], [35.6727, 139.7241], [35.6770, 139.7370], [35.6700, 139.7500], [35.6663, 139.7583], [35.6717, 139.7640], [35.6820, 139.7740], [35.6917, 139.7709], [35.7075, 139.7748], [35.7138, 139.7773], [35.7117, 139.7977]] },
    { id: 'inokashira', name: 'Inokashira', color: '#c08bff', pts: [[35.6580, 139.7016], [35.6550, 139.6840], [35.6614, 139.6680], [35.6688, 139.6500], [35.6820, 139.6150], [35.7031, 139.5798]] },
    { id: 'hibiya', name: 'Hibiya', color: '#d7d7cf', pts: [[35.6467, 139.7101], [35.6510, 139.7220], [35.6628, 139.7314], [35.6630, 139.7450], [35.6735, 139.7510], [35.6717, 139.7640], [35.6745, 139.7790], [35.6900, 139.7785], [35.6984, 139.7731]] },
    { id: 'yurikamome', name: 'Yurikamome', color: '#5fe0ff', pts: [[35.6663, 139.7583], [35.6590, 139.7610], [35.6480, 139.7590], [35.6385, 139.7600], [35.6345, 139.7680], [35.6300, 139.7780], [35.6255, 139.7714]] }
  ];
  /* estação em que se desce, quando não é a mais próxima do selo */
  var STOP = { shibuya: [35.6580, 139.7016], shinjuku: [35.6896, 139.7006], harajuku: [35.6702, 139.7027], yoyogi: [35.6702, 139.7027] };

  /* ==========================================================
     PROJEÇÃO COM ESPAÇAMENTO
     ========================================================== */
  function raw(lat, lon) { return [(lon - LON0) * KX, (LAT0 - lat) * KY]; }
  /* interpolação monotônica: nunca dobra o mapa e dá para inverter */
  function axis(nodes, vals) {
    var n = nodes.length, d = [], m = [], i;
    if (n < 2) { var o = n ? vals[0] - nodes[0] : 0; return { f: function (x) { return x + o; }, g: function (y) { return y - o; } }; }
    for (i = 0; i < n - 1; i++) d.push((vals[i + 1] - vals[i]) / (nodes[i + 1] - nodes[i]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (i = 1; i < n - 1; i++) m[i] = 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
    var e0 = Math.min(m[0], .9), e1 = Math.min(m[n - 1], .9);
    function f(x) {
      if (x <= nodes[0]) return vals[0] + (x - nodes[0]) * e0;
      if (x >= nodes[n - 1]) return vals[n - 1] + (x - nodes[n - 1]) * e1;
      var k = 0; while (x > nodes[k + 1]) k++;
      var h = nodes[k + 1] - nodes[k], t = (x - nodes[k]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * vals[k] + (t3 - 2 * t2 + t) * h * m[k] + (-2 * t3 + 3 * t2) * vals[k + 1] + (t3 - t2) * h * m[k + 1];
    }
    function g(y) { var a = -90000, b = 90000; for (var q = 0; q < 50; q++) { var c = (a + b) / 2; if (f(c) < y) a = c; else b = c; } return (a + b) / 2; }
    return { f: f, g: g };
  }
  function uniq(list) { var o = []; list.slice().sort(function (a, b) { return a - b; }).forEach(function (v) { if (!o.length || v - o[o.length - 1] > .5) o.push(v); }); return o; }
  var AX = null, AY = null;
  function solveSpacing(geos) {
    var pts = geos.map(function (g) { return raw(g[0], g[1]); });
    var xs = uniq(pts.map(function (p) { return p[0]; })), ys = uniq(pts.map(function (p) { return p[1]; }));
    var gx = [], gy = [], i, j, k, NX = SZ * 1.16, NY = SZ * 1.05;
    for (i = 0; i < xs.length - 1; i++) gx.push(Math.min(250, Math.max(6, (xs[i + 1] - xs[i]) * .84)));
    for (i = 0; i < ys.length - 1; i++) gy.push(Math.min(190, Math.max(4, (ys[i + 1] - ys[i]) * .56)));
    function idx(arr, v) { var b = 0; for (var q = 0; q < arr.length; q++) if (Math.abs(arr[q] - v) < Math.abs(arr[b] - v)) b = q; return b; }
    var ix = pts.map(function (p) { return idx(xs, p[0]); }), iy = pts.map(function (p) { return idx(ys, p[1]); });
    function span(g, a, b) { var s = 0; for (var q = Math.min(a, b); q < Math.max(a, b); q++) s += g[q]; return s; }
    function grow(g, a, b, want) { var f = Math.min(1.35, want / span(g, a, b)); for (var q = Math.min(a, b); q < Math.max(a, b); q++) g[q] *= f; }
    for (k = 0; k < 400; k++) {
      var ok = true;
      for (i = 0; i < pts.length; i++) for (j = i + 1; j < pts.length; j++) {
        var dx = span(gx, ix[i], ix[j]), dy = span(gy, iy[i], iy[j]), sx = ix[i] !== ix[j], sy = iy[i] !== iy[j];
        if (dx >= NX - .5 || dy >= NY - .5 || (!sx && !sy)) continue;
        ok = false;
        /* abre no eixo em que os dois já estão mais separados de verdade */
        if (sx && (!sy || dx / NX >= dy / NY)) grow(gx, ix[i], ix[j], NX); else grow(gy, iy[i], iy[j], NY);
      }
      if (ok) break;
    }
    var vx = [0], vy = [0];
    gx.forEach(function (g) { vx.push(vx[vx.length - 1] + g); }); gy.forEach(function (g) { vy.push(vy[vy.length - 1] + g); });
    AX = axis(xs, vx); AY = axis(ys, vy);
  }
  function warp(p) { return [AX.f(p[0]), AY.f(p[1])]; }
  function P(lat, lon) { return warp(raw(lat, lon)); }
  function toGeo(x, y) { return { lat: LAT0 - AY.g(y) / KY, lon: LON0 + AX.g(x) / KX }; }
  /* curva suave na cidade real, esticada depois; um trecho de pontos por segmento */
  function segments(list, loop, straight) {
    var pts = list.map(function (g) { return raw(g[0], g[1]); }), n = pts.length, out = [];
    for (var i = 0; i < (loop ? n : n - 1); i++) {
      var p1 = pts[i], p2 = pts[(i + 1) % n], p0 = loop ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)], p3 = loop ? pts[(i + 2) % n] : pts[Math.min(n - 1, i + 2)], seg = [], N = straight ? 6 : 12;
      for (var k = 0; k <= N; k++) {
        var t = k / N, x, y;
        if (straight) { x = p1[0] + (p2[0] - p1[0]) * t; y = p1[1] + (p2[1] - p1[1]) * t; }
        else {
          var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t, s = 7;
          x = a * p1[0] + b * (p1[0] + (p2[0] - p0[0]) / s) + c * (p2[0] - (p3[0] - p1[0]) / s) + d * p2[0];
          y = a * p1[1] + b * (p1[1] + (p2[1] - p0[1]) / s) + c * (p2[1] - (p3[1] - p1[1]) / s) + d * p2[1];
        }
        seg.push(warp([x, y]));
      }
      out.push(seg);
    }
    return out;
  }
  function dOf(pts, close) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('') + (close ? 'Z' : ''); }
  function flat(segs) { var o = []; segs.forEach(function (s, i) { o = o.concat(i ? s.slice(1) : s); }); return o; }

  /* ==========================================================
     ESTADO / AJUDANTES
     ========================================================== */
  var root = null, svg = null, tip = null, routeBox = null, vb = { x: 0, y: 0, w: 1600, h: 900 }, box = null, layout = {}, sig = '', baseW = 1600, prevSel = null, route = null, soloLine = null, anim = 0;
  function el(tag, attrs, parent, text) { var e = document.createElementNS(NS, tag); for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function S() { try { return state; } catch (e) { return null; } }
  function geoOf(id, d) { return d && d.geo && isFinite(d.geo.lat) && isFinite(d.geo.lon) ? [d.geo.lat, d.geo.lon] : ATLAS_GEO[id] || null; }
  function src(id, d) { if (d && typeof d.badge === 'string' && /^data:image\//.test(d.badge)) return d.badge; try { return DISTRICT_BADGE_IMAGES[id] || ''; } catch (e) { return ''; } }
  function label(s) { try { return STATUS[s] || s; } catch (e) { return s; } }
  function locked(st, d) { return st.mode === 'player' && d.state === 'locked'; }
  function in3d() { return document.body.classList.contains('map3d-on'); }
  function shell() { return document.querySelector('#mapPage .map-shell') || document.querySelector('.map-shell'); }
  function km(a, b) { return Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 90.4); }

  /* ==========================================================
     PINTURA DOS SELOS NA COR DO TEMA
     sombra → preto, meio-tom → cor do tema, luz → branco, com borda
     de adesivo. Pintado uma vez por tema (arrastar o mapa fica leve).
     ========================================================== */
  var art = {}, painted = {}, pal = null, palKey = '';
  function rgb(name, fb) {
    var v = getComputedStyle(document.body).getPropertyValue(name).trim() || fb, i = document.createElement('i');
    i.style.cssText = 'position:absolute;color:' + fb; i.style.color = v; document.body.appendChild(i);
    var m = getComputedStyle(i).color.match(/[\d.]+/g) || [224, 20, 42]; i.remove(); return [+m[0], +m[1], +m[2]];
  }
  function readPalette() {
    var cog = document.body.classList.contains('cognition'), a = cog ? rgb('--theme-accent-3', '#96ff45') : rgb('--theme-accent', '#e0142a'), key = a.join() + cog;
    if (key === palKey) return false;
    palKey = key; pal = { a: a, cog: cog }; return true;
  }
  function loadArt(url) { return art[url] || (art[url] = new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = url; })); }
  function ramp(v, A, cog, hidden) {
    var l = v / 255, k;
    if (hidden) return [14, 10, 14];
    if (cog) {
      l = 1 - l;
      return A.map(function (q) { var half = q * .55; if (l < .5) return 6 + (half - 6) * (l / .5); var c = half + (q - half) * Math.min(1, (l - .5) / .35); return l > .85 ? c + (255 - c) * (l - .85) / .15 * .8 : c; });
    }
    return A.map(function (q) {
      var low = q * .74, mid = q + (255 - q) * .52;
      if (l < .42) { k = Math.pow(l / .42, 1.5); return 9 + (low - 9) * k; }
      if (l < .7) { k = (l - .42) / .28; return low + (mid - low) * k; }
      k = Math.min(1, (l - .7) / .2); return mid + (255 - mid) * k;
    });
  }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function paint(img, hidden, p) {
    var w = 560, h = Math.round(w * img.naturalHeight / img.naturalWidth), M = 22, A = p.a, k, v, lut = [];
    var c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, M, M, w - 2 * M, h - 2 * M);
    for (v = 0; v < 256; v++) lut.push(ramp(v, A, p.cog, hidden));
    var im = x.getImageData(0, 0, w, h), d = im.data;
    for (var i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; v = Math.round(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11); d[i] = lut[v][0]; d[i + 1] = lut[v][1]; d[i + 2] = lut[v][2]; }
    x.putImageData(im, 0, 0);
    /* silhueta em cor chapada → borda de adesivo + sombra dura */
    function shape(color) { var s = canvas(w, h), y = s.getContext('2d'); y.drawImage(img, M, M, w - 2 * M, h - 2 * M); y.globalCompositeOperation = 'source-in'; y.fillStyle = color; y.fillRect(0, 0, w, h); return s; }
    var edge = shape(hidden || p.cog ? 'rgb(' + A.join() + ')' : '#fff'), dark = shape('#08060a'), o = canvas(w + 12, h + 12), z = o.getContext('2d');
    for (k = 0; k < 24; k++) { var q = k / 24 * Math.PI * 2; z.drawImage(dark, 9 + Math.cos(q) * 12, 9 + Math.sin(q) * 12); }
    for (k = 0; k < 24; k++) { var t = k / 24 * Math.PI * 2; z.drawImage(edge, Math.cos(t) * 12, Math.sin(t) * 12); }
    z.drawImage(c, 0, 0);
    return new Promise(function (ok, no) { o.toBlob(function (b) { b ? ok(URL.createObjectURL(b)) : no(new Error('toBlob')); }, 'image/webp', .92); });
  }
  function paintedSrc(url, hidden) {
    var key = palKey + '|' + (hidden ? '#' : '') + url, p = pal;
    return painted[key] || (painted[key] = loadArt(url).then(function (i) { return paint(i, hidden, p); }).catch(function () { return hidden ? '' : url; }));
  }

  /* ==========================================================
     BASE DO MAPA
     ========================================================== */
  function rng(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  var blocksUrl = '';
  function cityBlocks() {   /* quarteirões irregulares, gerados uma vez só */
    if (blocksUrl) return blocksUrl;
    var N = 1024, r = rng(77), c = canvas(N, N), x = c.getContext('2d');
    (function cut(a, b, w, h, lv) {
      if ((w < 92 && h < 92 && r() < .55) || w < 46 || h < 46 || lv > 9) {
        var g = lv > 6 ? 3 : 4, t = r(), j = 2.5, W = w - g, H = h - g;
        x.fillStyle = t < .2 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,' + (.035 + t * .075).toFixed(3) + ')';
        x.beginPath(); x.moveTo(a + r() * j, b + r() * j); x.lineTo(a + W - r() * j, b + r() * j); x.lineTo(a + W - r() * j, b + H - r() * j); x.lineTo(a + r() * j, b + H - r() * j); x.fill(); return;
      }
      var f = .36 + r() * .28;
      if (w > h) { cut(a, b, w * f, h, lv + 1); cut(a + w * f, b, w * (1 - f), h, lv + 1); } else { cut(a, b, w, h * f, lv + 1); cut(a, b + h * f, w, h * (1 - f), lv + 1); }
    })(0, 0, N, N, 0);
    return (blocksUrl = c.toDataURL('image/png'));
  }
  function buildStatic() {
    svg.innerHTML = '<defs>' +
      '<pattern id="atpBlocks" width="620" height="620" patternUnits="userSpaceOnUse" patternTransform="rotate(-9)"><image href="' + cityBlocks() + '" width="620" height="620"/></pattern>' +
      '<pattern id="atpDots" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="6.5" cy="6.5" r="2.2" fill="#fff"/></pattern>' +
      '<linearGradient id="atpFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/></linearGradient>' +
      '<mask id="atpSeaMask" maskUnits="userSpaceOnUse" x="-3000" y="-3000" width="9000" height="9000"><rect x="-3000" y="' + P(35.67, 139.8)[1] + '" width="9000" height="1100" fill="url(#atpFade)"/></mask></defs>';
    var g = el('g', { class: 'atp-base' }, svg);
    function full(cls, fill) { el('rect', { class: cls, fill: fill, x: -3000, y: -3000, width: 9000, height: 9000 }, g); }
    full('atp-land'); full('atp-blocks', 'url(#atpBlocks)');
    /* miolo da cidade: tudo dentro da Yamanote fica mais claro */
    el('path', { d: dOf(flat(segments(LINES[0].pts, true)), true), class: 'atp-core' }, g);
    ROADS.forEach(function (r) { el('path', { d: dOf(flat(segments(r))), class: 'atp-road' }, g); });
    PARKS.forEach(function (p) {
      var c = P(p[0], p[1]), pts = [], r = rng(Math.round(p[0] * 1e4));
      for (var i = 0; i < 9; i++) { var t = i / 9 * Math.PI * 2, k = .82 + r() * .32; pts.push([c[0] + Math.cos(t) * p[2] * k, c[1] + Math.sin(t) * p[3] * k]); }
      el('path', { d: dOf(pts, true), class: 'atp-park' }, g);
    });
    RIVERS.forEach(function (r) {
      var d = dOf(flat(segments(r.pts)));
      el('path', { d: d, class: 'atp-river-o', 'stroke-width': r.w + 5 }, g); el('path', { d: d, class: 'atp-river', 'stroke-width': r.w }, g); el('path', { d: d, class: 'atp-flow', 'stroke-width': Math.max(1.5, r.w * .1) }, g);
    });
    var bay = dOf(flat(segments(BAY, false, true)), true);
    el('path', { d: bay, class: 'atp-bay-o' }, g); el('path', { d: bay, class: 'atp-bay' }, g); el('path', { d: bay, fill: 'url(#atpDots)', mask: 'url(#atpSeaMask)' }, g);
    var rnd = rng(9);
    for (var w = 0; w < 26; w++) { var q = P(35.632 - rnd() * .075, 139.79 + rnd() * .1); el('path', { d: 'M' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + 'q9 -8 18 0t18 0', class: 'atp-wave', style: 'animation-delay:-' + (rnd() * 6).toFixed(1) + 's' }, g); }
    ISLES.forEach(function (s) { el('path', { d: dOf(flat(segments(s.concat([s[0]]), false, true)), true), class: 'atp-isle' }, g); });
    /* Rainbow Bridge */
    var b0 = P(35.6385, 139.7565), b1 = P(35.6345, 139.7675);
    function on(t, up) { return (b0[0] + (b1[0] - b0[0]) * t).toFixed(1) + ' ' + (b0[1] + (b1[1] - b0[1]) * t - (up || 0)).toFixed(1); }
    el('path', { d: 'M' + on(0) + 'L' + on(1), class: 'atp-bridge' }, g);
    el('path', { d: 'M' + on(0) + 'L' + on(.28, 26) + 'Q' + on(.5, -4) + ' ' + on(.72, 26) + 'L' + on(1) + 'M' + on(.28, 28) + 'L' + on(.28, -8) + 'M' + on(.72, 28) + 'L' + on(.72, -8), class: 'atp-cable' }, g);
    /* torre e nomes de apoio */
    var tw = P(35.6586, 139.7454); el('path', { transform: 'translate(' + tw[0].toFixed(1) + ' ' + tw[1].toFixed(1) + ')', d: 'M0 -44L3 -22L6 -20L4 -17L13 12H6Q0 -2 -6 12H-13L-4 -17L-6 -20L-3 -22Z', class: 'atp-tower' }, g);
    var sea = P(35.592, 139.800); el('text', { x: sea[0], y: sea[1], class: 'atp-sea' }, g, 'BAÍA DE TÓQUIO'); el('text', { x: sea[0], y: sea[1] + 24, class: 'atp-sea jp' }, g, '東 京 湾');
    [['Ueno', 35.7225, 139.7790], ['Palácio Imperial', 35.6852, 139.7528], ['Shinagawa', 35.6285, 139.7300]].forEach(function (t) { var c = P(t[1], t[2]); el('text', { x: c[0], y: c[1] + 4, class: 'atp-minor' }, g, t[0]); });

    var L = el('g', { id: 'atpLines' }, svg);
    LINES.forEach(function (l) {
      l.segs = segments(l.pts, l.loop);
      var d = dOf(flat(l.segs), l.loop), k = el('g', { class: 'atp-l' + (l.loop ? ' main' : ''), 'data-line': l.id, style: '--c:' + l.color }, L);
      el('path', { d: d, class: 'atp-l-o' }, k); if (l.loop) el('path', { d: d, class: 'atp-l-w' }, k);
      el('path', { d: d, class: 'atp-l-c', id: 'atpL_' + l.id }, k); el('path', { d: d, class: 'atp-l-hit' }, k);
      l.pts.forEach(function (p) { var c = P(p[0], p[1]); el('circle', { cx: c[0].toFixed(1), cy: c[1].toFixed(1), r: l.loop ? 5 : 3.6, class: 'atp-st' }, k); });
      if (still) return;
      for (var i = 0; i < (l.loop ? 4 : 1); i++) {
        var t = el('g', { class: 'atp-train' }, k); el('path', { d: 'M-13 -4.5H9L14 0L9 4.5H-13Z' }, t);
        var am = el('animateMotion', { dur: (l.loop ? 90 : 46) + 's', begin: (-i * 23) + 's', repeatCount: 'indefinite', rotate: 'auto', calcMode: 'linear', keyPoints: l.loop ? (i % 2 ? '1;0' : '0;1') : '0;1;0', keyTimes: l.loop ? '0;1' : '0;.5;1' }, t);
        el('mpath', { href: '#atpL_' + l.id }, am);
      }
    });
    ['atpRoute', 'atpSignals', 'atpBadges', 'atpPeople', 'atpPlaces'].forEach(function (id) { el('g', { id: id }, svg); });
  }

  /* ==========================================================
     ROTA DE TREM
     ========================================================== */
  var graph = null;
  function buildGraph() {
    var nodes = {};
    function key(p) { return p[0].toFixed(4) + ',' + p[1].toFixed(4); }
    function add(a, b, edge) { var k = key(a); (nodes[k] = nodes[k] || { p: a, e: [] }).e.push(Object.assign({ to: key(b), km: km(a, b) }, edge)); }
    LINES.forEach(function (l) { var n = l.pts.length; for (var i = 0; i < (l.loop ? n : n - 1); i++) { var a = l.pts[i], b = l.pts[(i + 1) % n]; add(a, b, { l: l, i: i }); add(b, a, { l: l, i: i, rev: true }); } });
    return nodes;
  }
  function stopOf(id) { return STOP[id] || geoOf(id, S().districts[id]); }
  /* menor tempo, contando a baldeação (estado = estação + linha) */
  function findRoute(a, b) {
    var G = graph || (graph = buildGraph());
    function near(id) { var g = stopOf(id), best = null, bd = 1e9; Object.keys(G).forEach(function (k) { var d = km(G[k].p, g); if (d < bd) { bd = d; best = k; } }); return best; }
    var s = near(a), t = near(b), done = {}, Q = [{ k: s, l: '', c: 0, path: [] }]; if (s === t) return { walk: true };
    while (Q.length) {
      Q.sort(function (x, y) { return x.c - y.c; }); var u = Q.shift(), id = u.k + '|' + u.l; if (done[id]) continue; done[id] = 1;
      if (u.k === t) {
        var lines = [], pts = []; u.path.forEach(function (e) { if (lines[lines.length - 1] !== e.l) lines.push(e.l); var sg = e.l.segs[e.i]; pts = pts.concat(e.rev ? sg.slice().reverse() : sg); });
        return { min: Math.round(u.c + 3), lines: lines, pts: pts };
      }
      G[u.k].e.forEach(function (e) { Q.push({ k: e.to, l: e.l.id, c: u.c + e.km / 32 * 60 + .6 + (u.l && u.l !== e.l.id ? 5 : 0), path: u.path.concat([e]) }); });
    }
    return null;
  }
  function drawRoute() {
    var g = svg.querySelector('#atpRoute'), st = S(); g.replaceChildren(); root.classList.toggle('has-route', !!(route && route.pts));
    routeBox.hidden = !route; if (!route) return;
    if (route.pts) { var d = dOf(route.pts); ['atp-rt-o', 'atp-rt', 'atp-rt-m'].forEach(function (c) { el('path', { d: d, class: c }, g); }); }
    routeBox.innerHTML = '<small>ROTA</small><b>' + E(st.districts[route.a].name) + ' <i>▶</i> ' + E(st.districts[route.b].name) + '</b>' + (route.walk ? '<span>A pé, é logo ao lado</span>' : '<span class="ln">' + chips(route.lines) + '</span><span>cerca de ' + route.min + ' min</span>') + '<button type="button" aria-label="Fechar rota">×</button>';
  }
  function chips(lines) { return lines.map(function (l) { return '<em style="--c:' + l.color + '">' + l.name + '</em>'; }).join(''); }
  function setRoute(a, b) {
    var st = S(); route = null;
    if (a && b && a !== b && layout[a] && layout[b] && !locked(st, st.districts[a]) && !locked(st, st.districts[b])) { var r = findRoute(a, b); if (r) { r.a = a; r.b = b; route = r; } }
    drawRoute();
  }

  /* ==========================================================
     SELOS
     ========================================================== */
  function tilt(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997; return (h % 7) - 3; }
  function burst(r) { var d = '', n = 22; for (var i = 0; i < n * 2; i++) { var a = i * Math.PI / n, k = i % 2 ? r * .8 : r * (i % 6 === 0 ? 1.16 : 1); d += (i ? 'L' : 'M') + (Math.cos(a) * k).toFixed(1) + ' ' + (Math.sin(a) * k).toFixed(1); } return d + 'Z'; }
  function render() {
    if (!root) return; var st = S(); if (!st || !st.districts) return;
    var ids = Object.keys(st.districts).filter(function (id) { return geoOf(id, st.districts[id]); });
    var now = ids.map(function (id) { return id + geoOf(id, st.districts[id]); }).join(';'), first = now !== sig;
    if (first) {
      sig = now; solveSpacing(ids.map(function (id) { return geoOf(id, st.districts[id]); })); layout = {};
      ids.forEach(function (id) { var g = geoOf(id, st.districts[id]), p = P(g[0], g[1]); layout[id] = { x: p[0], y: p[1] }; });
      route = null; buildStatic(); prevSel = st.selected; drawRoute();
    }
    readPalette(); customBg();
    if (prevSel !== st.selected) { setRoute(prevSel, st.selected); prevSel = st.selected; }
    else if (route && (locked(st, st.districts[route.a]) || locked(st, st.districts[route.b]))) { route = null; drawRoute(); }
    var G = svg.querySelector('#atpBadges'), had = document.activeElement && document.activeElement.closest && document.activeElement.closest('.atp-d'), old = {};
    G.querySelectorAll('.atp-d').forEach(function (n) { old[n.dataset.id] = n; });
    ids.forEach(function (id) {
      var d = st.districts[id], L = layout[id], lk = locked(st, d), sel = st.selected === id, url = src(id, d), key = [lk, sel, d.state, palKey, url, d.name].join('|'), n = old[id], h = SZ * ASP;
      delete old[id]; if (n && n.dataset.key === key) return;
      if (!n) n = el('g', { 'data-id': id, tabindex: 0, role: 'button', transform: 'translate(' + L.x.toFixed(1) + ' ' + L.y.toFixed(1) + ')' }, G);
      var keep = n.querySelector('.atp-img'), href = !lk && keep && n.dataset.lk !== '1' ? keep.getAttribute('href') : null;
      n.dataset.key = key; n.dataset.lk = lk ? '1' : ''; n.setAttribute('class', 'atp-d s-' + d.state + (lk ? ' locked' : '') + (sel ? ' sel' : '')); n.setAttribute('aria-label', lk ? 'Distrito bloqueado' : d.name + ', ' + label(d.state)); n.replaceChildren();
      if (sel) { el('path', { d: burst(SZ * .66), class: 'atp-burst b' }, n); el('path', { d: burst(SZ * .6), class: 'atp-burst' }, n); }
      var inn = el('g', { class: 'atp-in', style: '--r:' + tilt(id) + 'deg' }, n);
      el('rect', { x: -SZ * .46, y: -h * .45, width: SZ * .92, height: h * .92, class: 'atp-hit' }, inn);
      /* bloqueado usa sempre a mesma silhueta, para não entregar qual é */
      var use = lk ? (typeof DISTRICT_BADGE_IMAGES === 'object' && DISTRICT_BADGE_IMAGES.koenji) || url : url;
      if (use) {
        var im = el('image', { x: -SZ / 2, y: -h / 2, width: SZ, height: h, class: 'atp-img', href: href }, inn);
        paintedSrc(use, lk).then(function (u) { if (u && n.dataset.key === key) im.setAttribute('href', u); });
      } else el('path', { d: 'M-70 -44L62 -58L72 46L-60 60Z', class: 'atp-blank' }, inn);
      if (lk) { el('text', { y: 0, class: 'atp-q' }, inn, '???'); el('text', { y: 20, class: 'atp-q2' }, inn, 'BLOQUEADO'); }
      else if (!url) el('text', { y: 6, class: 'atp-q s' }, inn, String(d.name || id).toUpperCase().slice(0, 14));
      if (!lk && d.state === 'locked') {   /* visão do mestre: só um cadeado discreto */
        var pad = el('g', { class: 'atp-lock', transform: 'translate(' + (SZ * .4) + ' ' + (-h * .4) + ')' }, inn);
        el('circle', { r: 12 }, pad); el('path', { d: 'M-5.5 -1H5.5V6.5H-5.5ZM-3.2 -1V-3.6A3.2 3.2 0 0 1 3.2 -3.6V-1' }, pad);
      } else if (!lk && d.state && d.state !== 'discovered') {
        var tx = String(label(d.state)).toUpperCase(), cw = tx.length * 7.4 + 18, ch = el('g', { class: 'atp-chip', transform: 'translate(0 ' + (-h * .5 - 2) + ')' }, inn);
        el('path', { d: 'M' + (-cw / 2 + 4) + ' -10H' + (cw / 2 + 4) + 'L' + (cw / 2 - 4) + ' 9H' + (-cw / 2 - 4) + 'Z' }, ch); el('text', { y: 4 }, ch, tx);
      }
    });
    Object.keys(old).forEach(function (k) { old[k].remove(); });
    var top = G.querySelector('.atp-d.sel'); if (top && top !== G.lastElementChild) { G.appendChild(top); if (had === top) top.focus({ preventScroll: true }); }
    root.querySelector('.atp-count').textContent = ids.filter(function (id) { return !locked(st, st.districts[id]); }).length + '/' + ids.length + ' REGIÕES';
    if (soloLine) solo(soloLine);
    drawPlaces(); drawSignals(); drawPeople(); if (first) requestAnimationFrame(function () { fit(true); });
  }
  /* de perto, o distrito escolhido mostra os lugares dele */
  function drawPlaces() {
    var g = svg.querySelector('#atpPlaces'), st = S(); if (!g || !st) return;
    var id = st.selected, L = layout[id], near = L && !locked(st, st.districts[id]) && baseW / vb.w > 1.6, all = (st.places && st.places[id]) || [];
    var key = near ? id + st.mode + JSON.stringify(all.map(function (p) { return [p.id, p.name, p.state]; })) : '';
    if (g.dataset.key === key) return; g.dataset.key = key; g.replaceChildren(); if (!near) return;
    var list = all.slice(0, 7), y0 = L.y - (list.length - 1) * 13;
    list.forEach(function (p, i) {
      var lk = st.mode === 'player' && p.state === 'locked', name = lk ? 'Local não revelado' : String(p.name || ''), txt = name.length > 27 ? name.slice(0, 26) + '…' : name, w = txt.length * 6.4 + 36;
      var k = el('g', { class: 'atp-p' + (lk ? ' lk' : ''), 'data-place': p.id, tabindex: 0, role: 'button', 'aria-label': name, transform: 'translate(' + (L.x + SZ * .6 + (i % 2 ? 8 : 0)) + ' ' + (y0 + i * 26) + ')' }, g), q = el('g', { style: 'animation-delay:' + i * 45 + 'ms' }, k);
      el('path', { d: 'M-5 -10H' + w + 'L' + (w - 7) + ' 10H-12Z' }, q); el('text', { x: 4, y: 4, class: 'n' }, q, String(i + 1).padStart(2, '0')); el('text', { x: 23, y: 4 }, q, txt);
    });
  }

  /* ==========================================================
     SINAIS COGNITIVOS DO MESTRE
     guardam lat/lon; os antigos (posição do mapa velho) são convertidos.
     ========================================================== */
  function blend(from, to, x, y) {
    var sw = 0, a = 0, b = 0;
    Object.keys(layout).forEach(function (id) { var f = from(id), t = to(id); if (!f || !t) return; var w = 1 / (Math.pow(f[0] - x, 2) + Math.pow(f[1] - y, 2) + 40); w *= w; sw += w; a += w * (t[0] - f[0]); b += w * (t[1] - f[1]); });
    return sw ? [x + a / sw, y + b / sw] : [x, y];
  }
  function oldXY(id) { try { var o = DISTRICT_ART_LAYOUT[id]; return o ? [o.cx, o.cy] : null; } catch (e) { return null; } }
  function nowXY(id) { var L = layout[id]; return L ? [L.x, L.y] : null; }
  function toOld(p) { var o = blend(nowXY, oldXY, p[0], p[1]); return [Math.round(Math.max(0, Math.min(1280, o[0]))), Math.round(Math.max(0, Math.min(700, o[1])))]; }
  function sigPos(m) { return typeof m.lat === 'number' && typeof m.lon === 'number' ? P(m.lat, m.lon) : blend(oldXY, nowXY, +m.x || 0, +m.y || 0); }
  function storeSignal(m, p) { var g = toGeo(p[0], p[1]), o = toOld(p); m.lat = +g.lat.toFixed(6); m.lon = +g.lon.toFixed(6); m.x = o[0]; m.y = o[1]; }
  function drawSignals() {
    var g = svg && svg.querySelector('#atpSignals'), st = S(), chosen = null; if (!g || !st) return; g.replaceChildren(); if (st.layer !== 'cognition') return;
    try { chosen = cognitiveSelectedId; } catch (e) {}
    (st.cognitiveMarkers || []).forEach(function (m) {
      if (m.visible === false && st.mode !== 'master') return;
      var p = sigPos(m), r = Math.max(25, Math.min(220, +m.radius || 95)), c = '#6ce6ff'; try { c = cognitiveColor(m.color); } catch (e) {}
      var k = el('g', { class: 'atp-sig' + (chosen === m.id && st.mode === 'master' ? ' on' : '') + (m.visible === false ? ' off' : ''), 'data-sig': m.id, style: '--c:' + c, transform: 'translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')' }, g);
      el('circle', { r: r, class: 'a' }, k); el('circle', { r: r * .56, class: 'i' }, k); el('path', { d: 'M-16 0H16M0 -16V16', class: 'x' }, k); el('text', { y: -r - 9 }, k, String(m.name || 'SINAL COGNITIVO').slice(0, 48).toUpperCase());
      if (st.mode === 'master') el('circle', { r: 13, class: 'h' }, k);
    });
  }
  /* quem da mesa está olhando cada distrito (assets/mesa/mesa.js chama PhobiaAtlas.people) */
  var folk = [];
  function drawPeople() {
    var g = svg && svg.querySelector('#atpPeople'), key = JSON.stringify(folk); if (!g || g.dataset.key === key) return; g.dataset.key = key; g.replaceChildren();
    var n = {};
    folk.forEach(function (p) {
      var L = layout[p.d]; if (!L) return; var i = n[p.d] = (n[p.d] || 0) + 1, id = 'atpF' + p.id.replace(/\W/g, '');
      var k = el('g', { class: 'atp-who', style: '--c:' + p.cor, transform: 'translate(' + (L.x - SZ * .44 + (i - 1) * 30).toFixed(1) + ' ' + (L.y + SZ * .4).toFixed(1) + ')' }, g);
      el('title', {}, k, p.nome); el('circle', { r: 17, class: 'o' }, k); el('circle', { r: 14, class: 'b' }, k);
      if (/^data:image\//.test(p.foto || '')) { var cp = el('clipPath', { id: id }, k); el('circle', { r: 14 }, cp); el('image', { href: p.foto, x: -14, y: -14, width: 28, height: 28, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#' + id + ')' }, k); }
      else el('text', { y: 5 }, k, p.nome.charAt(0).toUpperCase());
    });
  }
  function customBg() {
    var a = (S() || {}).mapAppearance || {}, b = root.querySelector('.atp-bg'), img = typeof a.imageData === 'string' && /^data:image\//.test(a.imageData) ? a.imageData : '';
    root.classList.toggle('custom', !!img); if (!img) { b.style.cssText = ''; return; }
    function n(v, f) { return v !== '' && v != null && isFinite(v) ? +v : f; }
    if (customBg.last !== img) { b.style.backgroundImage = 'url("' + img + '")'; } customBg.last = img; if (!b.style.backgroundImage) b.style.backgroundImage = 'url("' + img + '")';
    b.style.opacity = n(a.opacity, 68) / 100; b.style.filter = 'contrast(' + n(a.contrast, 105) + '%) brightness(' + n(a.brightness, 96) + '%)';
  }

  /* ==========================================================
     CÂMERA
     ========================================================== */
  var queued = false;
  function apply() {
    if (queued) return; queued = true;
    requestAnimationFrame(function () { queued = false; svg.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].map(function (n) { return n.toFixed(2); }).join(' ')); drawPlaces(); if (!in3d()) { var z = document.getElementById('atlasTokyoZoom'); if (z) z.textContent = Math.round(baseW / vb.w * 100) + '%'; } });
  }
  function clamp(v) {
    v.w = Math.max(baseW / 5, Math.min(baseW * (root.clientWidth < 760 ? 3 : 1.5), v.w)); v.h = v.w * root.clientHeight / Math.max(1, root.clientWidth);
    if (box) { v.x = Math.max(box.x0 - v.w * .7, Math.min(box.x1 - v.w * .3, v.x)); v.y = Math.max(box.y0 - v.h * .7, Math.min(box.y1 - v.h * .3, v.y)); }
    return v;
  }
  function fly(to, ms) {
    cancelAnimationFrame(anim); clamp(to); if (still || !ms) { vb = to; apply(); return; }
    var a = Object.assign({}, vb), t0 = performance.now();
    (function go(t) { var k = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - Math.pow(1 - k, 4); ['x', 'y', 'w', 'h'].forEach(function (q) { vb[q] = a[q] + (to[q] - a[q]) * e; }); apply(); if (k < 1) anim = requestAnimationFrame(go); })(t0);
  }
  function free() {   /* área livre da tela: sem menu, busca e dossiê aberto */
    var r = root.getBoundingClientRect(), d = document.getElementById('districtDossierPanel'), q = d && d.getBoundingClientRect(), small = r.width < 760;
    var open = q && q.width > 60 && q.height > 60 && getComputedStyle(d).visibility !== 'hidden' && q.left > r.left + r.width * .5 && q.left < r.right - 60;
    if (small) { var up = q && q.height > 60 && getComputedStyle(d).visibility !== 'hidden' && q.top > r.top + 160 && q.top < r.bottom - 40; return { l: 12, t: Math.min(150, r.height * .2), r: 12, b: up ? r.bottom - q.top + 10 : 100, W: r.width, H: r.height, small: true }; }
    return { l: 26, t: Math.min(96, r.height * .14), r: open ? r.right - q.left + 22 : 34, b: 44, W: r.width, H: r.height };
  }
  function fit(now) {
    var f = free(), ks = Object.keys(layout); if (!f.W || !f.H || !ks.length) return;
    var X = ks.map(function (k) { return layout[k].x; }), Y = ks.map(function (k) { return layout[k].y; });
    box = { x0: Math.min.apply(0, X) - SZ * .56, x1: Math.max.apply(0, X) + SZ * .6, y0: Math.min.apply(0, Y) - SZ * .58, y1: Math.max.apply(0, Y) + SZ * .56 };
    /* o painel do canto (data + busca) é inclinado: desce/encolhe até nenhum selo ficar atrás dele */
    var fw = f.W - f.l - f.r, fh, k, x, y, hud = f.W > 1100;
    if (f.small) {   /* celular: abre perto do distrito atual, com selos num tamanho que dá para tocar */
      var c = layout[S().selected] || layout[ks[0]]; k = SZ / 92; baseW = f.W * k;
      fly({ w: baseW, h: f.H * k, x: c.x - f.W * k / 2, y: c.y - (f.t + Math.max(80, f.H - f.t - f.b) / 2) * k }, now === true ? 0 : 500); return;
    }
    for (var t = f.t; t < f.H * .4; t += 8) {
      fh = f.H - t - f.b; k = Math.max((box.x1 - box.x0) / fw, (box.y1 - box.y0) / fh);
      x = (box.x0 + box.x1) / 2 - (f.l + fw / 2) * k; y = !hud ? (box.y0 + box.y1) / 2 - (t + fh / 2) * k : Math.min((box.y0 + box.y1) / 2 - (t + fh / 2) * k, box.y1 - (f.H - f.b) * k + ((f.H - f.b - t) * k - (box.y1 - box.y0)) * .2);
      if (!hud || !ks.some(function (id) { var sx = (layout[id].x - SZ * .46 - x) / k, sy = (layout[id].y - SZ * .56 - y) / k; return sx < 540 && sy < 250 - Math.max(0, sx - 60) * .42; })) break;
    }
    baseW = f.W * k; fly({ w: baseW, h: f.H * k, x: x, y: y }, now === true ? 0 : 500);
  }
  function at(cx, cy) { var r = root.getBoundingClientRect(); return [vb.x + (cx - r.left) / r.width * vb.w, vb.y + (cy - r.top) / r.height * vb.h]; }
  function zoomAt(f, cx, cy, ms) { var r = root.getBoundingClientRect(), p = at(cx, cy), v = clamp({ x: vb.x, y: vb.y, w: vb.w * f, h: 0 }); v.x = p[0] - (cx - r.left) / r.width * v.w; v.y = p[1] - (cy - r.top) / r.height * v.h; fly(v, ms || 0); }
  function focusOn(id, z) { var L = layout[id]; if (!L) return; var f = free(), w = baseW / (z || 2.3), k = w / f.W; fly({ w: w, h: 0, x: L.x + 60 - (f.l + (f.W - f.l - f.r) / 2) * k, y: L.y - (f.t + (f.H - f.t - f.b) / 2) * k }, 620); }

  /* ==========================================================
     INTERAÇÃO
     ========================================================== */
  function open(id) { try { selectDistrict(id); } catch (e) { console.warn('[atlas]', e); } }
  function openPlace(pid) {
    var st = S(), id = st.selected, p = (st.places[id] || []).find(function (x) { return x.id === pid; }); if (!p) return;
    try { if (locked(st, p)) openUnlockGate('place', pid); else openPlaceInSubmap(id, pid); } catch (e) { console.warn('[atlas]', e); }
  }
  function placing() { try { return cognitivePlacementMode && S().mode === 'master'; } catch (e) { return false; } }
  function linesOf(id) { var g = stopOf(id); return LINES.filter(function (l) { return l.pts.some(function (p) { return km(p, g) < .75; }); }); }
  function solo(id) {
    soloLine = id; root.classList.toggle('solo', !!id);
    svg.querySelectorAll('.atp-l').forEach(function (n) { n.classList.toggle('on', n.dataset.line === id); });
    root.querySelectorAll('[data-leg]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.leg === id)); });
    svg.querySelectorAll('.atp-d').forEach(function (n) { n.classList.toggle('dim', !!id && !linesOf(n.dataset.id).some(function (l) { return l.id === id; })); });
  }
  var tipId = '';
  function hideTip() { tip.hidden = true; tipId = ''; }
  function showTip(t, e) {
    var g = t.closest && t.closest('.atp-d'), l = !g && t.closest && t.closest('.atp-l'), id = g ? g.dataset.id : l ? 'l:' + l.dataset.line : '', st = S();
    if (!id) { hideTip(); return; }
    if (id !== tipId) {
      tipId = id;
      if (l) tip.innerHTML = '<b>Linha ' + E(LINES.find(function (x) { return x.id === l.dataset.line; }).name) + '</b><span>Clique para destacar</span>';
      else { var d = st.districts[id]; tip.innerHTML = locked(st, d) ? '<b>???</b><span>Descubra a senha para revelar</span>' : '<small>' + E(d.code) + ' · ' + E(d.jp) + '</small><b>' + E(d.name) + '</b><span>' + (d.tags || []).slice(0, 3).map(E).join(' · ') + '</span><span class="ln">' + chips(linesOf(id)) + '</span>'; }
    }
    tip.hidden = false; var r = root.getBoundingClientRect(), x = e.clientX - r.left + 20, y = e.clientY - r.top + 18;
    if (x + tip.offsetWidth > r.width - 8) x = e.clientX - r.left - tip.offsetWidth - 16;
    if (y + tip.offsetHeight > r.height - 8) y = e.clientY - r.top - tip.offsetHeight - 14;
    tip.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }
  function bind() {
    var pts = new Map(), drag = null, moved = false, sigDrag = null;
    svg.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return; cancelAnimationFrame(anim); hideTip();
      if (placing()) {
        var pos = at(e.clientX, e.clientY), o = toOld(pos); e.preventDefault();
        try { placeCognitiveMarker(o[0], o[1]); var m = selectedCognitiveMarker(); if (m && m.x === o[0] && m.y === o[1]) { storeSignal(m, pos); saveState(true); } } catch (x) { console.warn('[atlas]', x); }
        drawSignals(); return;
      }
      var h = e.target.closest('.atp-sig .h');
      if (h) { sigDrag = S().cognitiveMarkers.find(function (m) { return m.id === h.parentNode.dataset.sig; }); try { cognitiveSelectedId = sigDrag.id; updateCognitiveEditor(); } catch (x) {} svg.setPointerCapture(e.pointerId); drawSignals(); return; }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { var t = e.target; drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y, d: t.closest('.atp-d'), p: t.closest('.atp-p'), l: t.closest('.atp-l') }; moved = false; }
      try { svg.setPointerCapture(e.pointerId); } catch (x) {}
    });
    svg.addEventListener('pointermove', function (e) {
      if (sigDrag) { storeSignal(sigDrag, at(e.clientX, e.clientY)); drawSignals(); return; }
      if (!pts.size) { if (e.pointerType !== 'touch') showTip(e.target, e); return; }
      var a = pts.get(e.pointerId); if (!a) return;
      if (pts.size > 1) {
        var o = null; pts.forEach(function (v, k) { if (k !== e.pointerId) o = v; });
        var d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
        pts.set(e.pointerId, [e.clientX, e.clientY]); moved = true; drag = null; if (d0 && d1) zoomAt(d0 / d1, (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2); return;
      }
      if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y, k = vb.w / root.clientWidth;
      if (!moved && Math.hypot(dx, dy) < 6) return; moved = true; root.classList.add('dragging');
      vb.x = drag.vx - dx * k; vb.y = drag.vy - dy * k; clamp(vb); apply();
    });
    function end(e) {
      if (sigDrag) { sigDrag = null; try { saveState(true); updateCognitiveEditor(); } catch (x) {} return; }
      var g = drag, go = e.type === 'pointerup' && !moved && pts.size === 1; pts.delete(e.pointerId); if (!pts.size) { drag = null; root.classList.remove('dragging'); }
      if (!g || !go) return;
      if (g.p) openPlace(g.p.dataset.place); else if (g.d) open(g.d.dataset.id); else if (g.l) solo(soloLine === g.l.dataset.line ? null : g.l.dataset.line); else if (soloLine) solo(null);
    }
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end); svg.addEventListener('pointerleave', hideTip);
    svg.addEventListener('wheel', function (e) { e.preventDefault(); cancelAnimationFrame(anim); var dy = e.deltaMode ? e.deltaY * 30 : e.deltaY; zoomAt(Math.exp(Math.max(-60, Math.min(60, dy)) * .0032), e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener('dblclick', function (e) { var p = document.elementFromPoint(e.clientX, e.clientY), g = p && p.closest('.atp-d'); if (!g) { if (!(p && p.closest('.atp-p'))) zoomAt(.6, e.clientX, e.clientY, 350); } else if (!locked(S(), S().districts[g.dataset.id])) focusOn(g.dataset.id); });
    svg.addEventListener('keydown', function (e) {
      var g = e.target.closest('.atp-d'), p = e.target.closest('.atp-p');
      if (e.key === 'Enter' || e.key === ' ') { if (g || p) e.preventDefault(); if (g) open(g.dataset.id); else if (p) openPlace(p.dataset.place); return; }
      var dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!g || !dir) return; e.preventDefault(); e.stopPropagation();
      var A = layout[g.dataset.id], best = null, bs = 1e9;
      Object.keys(layout).forEach(function (k) { var dx = layout[k].x - A.x, dy = layout[k].y - A.y, f = dx * dir[0] + dy * dir[1], s = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]); if (f > 10 && f + s * 2 < bs) { bs = f + s * 2; best = k; } });
      if (best) svg.querySelector('.atp-d[data-id="' + best + '"]').focus({ preventScroll: true });
    });
    /* usa os botões − / + / Ajustar que já existem no canto do mapa */
    var c = shell().querySelector('.map-controls');
    if (c) c.addEventListener('click', function (e) {
      if (in3d() || shell().classList.contains('submap-active')) return; var b = e.target.closest('button'), r = root.getBoundingClientRect(); if (!b) return;
      var cx = r.left + r.width * .45, cy = r.top + r.height / 2;
      if (b.id === 'zoomIn') zoomAt(1 / 1.4, cx, cy, 260); else if (b.id === 'zoomOut') zoomAt(1.4, cx, cy, 260); else if (b.id === 'resetView') fit(); else return;
      e.stopPropagation(); e.preventDefault();
    }, true);
    root.querySelector('.atp-legend').addEventListener('click', function (e) { var b = e.target.closest('[data-leg]'); if (b) solo(soloLine === b.dataset.leg ? null : b.dataset.leg); });
    routeBox.addEventListener('click', function (e) { if (e.target.closest('button')) { route = null; drawRoute(); } });
    if (window.ResizeObserver) { var last = '', rt = 0; new ResizeObserver(function () { var k = root.clientWidth + 'x' + root.clientHeight; if (k === last || !root.clientWidth) return; last = k; clearTimeout(rt); rt = setTimeout(function () { fit(true); }, 80); }).observe(root); }
  }
  function init() {
    var sh = shell(); if (!sh || root) return;
    root = document.createElement('div'); root.id = 'atlasP5'; root.className = 'atp';
    root.innerHTML = '<div class="atp-bg"></div><svg class="atp-svg" aria-label="Mapa de Tokyo" role="group"></svg><div class="atp-shade"></div>' +
      '<div class="atp-legend"><span class="atp-count"></span>' + LINES.map(function (l) { return '<button type="button" data-leg="' + l.id + '" aria-pressed="false" style="--c:' + l.color + '"><i></i>' + l.name + '</button>'; }).join('') + '</div><div class="atp-route" role="status" hidden></div><div class="atp-tip" hidden></div>';
    sh.insertBefore(root, sh.querySelector('#atlasTokyoViewport') || sh.firstChild); sh.classList.add('atp-on');
    svg = root.querySelector('svg'); tip = root.querySelector('.atp-tip'); routeBox = root.querySelector('.atp-route');
    bind(); render();
  }
  /* acompanha as funções do site (seleção, status, sinais, fundo) */
  function after(name, fn) {
    var o = window[name]; if (typeof o !== 'function' || o.__atp) return;
    var w = function () { var r = o.apply(this, arguments); try { if (root) fn(); } catch (e) { console.warn('[atlas]', e); } return r; }; w.__atp = true; window[name] = w;
  }
  function start() {
    after('renderDistricts', render); after('redrawCognitiveMarkers', drawSignals); after('applyMapAppearance', customBg); init(); if (!root) return;
    /* o tema mora num <style> do <head> e em classes do <body> */
    var t = 0, mo = new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { if (readPalette()) render(); }, 70); });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'style', 'data-site-theme'] }); mo.observe(document.head, { childList: true, subtree: true, characterData: true });
  }
  window.PhobiaAtlas = { render: render, fit: function () { fit(); }, focus: focusOn, people: function (l) { folk = l || []; drawPeople(); }, geo: ATLAS_GEO, layout: function () { return layout; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 0); }); else setTimeout(start, 0);
})();
