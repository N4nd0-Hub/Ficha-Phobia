/* ==========================================================
   PERSONA // PHOBIA — map-3d.js
   Modo 3D do mapa de Tokyo (seletor 2D/3D ao lado de
   Realidade/Cognição).

   • Three.js (assets/vendor/three) e as peças da cidade
     (map-3d-kit.js) só são baixados quando o 3D é ligado.
   • Usa os mesmos dados do 2D: DISTRICT_ART_LAYOUT, as rotas do
     PhobiaMapRoads, o estado dos distritos, a hora do dia e a
     camada Realidade/Cognição.
   • Clicar num distrito chama selectDistrict(id), igual ao 2D.
   • 1 unidade 3D = 10 px do mapa 2D, centro em (640,350).
   ========================================================== */
(function () {
  'use strict';

  var PREF_KEY = 'phobiaMap3d';
  var NS = 'http://www.w3.org/2000/svg';
  var base = (function () { var s = document.currentScript; return s ? s.src : location.href; })();
  var VENDOR = new URL('../vendor/three/', base).href;
  var KIT = new URL('map-3d-kit.js?v=8', base).href;
  var METRO = new URL('map-3d-metro.js?v=9', base).href;
  var LIFE = new URL('map-3d-life.js?v=1', base).href;
  var TRAFFIC = new URL('map-3d-traffic.js?v=2', base).href;
  var NAMES = new URL('../map-names/', base).href;
  var NAME_IMG = ['asakusa', 'shibuya', 'ikebukuro', 'shinjuku', 'ginza', 'roppongi', 'akihabara', 'odaiba', 'kichijoji', 'nakano', 'meguro', 'harajuku'];

  var THREE = null, Orbit = null, K = null, POST = null, METRO_MOD = null, LIFE_MOD = null, TRAFFIC_MOD = null, GLTF = null, loading = null;
  /* o modo 3D é só para computador: no celular/tablet o seletor nem aparece */
  function desktop() { return !!(window.matchMedia && matchMedia('(min-width: 901px) and (any-pointer: fine)').matches); }
  var on = false, built = false, failed = false, busy = false;
  var W = {};
  var raf = 0;
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- utilidades ---------- */
  function S() { try { return window.state || state; } catch (e) { return null; } }
  function layout() { try { return DISTRICT_ART_LAYOUT; } catch (e) { return null; } }
  function badgeImages() { try { return DISTRICT_BADGE_IMAGES; } catch (e) { return {}; } }
  function wx(x) { return (x - 640) / 10; }
  function wz(y) { return (y - 350) / 10; }
  function pref(v) { try { if (v === undefined) return localStorage.getItem(PREF_KEY) === '1'; localStorage.setItem(PREF_KEY, v ? '1' : '0'); } catch (e) { return false; } }
  function accent() {
    var v = '';
    try { v = getComputedStyle(document.body).getPropertyValue('--theme-accent').trim(); } catch (e) {}
    return /^#|^rgb/.test(v) ? v : '#ef2b97';
  }
  function isLocked(id) { var s = S(), d = s && s.districts && s.districts[id]; return !!(s && s.mode === 'player' && d && d.state === 'locked'); }
  function frame() { return new Promise(function (res) { requestAnimationFrame(function () { res(); }); }); }
  function wait(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  /* amostra um path SVG em pontos do mundo 3D */
  var probe = null;
  function sample(d, step) {
    if (!probe) {
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden');
      probe = document.createElementNS(NS, 'path'); svg.appendChild(probe); document.body.appendChild(svg);
    }
    probe.setAttribute('d', d);
    var L = probe.getTotalLength(), n = Math.max(2, Math.ceil(L / step)), out = [];
    for (var i = 0; i <= n; i++) { var p = probe.getPointAtLength(L * i / n); out.push({ x: wx(p.x), z: wz(p.y), px: p.x, py: p.y }); }
    return out;
  }

  /* baía (coordenadas do mapa 2D) */
  var BAY = [[1000, 900], [1015, 740], [1030, 690], [1035, 640], [1060, 530], [1110, 505], [1180, 495], [1250, 470], [1330, 440], [1500, 420], [3300, 400], [3300, 3000], [1000, 3000]];
  function inBay(px, py) {
    var inside = false;
    for (var i = 0, j = BAY.length - 1; i < BAY.length; j = i++) {
      var xi = BAY[i][0], yi = BAY[i][1], xj = BAY[j][0], yj = BAY[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  var RIVERS = ['M 1340 -900 C 1318 -300 1290 0 1268 150 S 1236 380 1196 560',
    'M -1400 270 C -600 250 -100 300 260 255 S 560 280 640 300 S 900 330 1010 312 S 1170 300 1252 262'];
  var PARKS = [[255, 470, 64, 40, -12], [950, 110, 70, 36, 8], [905, 330, 48, 34, 0], [-260, 520, 140, 70, 10], [640, -40, 110, 50, -6], [260, 880, 120, 60, -8], [1480, 120, 70, 40, -14], [-620, 300, 90, 52, 18], [-380, 980, 80, 46, 4]];

  /* ---------- carregamento ---------- */
  function load() {
    if (loading) return loading;
    loading = Promise.all([import(VENDOR + 'three.module.min.js'), import(VENDOR + 'OrbitControls.js'), import(KIT),
      import(VENDOR + 'post/EffectComposer.js'), import(VENDOR + 'post/RenderPass.js'), import(VENDOR + 'post/UnrealBloomPass.js'), import(VENDOR + 'post/OutputPass.js'), import(METRO), import(VENDOR + 'GLTFLoader.js'), import(LIFE), import(TRAFFIC)])
      .then(function (m) { THREE = m[0]; Orbit = m[1].OrbitControls; K = m[2]; K.setThree(THREE); POST = { Composer: m[3].EffectComposer, Render: m[4].RenderPass, Bloom: m[5].UnrealBloomPass, Output: m[6].OutputPass }; METRO_MOD = m[7]; GLTF = m[8].GLTFLoader; LIFE_MOD = m[9]; TRAFFIC_MOD = m[10]; });
    return loading;
  }

  /* ---------- texturas ---------- */
  function canvasTex(w, h, draw, repeat) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = 4;
    return t;
  }
  /* chão em quarteirões: cada ladrilho é uma quadra (TILE) com ruas locais nas bordas,
     calçada clara e lotes; os prédios genéricos (cityFiller) usam a mesma grade */
  var TILE = 3000 / 455;
  function groundTex() {
    return canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#9d97a3'; g.fillRect(0, 0, w, h);                 /* rua local */
      g.fillStyle = 'rgba(255,255,255,.55)';
      for (var k = 0; k < w; k += 22) { g.fillRect(k, 3, 10, 2); g.fillRect(3, k, 2, 10); }
      g.fillStyle = '#e6dde3'; g.fillRect(16, 16, w - 32, h - 32);       /* calçada */
      g.fillStyle = '#f2dde6'; g.fillRect(24, 24, w - 48, h - 48);       /* quadra */
      g.fillStyle = 'rgba(150,90,120,.10)'; g.fillRect(126, 24, 4, h - 48); g.fillRect(24, 126, w - 48, 4);
    }, true);
  }
  function roadTex() {
    return canvasTex(256, 64, function (g, w, h) {
      g.fillStyle = '#3b3842'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.05)'; for (var i = 0; i < 90; i++) g.fillRect((i * 53) % w, (i * 29) % h, 3, 2);
      g.fillStyle = '#f1efe8'; g.fillRect(0, 5, w, 3); g.fillRect(0, h - 8, w, 3);     /* bordas */
      g.fillRect(0, h / 2 - 5, w, 2); g.fillRect(0, h / 2 + 3, w, 2);                  /* faixa dupla central */
      g.fillRect(0, 19, w * .4, 2); g.fillRect(0, h - 21, w * .4, 2);                   /* divisão de faixas */
    }, true);
  }
  function walkTex() {
    return canvasTex(64, 64, function (g, w, h) {
      g.fillStyle = '#d8d2cc'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#c5bdb7'; for (var x = 0; x < w; x += 16) g.fillRect(x, 0, 1, h);
      g.fillStyle = '#e9c34a'; g.fillRect(0, h / 2 - 3, w, 6);                          /* piso tátil */
    }, true);
  }
  function zebraTex() {
    return canvasTex(64, 128, function (g, w, h) {
      g.clearRect(0, 0, w, h); g.fillStyle = '#f4f2ec';
      for (var y = 4; y < h; y += 16) g.fillRect(6, y, w - 12, 8);
    });
  }
  function riverTex() {
    return canvasTex(256, 64, function (g, w, h) {
      g.fillStyle = '#3f8fae'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(20,60,80,.25)'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8);
      g.fillStyle = 'rgba(255,255,255,.35)';
      for (var i = 0; i < 9; i++) g.fillRect((i * 61) % w, 14 + (i * 13) % (h - 28), 18 + (i % 3) * 6, 2);
    }, true);
  }
  function waterTex() {
    return canvasTex(128, 128, function (g, w, h) {
      g.fillStyle = '#4aa6cf'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.32)'; g.lineWidth = 2;
      for (var k = 0; k < 14; k++) { var x = (k * 37) % w, y = (k * 53) % h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 7, y - 4, x + 14, y); g.stroke(); }
    }, true);
  }
  function lockedPlate() {
    return canvasTex(256, 112, function (g, w, h) {
      g.fillStyle = '#111'; g.beginPath(); g.roundRect(6, 10, w - 12, h - 20, 10); g.fill();
      g.strokeStyle = '#f5ecd3'; g.lineWidth = 4; g.beginPath(); g.roundRect(14, 18, w - 28, h - 36, 6); g.stroke();
      g.fillStyle = '#fff'; g.font = '900 40px "Arial Black", Arial'; g.textAlign = 'center'; g.fillText('???', w / 2, 62);
      g.fillStyle = '#ef2b97'; g.font = '700 15px monospace'; g.fillText('CLICK // PASSWORD', w / 2, 84);
    });
  }

  /* ---------- fita ao longo de um caminho ---------- */
  function ribbon(pts, width, y, uLen) {
    var pos = [], uv = [], nor = [], idx = [], s = 0;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      var tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      var nx = -tz * width / 2, nz = tx * width / 2, yy = typeof y === 'function' ? y(i, pts.length) : y;
      if (i > 0) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      pos.push(pts[i].x + nx, yy, pts[i].z + nz, pts[i].x - nx, yy, pts[i].z - nz);
      nor.push(0, 1, 0, 0, 1, 0);
      uv.push(s / uLen, 0, s / uLen, 1);
      if (i > 0) { var k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  function track(pts) {
    var acc = [0];
    for (var i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    return { pts: pts, acc: acc, len: acc[acc.length - 1] };
  }
  function along(tr, d) {
    d = Math.max(0, Math.min(tr.len, d));
    var lo = 0, hi = tr.acc.length - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (tr.acc[m] < d) lo = m; else hi = m; }
    var a = tr.pts[lo], b = tr.pts[hi], seg = (tr.acc[hi] - tr.acc[lo]) || 1, t = (d - tr.acc[lo]) / seg;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / seg, dz: (b.z - a.z) / seg, y: (a.y || 0) + ((b.y || 0) - (a.y || 0)) * t };
  }
  function runs(pts, test) {
    var out = [], cur = [];
    pts.forEach(function (p) { if (test(p)) cur.push(p); else { if (cur.length > 1) out.push(cur); cur = []; } });
    if (cur.length > 1) out.push(cur);
    return out;
  }

  /* faixa com espessura (muro, guarda-corpo, calçada) ao longo de um caminho */
  function wallStrip(pts, off, wdt, y0, y1) {
    var pos = [], idx = [], n = pts.length;
    for (var i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      var tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      var nx = -tz, nz = tx, h = wdt / 2, by = pts[i].y || 0;
      var Y0 = typeof y0 === 'function' ? y0(i) : by + y0, Y1 = typeof y1 === 'function' ? y1(i) : by + y1;
      pos.push(pts[i].x + nx * (off + h), Y1, pts[i].z + nz * (off + h), pts[i].x + nx * (off - h), Y1, pts[i].z + nz * (off - h),
        pts[i].x + nx * (off - h), Y0, pts[i].z + nz * (off - h), pts[i].x + nx * (off + h), Y0, pts[i].z + nz * (off + h));
    }
    for (var j = 0; j < n - 1; j++) { var p0 = j * 4, p1 = (j + 1) * 4; for (var k = 0; k < 4; k++) { var k2 = (k + 1) % 4; idx.push(p0 + k, p1 + k, p0 + k2, p0 + k2, p1 + k, p1 + k2); } }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  /* ---------- materiais ---------- */
  /* cel-shading: sombreado em 3 degraus, estilo anime (P3/P5) */
  var RAMP = null;
  function ramp() {
    if (RAMP) return RAMP;
    RAMP = new THREE.DataTexture(new Uint8Array([96, 178, 255]), 3, 1, THREE.RedFormat);
    RAMP.minFilter = RAMP.magFilter = THREE.NearestFilter; RAMP.generateMipmaps = false; RAMP.needsUpdate = true;
    return RAMP;
  }
  function Mat(o) { o = o || {}; o.gradientMap = ramp(); return new THREE.MeshToonMaterial(o); }

  function buildingMaterial() {
    var m = Mat({ vertexColors: true });
    m.userData.u = { uNight: { value: 0 }, uWin: { value: new THREE.Color('#ffd27a') } };
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uNight = m.userData.u.uNight; sh.uniforms.uWin = m.userData.u.uWin;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <project_vertex>', [
          '#include <project_vertex>',
          'vec4 wp4 = vec4(transformed, 1.0); vec3 wn = objectNormal;',
          '#ifdef USE_INSTANCING',
          '  wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;',
          '#endif',
          'vWP = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);'
        ].join('\n'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uNight; uniform vec3 uWin;')
        .replace('#include <emissivemap_fragment>', [
          '#include <emissivemap_fragment>',
          'if (abs(vWN.y) < 0.5 && vWP.y > 0.62) {',
          '  vec2 gp = vec2(abs(vWN.x) > 0.5 ? vWP.z : vWP.x, vWP.y) * vec2(2.2, 1.9);',
          '  vec2 f = fract(gp);',
          '  float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.3, f.y) * step(f.y, 0.78);',
          '  float lit = step(0.45, fract(sin(dot(floor(gp), vec2(12.9898, 78.233))) * 43758.5453));',
          '  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.6, 0.76, 0.88), diffuseColor.rgb * 0.3, uNight), win * 0.62);',
          '  totalEmissiveRadiance += win * lit * uNight * uWin * 1.1;',
          '}'
        ].join('\n'));
    };
    return m;
  }
  function outlineMaterial(px) {
    var m = new THREE.MeshBasicMaterial({ color: 0x151216, side: THREE.BackSide });
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * ' + px.toFixed(3) + ';');
    };
    return m;
  }

  /* ==========================================================
     MONTAGEM DA CENA (em etapas, para a barra de progresso andar)
     ========================================================== */
  async function build(host, progress) {
    var LAY = layout(); if (!LAY) throw new Error('layout');
    var acc = accent();
    var renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    /* pós-processamento: bloom (brilho de neon, janelas e metrô à noite) */
    try {
      var comp = new POST.Composer(renderer);
      comp.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      W.renderPass = new POST.Render(null, null); comp.addPass(W.renderPass);
      W.bloom = new POST.Bloom(new THREE.Vector2(256, 256), .9, .55, .6); comp.addPass(W.bloom);
      comp.addPass(new POST.Output());
      W.composer = comp;
    } catch (e) { console.warn('[map-3d] sem bloom', e); W.composer = null; W.bloom = null; }
    renderer.domElement.className = 'map3d-canvas';
    host.appendChild(renderer.domElement);
    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xf6d8e4, 100, 250);
    var cam = new THREE.PerspectiveCamera(34, 1, .5, 3200);
    cam.position.set(0, 100, 108);
    var ctl = new Orbit(cam, renderer.domElement);
    ctl.enableDamping = true; ctl.dampingFactor = .09;
    ctl.screenSpacePanning = false;
    ctl.minDistance = 14; ctl.maxDistance = 200;
    ctl.minPolarAngle = .15; ctl.maxPolarAngle = 1.28;
    ctl.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    ctl.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    ctl.addEventListener('change', function () {
      ctl.target.x = Math.max(-75, Math.min(75, ctl.target.x)); ctl.target.z = Math.max(-50, Math.min(50, ctl.target.z)); ctl.target.y = 0;
      zoomLabel();
    });
    W.renderer = renderer; W.scene = scene; W.cam = cam; W.ctl = ctl; W.host = host; W.acc = acc;
    if (W.renderPass) { W.renderPass.scene = scene; W.renderPass.camera = cam; }
    W.labels = new THREE.Scene();

    /* céu, sol/lua, estrelas, Fuji */
    var sky = K.sky(); scene.add(sky.mesh); W.sky = sky;
    var st = K.stars(); scene.add(st); W.stars = st;
    var orb = K.orb(); scene.add(orb); W.orb = orb;
    var fj = K.fuji(); scene.add(fj.g); W.fuji = fj;

    /* luzes */
    var hemi = new THREE.HemisphereLight(0xfff3f7, 0xb98aa0, 1.6); scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    var sc = sun.shadow.camera; sc.left = -90; sc.right = 90; sc.top = 64; sc.bottom = -64; sc.near = 10; sc.far = 300;
    sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
    scene.add(sun); scene.add(sun.target);
    W.hemi = hemi; W.sun = sun;
    progress(.12, 'TERRENO E ÁGUA');
    await frame();

    /* chão */
    var gt = groundTex(); gt.repeat.set(455, 455);
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), Mat({ map: gt }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground); W.ground = ground;

    /* baía */
    var shape = new THREE.Shape();
    BAY.forEach(function (p, i) { var x = wx(p[0]), y = -wz(p[1]); if (i) shape.lineTo(x, y); else shape.moveTo(x, y); });
    var wt = waterTex(); wt.repeat.set(.12, .12);
    var water = new THREE.Mesh(new THREE.ShapeGeometry(shape), Mat({ map: wt, side: THREE.DoubleSide }));
    water.rotation.x = -Math.PI / 2; water.position.y = .04; water.receiveShadow = true; scene.add(water);
    var shore = BAY.slice(0, 11).map(function (p) { return { x: wx(p[0]), z: wz(p[1]) }; });
    /* cais de concreto (como o litoral aterrado de Tokyo), com contorno escuro */
    var quay = new THREE.Mesh(wallStrip(shore, 0, .6, -.2, .28), Mat({ color: 0xd9d3cb })); quay.castShadow = true; scene.add(quay);
    scene.add(new THREE.Mesh(wallStrip(shore, 0, .6, -.2, .28), outlineMaterial(.04)));
    W.waterTex = wt;

    /* rios */
    var rt = riverTex(); W.riverTex = rt;
    var riverPts = [], riverTrees = [], bridgeSpots = [];
    var riverWall = Mat({ color: 0xcfc9c1 }), riverWalk = Mat({ color: 0xbfd7a8 });
    RIVERS.forEach(function (d) { riverPts.push(sample(d, 14)); });
    var nearOther = function (ri, x, z, r) { return riverPts.some(function (o, k) { return k !== ri && o.some(function (p) { return Math.hypot(p.x - x, p.z - z) < r; }); }); };
    var offPt = function (pts, i, off) { var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: pts[i].x - (b.z - a.z) / l * off, z: pts[i].z + (b.x - a.x) / l * off }; };
    var bankMat = Mat({ color: 0xd6cfc6 }), bridgeMat = Mat({ color: 0x8f8994 }), bRail = Mat({ color: 0xf1efe8 });
    riverPts.forEach(function (pts, ri) {
      /* canal como os rios de Tokyo (Kanda, Sumida): margem de concreto, muros, água mais funda
         e um passeio com cerejeiras; na confluência os muros de um rio não entram no outro */
      var bank = new THREE.Mesh(ribbon(pts, 6.6, .115, 12), bankMat); bank.receiveShadow = true; scene.add(bank);
      var rv = new THREE.Mesh(ribbon(pts, 3.7, .135 + ri * .003, 12), Mat({ map: rt }));
      rv.receiveShadow = true; scene.add(rv);
      [-1, 1].forEach(function (sd) {
        var side = pts.map(function (p, i) { var q = offPt(pts, i, sd * 1.95); q.ok = !nearOther(ri, q.x, q.z, 2.1); var w = offPt(pts, i, sd * 2.55); q.wx = w.x; q.wz = w.z; q.wok = !nearOther(ri, w.x, w.z, 2.9); return q; });
        runs(pts.map(function (p, i) { return { x: p.x, z: p.z, ok: side[i].ok }; }), function (p) { return p.ok; }).forEach(function (run) {
          var wl = new THREE.Mesh(wallStrip(run, sd * 1.95, .3, -.05, .42), riverWall); wl.castShadow = true; scene.add(wl);
          scene.add(new THREE.Mesh(wallStrip(run, sd * 1.95, .3, -.05, .42), outlineMaterial(.03)));
        });
        runs(side.map(function (q) { return { x: q.wx, z: q.wz, ok: q.wok }; }), function (p) { return p.ok; }).forEach(function (run) {
          scene.add(new THREE.Mesh(ribbon(run, .9, .15, 4), riverWalk));
        });
      });
      var trk = track(pts);
      for (var dd = 1; dd < trk.len; dd += 2.6) {
        var q = along(trk, dd); if (Math.abs(q.x) > 160 || Math.abs(q.z) > 120 || inBay(q.x * 10 + 640, q.z * 10 + 350)) continue;
        [-1, 1].forEach(function (sd) {
          var tx = q.x - q.dz * sd * 2.55, tz = q.z + q.dx * sd * 2.55;
          if (nearOther(ri, tx, tz, 3)) return;
          riverTrees.push({ g: K.cyl(.05, .08, .45, 5, tx, .14, tz), c: '#6b4a35' });
          riverTrees.push({ g: K.sphere(.42 + Math.random() * .15, tx, .89, tz, 0), c: Math.random() < .6 ? '#f5b3cd' : '#f9cfe0' });
        });
      }
      /* pontezinhas onde as ruas locais da grade cruzam o canal */
      for (var bi = 1; bi < pts.length; bi++) {
        var a = pts[bi - 1], b = pts[bi];
        [['x', 'z'], ['z', 'x']].forEach(function (ax) {
          var ka = Math.floor(a[ax[0]] / TILE + .5), kb = Math.floor(b[ax[0]] / TILE + .5);
          if (ka === kb) return;
          var line = (Math.max(ka, kb) - .5) * TILE, u = (line - a[ax[0]]) / (b[ax[0]] - a[ax[0]]), o2 = a[ax[1]] + (b[ax[1]] - a[ax[1]]) * u;
          var cx = ax[0] === 'x' ? line : o2, cz = ax[0] === 'x' ? o2 : line;
          if (Math.abs(cx) > 150 || Math.abs(cz) > 110 || inBay(cx * 10 + 640, cz * 10 + 350) || nearOther(ri, cx, cz, 5)) return;
          var rx = b.x - a.x, rz = b.z - a.z, rl = Math.hypot(rx, rz) || 1, sn = Math.abs(ax[0] === 'x' ? rx / rl : rz / rl), len = 6.8 / Math.max(.35, sn);
          if (sn < .6) return;   /* rua quase paralela ao rio: sem ponte */
          var g = new THREE.Group(); g.position.set(cx, 0, cz); if (ax[0] === 'z') g.rotation.y = Math.PI / 2;
          var deck = new THREE.Mesh(new THREE.BoxGeometry(.9, .1, len), bridgeMat); deck.position.y = .62; deck.castShadow = deck.receiveShadow = true;
          var dol = new THREE.Mesh(deck.geometry, outlineMaterial(.02)); dol.position.y = .62;
          [-1, 1].forEach(function (s3) { var rp = new THREE.Mesh(new THREE.BoxGeometry(.9, .08, 1.5), bridgeMat); rp.rotation.x = s3 * Math.asin(.62 / 1.5); rp.position.set(0, .31, s3 * (len / 2 + .68)); rp.receiveShadow = true; g.add(rp); });
          [-1, 1].forEach(function (s2) { var rl2 = new THREE.Mesh(new THREE.BoxGeometry(.05, .16, len), bRail); rl2.position.set(s2 * .45, .75, 0); g.add(rl2); });
          g.add(deck, dol);
          bridgeSpots.push({ x: cx, z: cz, g: g, len: len });
        });
      }
    });


    /* parques */
    var parkMat = Mat({ color: 0x83c56c });
    var parkTrees = [], pr = K.rng(77);
    PARKS.forEach(function (p) {
      var m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), parkMat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = -p[4] * Math.PI / 180; m.scale.set(p[2] / 10, p[3] / 10, 1);
      m.position.set(wx(p[0]), .1, wz(p[1])); m.receiveShadow = true; scene.add(m);
      var rim = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x151216 }));
      rim.rotation.copy(m.rotation); rim.scale.set(p[2] / 10 + .4, p[3] / 10 + .4, 1); rim.position.set(m.position.x, .08, m.position.z); scene.add(rim);
      var n = Math.round(p[2] * p[3] / 220), ca = Math.cos(-p[4] * Math.PI / 180), sa = Math.sin(-p[4] * Math.PI / 180);
      for (var i = 0; i < n; i++) {
        var a = pr() * Math.PI * 2, rr = Math.sqrt(pr()) * .82;
        var lx = Math.cos(a) * rr * p[2] / 10, lz = Math.sin(a) * rr * p[3] / 10;
        var x = wx(p[0]) + lx * ca - lz * sa, z = wz(p[1]) + lx * sa + lz * ca, hh = .7 + pr() * .5;
        if (riverPts.some(function (rp) { return rp.some(function (q) { return Math.hypot(q.x - x, q.z - z) < 3.6; }); })) continue;
        parkTrees.push({ g: K.cyl(.07, .1, .5, 5, x, .1, z), c: '#6b4a35' });
        parkTrees.push({ g: K.sphere(.55 + pr() * .4, x, .1 + .5 + hh * .5, z, 0), c: pr() < .18 ? '#f5a8c8' : (pr() < .5 ? '#4e9a45' : '#5fae52') });
      }
    });
    var treeMesh = new THREE.Mesh(K.merge(parkTrees), Mat({ vertexColors: true, flatShading: true }));
    treeMesh.castShadow = true; scene.add(treeMesh);
    progress(.25, 'PISTAS, METRÔ E PONTES');
    await frame();

    /* pistas (com a Rainbow Bridge onde a pista atravessa a baía) e metrô */
    var routes = window.PhobiaMapRoads ? window.PhobiaMapRoads.build(LAY) : [];
    var rdt = roadTex(); W.roadTex = rdt;
    var roadMat = Mat({ map: rdt, side: THREE.DoubleSide }), walkMat = Mat({ map: walkTex() }), curbMat = Mat({ color: 0xbab3ad });
    var railMat = Mat({ color: 0xf1efe8 }), zebraMat = Mat({ map: zebraTex(), transparent: true, depthWrite: false }); /* iluminada como o asfalto: não estoura no bloom à noite */
    var riverD = function (x, z) { var b = 1e9; riverPts.forEach(function (pts) { pts.forEach(function (p) { var d = Math.hypot(p.x - x, p.z - z); if (d < b) b = d; }); }); return b; };
    W.roadTracks = []; W.trains = []; W.lampPts = [];
    var insideDistrict = function (p, ids, k) {
      return ids.some(function (id) { var b = LAY[id]; if (!b) return false; var dx = (p.x - wx(b.cx)) / (b.w / 20 * (k || .95)), dz = (p.z - wz(b.cy)) / (b.h / 20 * (k || .95)); return dx * dx + dz * dz < 1; });
    };
    var roadCells = {}, roadOnly = {};
    W.metro = METRO_MOD.createMetro({ THREE: THREE, K: K, Mat: Mat, outlineMaterial: outlineMaterial, ribbon: ribbon, track: track, along: along, runs: runs, scene: scene, labels: W.labels, LAY: LAY, wx: wx, wz: wz,
      markCell: function (x, z, r) { markCell(x, z, r); }, wet: function (x, z) { return inBay(x * 10 + 640, z * 10 + 350); }, onRoad: function (x, z) { return !!roadOnly[Math.floor(x / 2) + ',' + Math.floor(z / 2)]; },
      nameOf: function (id) { var s0 = S(); return (s0 && s0.districts && s0.districts[id] && !isLocked(id)) ? s0.districts[id].name : '???'; } });
    function markCell(x, z, r) { for (var i = Math.floor((x - r) / 2); i <= Math.floor((x + r) / 2); i++) for (var j = Math.floor((z - r) / 2); j <= Math.floor((z + r) / 2); j++) roadCells[i + ',' + j] = 1; }
    /* 1ª passada: o traçado (deck) de cada avenida */
    var R2 = [];
    routes.forEach(function (r) {
      if (r.type === 'metro') return;   /* o metrô do 2D é substituído pela rede própria do 3D (map-3d-metro.js) */
      var pts = sample(r.d, 3);
      pts.forEach(function (p) { markCell(p.x, p.z, 2.6); roadOnly[Math.floor(p.x / 2) + ',' + Math.floor(p.z / 2)] = 1; });
      /* só é água de verdade fora das plataformas dos distritos (Odaiba fica dentro da baía) */
      var wet = pts.map(function (p) { return inBay(p.px, p.py) && !insideDistrict(p, Object.keys(LAY), 1.25); });
      var rd = pts.map(function (p) { return riverD(p.x, p.z); });
      var deck = pts.map(function (p, i) {
        var d = 0; for (var k = -6; k <= 6; k++) { var q = wet[Math.max(0, Math.min(wet.length - 1, i + k))]; if (q) d = Math.max(d, 1 - Math.abs(k) / 7); }
        var over = 1 - Math.max(0, Math.min(1, (rd[i] - 2.6) / 2));   /* ponte baixa sobre o canal */
        return { x: p.x, z: p.z, y: .12 + R2.length * .004 + Math.max(d * 1.6, over * .32), wet: wet[i], river: rd[i] < 3.2 };
      });
      R2.push({ r: r, deck: deck });
    });
    /* cruzamentos: onde duas avenidas se cortam (fora dos distritos) */
    var allIds = Object.keys(LAY), junctions = [];
    R2.forEach(function (A, ai) {
      A.deck.forEach(function (p, i) {
        p.junc = false;
        if (insideDistrict(p, allIds, 1.05)) return;
        R2.forEach(function (B, bi) {
          if (bi === ai) return;
          B.deck.forEach(function (q, j) {
            var d = Math.hypot(p.x - q.x, p.z - q.z);
            if (d < 2.3) p.junc = true;
            if (bi > ai && d < .5) {
              var a1 = A.deck[Math.min(A.deck.length - 1, i + 1)], a0 = A.deck[Math.max(0, i - 1)], b1 = B.deck[Math.min(B.deck.length - 1, j + 1)], b0 = B.deck[Math.max(0, j - 1)];
              var ang = Math.abs(Math.atan2(a1.z - a0.z, a1.x - a0.x) - Math.atan2(b1.z - b0.z, b1.x - b0.x)) % Math.PI;
              if (ang > .45 && ang < Math.PI - .45 && !junctions.some(function (J) { return Math.hypot(J.x - p.x, J.z - p.z) < 4; })) junctions.push({ x: p.x, z: p.z, y: Math.max(p.y, q.y), arms: [[A, i], [B, j]] });
            }
          });
        });
      });
    });
    /* 2ª passada: constrói */
    R2.forEach(function (A) {
      var r = A.r, deck = A.deck;
      /* avenida: asfalto com faixas brancas, meio-fio e calçada com piso tátil (interrompidos nos cruzamentos) */
      var rm = new THREE.Mesh(ribbon(deck, 2.6, function (i) { return deck[i].y; }, 5), roadMat); rm.receiveShadow = true; scene.add(rm);
      [-1, 1].forEach(function (sd) {
        runs(deck, function (p) { return !p.junc; }).forEach(function (run) {
          var wk = new THREE.Mesh(wallStrip(run, sd * 1.65, .7, -.12, .06), walkMat); wk.receiveShadow = true; scene.add(wk);
          scene.add(new THREE.Mesh(wallStrip(run, sd * 1.31, .06, -.12, .07), curbMat));
        });
        runs(deck, function (p) { return p.river || p.y > .5; }).forEach(function (run) {
          scene.add(new THREE.Mesh(wallStrip(run, sd * 1.95, .08, .06, .38), railMat));
        });
      });
      /* faixas de pedestre onde a avenida chega a um distrito */
      for (var zi = 1; zi < deck.length; zi++) {
        var inA = insideDistrict(deck[zi - 1], r.ids, 1.12), inB = insideDistrict(deck[zi], r.ids, 1.12);
        if (inA === inB) continue;
        var zp = inB ? deck[zi - 1] : deck[zi], zq = deck[Math.min(deck.length - 1, zi + 1)];
        var zb = new THREE.Mesh(new THREE.PlaneGeometry(.9, 2.5), zebraMat); zb.rotation.x = -Math.PI / 2;
        zb.rotation.z = Math.atan2(-(zq.z - zp.z), zq.x - zp.x); zb.position.set(zp.x, zp.y + .015, zp.z); zb.renderOrder = 1; scene.add(zb);
      }
      bridges(scene, deck);
      var tr = track(deck);
      W.roadTracks.push(tr);
      for (var dd = 2; dd < tr.len; dd += 6) { var q = along(tr, dd); var pj = deck[Math.round(dd / tr.len * (deck.length - 1))]; if (q.y > .3 || (pj && pj.junc)) continue; W.lampPts.push(q.x - q.dz * 1.85, q.y + .9, q.z + q.dx * 1.85, q.x + q.dz * 1.85, q.y + .9, q.z - q.dx * 1.85); }
    });
    /* miolo do cruzamento: asfalto liso por cima e faixa de pedestre em cada braço */
    var juncMat = Mat({ color: 0x3b3842 });
    junctions.forEach(function (J) {
      var c = new THREE.Mesh(new THREE.CircleGeometry(2.0, 28), juncMat); c.rotation.x = -Math.PI / 2; c.position.set(J.x, J.y + .02, J.z); c.receiveShadow = true; scene.add(c);
      J.arms.forEach(function (arm) {
        var dk = arm[0].deck, i0 = arm[1];
        [-1, 1].forEach(function (dir) {
          var acc2 = 0, k = i0;
          while (k + dir >= 0 && k + dir <= dk.length - 1 && acc2 < 2.5) { acc2 += Math.hypot(dk[k + dir].x - dk[k].x, dk[k + dir].z - dk[k].z); k += dir; }
          var p = dk[k], q = dk[Math.min(dk.length - 1, k + 1)], pr0 = dk[Math.max(0, k - 1)];
          var zb = new THREE.Mesh(new THREE.PlaneGeometry(.9, 2.5), zebraMat); zb.rotation.x = -Math.PI / 2;
          zb.rotation.z = Math.atan2(-(q.z - pr0.z), q.x - pr0.x); zb.position.set(p.x, J.y + .03, p.z); zb.renderOrder = 1; scene.add(zb);
        });
      });
    });
    W.metro.build();
    /* pontezinhas das ruas locais: só onde não há avenida nem viaduto do metrô por perto */
    var elevAll = []; W.metro.lines.forEach(function (L) { if (L.def.elev) L.P.pts.forEach(function (p) { elevAll.push(p); }); });
    bridgeSpots.forEach(function (B) {
      var rr = B.len / 2 + 1.8;
      if (R2.some(function (A) { return A.deck.some(function (p) { return Math.hypot(p.x - B.x, p.z - B.z) < rr; }); })) return;
      if (elevAll.some(function (p) { return Math.hypot(p.x - B.x, p.z - B.z) < rr; })) return;
      scene.add(B.g);
    });
    /* cerejeiras da margem: só depois do metrô, para nenhuma árvore atravessar o viaduto */
    var elevPts = []; W.metro.lines.forEach(function (L) { if (L.def.elev) L.P.pts.forEach(function (p) { elevPts.push(p); }); });
    var keep = [];
    for (var ti = 0; ti < riverTrees.length; ti += 2) {
      var bb = riverTrees[ti].g; bb.computeBoundingBox(); var cx = (bb.boundingBox.min.x + bb.boundingBox.max.x) / 2, cz = (bb.boundingBox.min.z + bb.boundingBox.max.z) / 2;
      if (elevPts.some(function (p) { return Math.abs(p.x - cx) < 1.4 && Math.abs(p.z - cz) < 1.4; })) continue;
      keep.push(riverTrees[ti], riverTrees[ti + 1]);
    }
    if (keep.length) { var rtm = new THREE.Mesh(K.merge(keep), Mat({ vertexColors: true, flatShading: true })); rtm.castShadow = true; scene.add(rtm); }
    W.tmp = new THREE.Object3D();
    /* postes acesos à noite */
    var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(W.lampPts, 3));
    W.lamps = new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffd58a, size: .55, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(W.lamps);
    progress(.4, 'DISTRITOS');
    await frame();

    /* distritos */
    W.bMat = buildingMaterial();
    W.pMat = Mat({ vertexColors: true });
    W.gMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    W.gNightMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, toneMapped: false });
    W.gBlinkMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    W.gScreenMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    W.wMat = Mat({ vertexColors: true });
    W.lockMat = Mat({ color: 0x433d4b });
    W.lockGlow = new THREE.MeshBasicMaterial({ color: 0x2b2731 });
    W.olMat = outlineMaterial(.05);
    W.d = {}; W.pick = [];
    var platGeo = new THREE.CylinderGeometry(1, 1, .35, 56); platGeo.translate(0, .175, 0);
    var lockPlat = Mat({ color: 0x9a8f9e });
    var tl = new THREE.TextureLoader(), imgs = badgeImages(), plateTex = lockedPlate();
    var ids = Object.keys(LAY);
    for (var di = 0; di < ids.length; di++) {
      var id = ids[di], b = LAY[id], info = K.buildDistrict(id, b, acc, wx, wz, skipFor(id)), g = new THREE.Group();
      var platMat = Mat({ color: new THREE.Color(info.platColor || '#fbf3e2') });
      var R = { x: info.rx / .8 * 1.02, z: info.rz / .8 * 1.02 };
      var plat = new THREE.Mesh(platGeo, platMat); plat.scale.set(R.x, 1, R.z); plat.position.set(info.cx, 0, info.cz); plat.receiveShadow = true;
      var platOl = new THREE.Mesh(platGeo, W.olMat); platOl.scale.copy(plat.scale); platOl.position.copy(plat.position);
      g.add(plat, platOl);
      var rec = { id: id, g: g, info: info, plat: plat, platMat: platMat, lockPlat: lockPlat, parts: [], glows: [] };
      var part = function (geo, mat, ol, cast) {
        if (!geo) return null;
        var m = new THREE.Mesh(geo, mat); m.castShadow = !!cast; m.receiveShadow = true; g.add(m);
        if (ol) g.add(new THREE.Mesh(geo, W.olMat));
        return { m: m, mat: mat };
      };
      rec.parts = [part(info.ground, W.pMat, false, false), part(info.water, W.wMat, false, false), part(info.body, W.bMat, true, true), part(info.plain, W.pMat, true, true)].filter(Boolean);
      rec.glows = [part(info.glow, W.gMat), part(info.glowNight, W.gNightMat), part(info.glowBlink, W.gBlinkMat), part(info.glowScreen, W.gScreenMat)].filter(Boolean);
      if (info.wheelAt) rec.wheel = ferris(g, info.wheelAt, acc);
      /* placa */
      var spr = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true, sizeAttenuation: false }));
      spr.renderOrder = 10; spr.userData.id = id;
      spr.position.set(info.cx, Math.min(info.top, 12) + 4.5, info.cz + info.rz * .25);
      W.labels.add(spr);
      var hit = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, Math.max(6, info.top), 16), new THREE.MeshBasicMaterial({ visible: false }));
      hit.scale.set(R.x, 1, R.z); hit.position.set(info.cx, Math.max(6, info.top) / 2, info.cz); hit.userData.id = id;
      g.add(hit);
      W.pick.push(hit, spr);
      scene.add(g);
      rec.spr = spr; rec.plate = plateTex;
      W.d[id] = rec;
      if (info.anchors) Object.keys(info.anchors).forEach(function (k) { var mdl = MODELS[id] && MODELS[id][k]; if (mdl) loadModel(g, info.anchors[k], mdl); });
      (function (rc) {
        /* nome do distrito em letreiro (assets/map-names); sem ele, usa a ilustração do 2D */
        var useBadge = function () { if (imgs[rc.id]) tl.load(imgs[rc.id], function (t) { t.colorSpace = THREE.SRGBColorSpace; rc.art = t; rc.artName = false; applyState(rc, true); }); };
        if (NAME_IMG.indexOf(rc.id) < 0) return useBadge();
        tl.load(NAMES + rc.id + '.webp?v=1', function (t) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; rc.art = t; rc.artName = true; applyState(rc, true); }, undefined, useBadge);
      })(rec);
      var nm = (!isLocked(id) && S() && S().districts && S().districts[id]) ? String(S().districts[id].name).toUpperCase() : '???';
      progress(.4 + .4 * (di + 1) / ids.length, 'DISTRITOS · ' + nm);
      await frame();
    }

    /* cidade ao redor */
    progress(.85, 'ARREDORES');
    await frame();
    cityFiller(scene, LAY, roadCells, riverPts);
    W.life = LIFE_MOD.createLife({ THREE: THREE, K: K, Mat: Mat, outlineMaterial: outlineMaterial, scene: scene, LAY: LAY, wx: wx, wz: wz });

    /* marcador do selecionado */
    var ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(acc), transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false });
    var ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1.05, 72), ringMat); ring.rotation.x = -Math.PI / 2;
    var gem = new THREE.Group();
    var gm = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), Mat({ color: new THREE.Color(acc), emissive: new THREE.Color(acc), emissiveIntensity: .35 }));
    gm.scale.y = 1.5; gem.add(gm);
    var gmo = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), outlineMaterial(.12)); gmo.scale.y = 1.5; gem.add(gmo);
    scene.add(ring); scene.add(gem);
    W.ring = ring; W.gem = gem; W.ringMat = ringMat; W.gemMat = gm.material;

    /* nuvens */
    W.clouds = [];
    var cloudMat = Mat({ color: 0xffffff, transparent: true, opacity: .92 });
    var cr = K.rng(5);
    for (var k = 0; k < 9; k++) {
      var cg = new THREE.Group();
      for (var p = 0; p < 5; p++) { var bl = new THREE.Mesh(new THREE.IcosahedronGeometry(2 + cr() * 1.8, 1), cloudMat); bl.position.set(p * 2.4 - 5, cr() * .9, (cr() - .5) * 2.4); bl.scale.y = .55; bl.castShadow = true; cg.add(bl); }
      cg.position.set(-150 + k * 34 + cr() * 10, 30 + cr() * 8, -60 + cr() * 110);
      cg.userData.v = 1 + cr() * 1.3;
      scene.add(cg); W.clouds.push(cg);
    }
    W.cloudMat = cloudMat;

    /* carros, ônibus, táxis e barcos (map-3d-traffic.js) */
    W.traffic = TRAFFIC_MOD.createTraffic({ THREE: THREE, K: K, Mat: Mat, outlineMaterial: outlineMaterial, scene: scene, along: along, roads: W.roadTracks,
      rivers: riverPts.map(function (pts) { return track(pts.filter(function (p) { return Math.abs(p.x) < 160 && Math.abs(p.z) < 120 && !inBay(p.x * 10 + 640, p.z * 10 + 350); })); }) });
    progress(.95, 'ACENDENDO AS LUZES');

    /* interação */
    var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), down = null;
    function pickAt(ev) {
      var r = renderer.domElement.getBoundingClientRect();
      ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, cam);
      var hits = ray.intersectObjects(W.pick, false);
      return hits.length ? hits[0].object.userData.id : null;
    }
    function metroAt(ev) {
      var r = renderer.domElement.getBoundingClientRect();
      ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, cam);
      return W.metro ? W.metro.hit(ray) : null;
    }
    renderer.domElement.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; intro = null; });
    ctl.addEventListener('start', function () { if (W.follow && down) stopFollow(); });
    renderer.domElement.addEventListener('pointerup', function (e) {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || e.button !== 0) { down = null; return; }
      down = null;
      var id = pickAt(e);
      if (id && typeof window.selectDistrict === 'function') { stopFollow(); window.selectDistrict(id); flyTo(id); return; }
      var m = metroAt(e);
      if (!m) { stopFollow(); return; }
      if (m.kind === 'train') { follow(m.train); return; }
      if (m.kind === 'station' && m.district && typeof window.selectDistrict === 'function') { stopFollow(); window.selectDistrict(m.district); if (!isLocked(m.district)) flyTo(m.district); return; }
      if (m.kind === 'line' && m.line.trains[0]) follow(m.line.trains[0]);
    });
    var hoverQ = null;
    renderer.domElement.addEventListener('pointermove', function (e) { if (!e.buttons) hoverQ = e; });
    renderer.domElement.addEventListener('pointerleave', function () { setHover(null); });
    renderer.domElement.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') stopFollow(); });
    W.hoverTick = function () {
      if (!hoverQ) return;
      var id = pickAt(hoverQ), m = id ? null : metroAt(hoverQ);
      setHover(id);
      W.metro.setHover(m && m.line);
      lineTip(m, hoverQ);
      if (m) renderer.domElement.style.cursor = 'pointer';
      hoverQ = null;
    };
    renderer.domElement.addEventListener('pointerleave', function () { W.metro.setHover(null); lineTip(null); });

    var ro = new ResizeObserver(resize); ro.observe(host); W.ro = ro;
    resize();
    built = true;
    sync(true);
    ctl.update();
  }

  /* torres e cabos onde a pista está elevada sobre a água (Rainbow Bridge) */
  function bridges(scene, deck) {
    runs(deck, function (p) { return p.y > .5; }).forEach(function (run) {
      var trk = track(run);
      if (trk.len < 6) return;
      var white = Mat({ color: 0xf7f5ef }), cableMat = Mat({ color: 0xd9d6cf });
      var towers = [trk.len * .3, trk.len * .7];
      towers.forEach(function (d) {
        var q = along(trk, d), ang = Math.atan2(-q.dz, q.dx);
        [-1, 1].forEach(function (s) {
          var t = new THREE.Mesh(new THREE.BoxGeometry(.35, 6.2, .35), white);
          t.position.set(q.x - q.dz * 1.5 * s, 3.1, q.z + q.dx * 1.5 * s); t.castShadow = true; scene.add(t);
        });
        var beam = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, 3.3), white); beam.position.set(q.x, 5.6, q.z); beam.rotation.y = ang; scene.add(beam);
      });
      [-1, 1].forEach(function (s) {
        var pts = [];
        for (var i = 0; i <= 30; i++) {
          var d = trk.len * i / 30, q = along(trk, d), t1 = towers[0], t2 = towers[1], y;
          if (d < t1) y = q.y + .2 + (6.1 - q.y - .2) * (d / t1);
          else if (d > t2) y = q.y + .2 + (6.1 - q.y - .2) * ((trk.len - d) / (trk.len - t2));
          else { var u = (d - t1) / (t2 - t1); y = 6.1 - 4 * u * (1 - u) * 4.2; }
          pts.push(new THREE.Vector3(q.x - q.dz * 1.5 * s, y, q.z + q.dx * 1.5 * s));
        }
        scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .05, 4), cableMat));
      });
    });
  }

  /* roda-gigante da Palette Town */
  function ferris(g, at, acc) {
    var wheel = new THREE.Group();
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(4, .16, 6, 48), Mat({ color: 0xffffff })));
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(3.7, .06, 4, 48), Mat({ color: 0xd9d2c6 })));
    var lights = [];
    for (var s = 0; s < 16; s++) {
      var a = s / 16 * Math.PI * 2;
      var sp = new THREE.Mesh(new THREE.BoxGeometry(.06, 4, .06), Mat({ color: 0xd9d2c6 })); sp.rotation.z = a; sp.position.set(-Math.sin(a) * 2, Math.cos(a) * 2, 0); wheel.add(sp);
      var cab = new THREE.Mesh(new THREE.BoxGeometry(.42, .42, .42), Mat({ color: new THREE.Color(s % 4 === 0 ? acc : (s % 2 ? '#58d9ff' : '#ffd21f')) }));
      cab.position.set(Math.cos(a) * 4, Math.sin(a) * 4, 0); wheel.add(cab);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(.09, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); bulb.position.set(Math.cos(a + .2) * 4.15, Math.sin(a + .2) * 4.15, 0); wheel.add(bulb); lights.push(bulb.material);
    }
    wheel.position.y = 4.9; wheel.traverse(function (o) { o.castShadow = true; });
    var pivot = new THREE.Group(); pivot.position.set(at.x, .35, at.z); pivot.rotation.y = .6;
    var legMat = Mat({ color: 0xcfc6ba });
    [-1, 1].forEach(function (sg) { [-1, 1].forEach(function (zz) { var lgm = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, 5, 5), legMat); lgm.rotation.z = .22 * sg; lgm.rotation.x = .1 * zz; lgm.position.set(-.55 * sg, 2.45, .25 * zz); lgm.castShadow = true; pivot.add(lgm); }); });
    pivot.add(wheel); g.add(pivot);
    wheel.userData.lights = lights;
    return wheel;
  }

  /* quarteirões genéricos no resto da cidade */
  function cityFiller(scene, LAY, roadCells, riverPts) {
    var r = K.rng(2024), cells = [];
    var near = function (x, z) {
      var best = 1e9;
      Object.keys(LAY).forEach(function (id) { var b = LAY[id], dx = (x - wx(b.cx)) / (b.w / 20), dz = (z - wz(b.cy)) / (b.h / 20); best = Math.min(best, Math.hypot(dx, dz)); });
      return best;
    };
    var riverNear = function (x, z) { return riverPts.some(function (pts) { return pts.some(function (p) { return Math.hypot(p.x - x, p.z - z) < 4.2; }); }); };
    var parkIn = function (x, z) { return PARKS.some(function (p) { var dx = (x - wx(p[0])) / (p[2] / 10 + 1.2), dz = (z - wz(p[1])) / (p[3] / 10 + 1.2); return dx * dx + dz * dz < 1.3; }); };
    var pal = ['#f3dfe6', '#eed6df', '#f6e8ec', '#e8dde2', '#ddd2d9', '#f5e9e4', '#e4d9e2'];
    /* 4 lotes por quadra, alinhados com as ruas locais do chão (TILE) */
    var lots = [];
    for (var bx = Math.round(-150 / TILE); bx <= Math.round(150 / TILE); bx++) for (var bz = Math.round(-110 / TILE); bz <= Math.round(110 / TILE); bz++)
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { lots.push([bx * TILE + q[0] * TILE * .24, bz * TILE + q[1] * TILE * .24]); });
    for (var li = 0; li < lots.length; li++) {
      var x = lots[li][0], z = lots[li][1];
      var nd = near(x, z);
      if (nd < 1.25) continue;
      if (roadCells[Math.floor(x / 2) + ',' + Math.floor(z / 2)]) continue;
      if (inBay(x * 10 + 640, z * 10 + 350)) continue;
      if (parkIn(x, z) || riverNear(x, z)) continue;
      if (r() < .12) continue;
      var far = Math.hypot(x, z * 1.3);
      /* perto dos distritos: torres; no meio: prédios médios e lojas; periferia: casas */
      var tier = nd < 2.1 && r() < .35 ? 0 : (nd < 4 || r() < .25 ? 1 : 2);
      if (far > 120 && tier === 0) tier = 1;
      cells.push({ x: x, z: z, tier: tier, k: r(), rot: Math.floor(r() * 4) * Math.PI / 2, sx: .8 + r() * .25, sz: .8 + r() * .25, sy: (tier === 2 ? .9 : .55) + r() * .2, c: pal[Math.floor(r() * pal.length)] });
    }
    /* kit modular: cada arquétipo vira um InstancedMesh (com contorno) */
    var kit = K.fillerKit(), byTier = [[], [], []];
    kit.forEach(function (a, i) { byTier[a.tier].push(i); a.list = []; });
    cells.forEach(function (c) { var opts = byTier[c.tier]; kit[opts[Math.floor(c.k * opts.length)]].list.push(c); });
    var o = new THREE.Object3D(), col = new THREE.Color(), ol = outlineMaterial(.035);
    /* material próprio: janelas da periferia acendem mais fraco que as dos distritos */
    W.fMat = buildingMaterial();
    W.filler = [];
    kit.forEach(function (a) {
      if (!a.list.length) return;
      var mesh = new THREE.InstancedMesh(a.geo, W.fMat, a.list.length), line = new THREE.InstancedMesh(a.geo, ol, a.list.length);
      a.list.forEach(function (c, i) {
        o.position.set(c.x, 0, c.z); o.rotation.set(0, c.rot, 0); o.scale.set(c.sx, c.sy, c.sz); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix); line.setMatrixAt(i, o.matrix); mesh.setColorAt(i, col.set(c.c));
      });
      mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh, line); W.filler.push(mesh);
    });
  }

  /* ---------- marcos em .glb (gerados no Meshy, assets/map-models) ----------
     Cada entrada troca as peças desenhadas no kit por um modelo; 'with' lista
     outras peças do kit que o modelo também cobre (o pagode vem junto do portão). */
  var MODELS = {
    /* exemplos (descomente quando o arquivo estiver em assets/map-models):
    roppongi: { tower: { file: 'tokyo-tower.glb', fit: 'h' } },
    asakusa: { kaminarimon: { file: 'kaminarimon.glb', fit: 'w', with: ['pagoda'] } },
    odaiba: { fujitv: { file: 'fuji-tv.glb', fit: 'w' } } */
  };
  var MODEL_DIR = new URL('../map-models/', base).href;
  function skipFor(id) {
    var out = {}, m = MODELS[id]; if (!m) return out;
    Object.keys(m).forEach(function (k) { out[k] = 1; (m[k].with || []).forEach(function (w) { out[w] = 1; }); });
    return out;
  }
  function loadModel(g, a, mdl) {
    new GLTF().load(MODEL_DIR + mdl.file + '?v=1', function (gl) {
      var root = gl.scene, box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
      var k = mdl.fit === 'h' ? a.h / Math.max(size.y, 1e-3) : a.w / Math.max(size.x, size.z, 1e-3);
      root.scale.setScalar(k);
      box.setFromObject(root); var c = box.getCenter(new THREE.Vector3());
      root.position.set(a.x - c.x, .35 - box.min.y, a.z - c.z);
      if (a.face) root.rotation.y = a.face;
      /* mesmo visual do resto: cel-shading + contorno */
      var meshes = [];
      root.traverse(function (o) { if (o.isMesh) meshes.push(o); });
      meshes.forEach(function (o) {
        var old = o.material, map = old && old.map;
        o.material = Mat({ map: map || null, color: map ? 0xffffff : (old && old.color ? old.color : 0xdddddd) });
        o.castShadow = o.receiveShadow = true;
        var ol = new THREE.Mesh(o.geometry, outlineMaterial(.03 / k)); o.add(ol);
      });
      g.add(root);
    }, undefined, function (err) { console.warn('[map-3d] modelo não carregou:', mdl.file, err); });
  }

  /* ---------- metrô: seguir trem e ficha da linha ---------- */
  function follow(tr) {
    fly = null; intro = null; W.follow = tr;
    var pill = W.host.querySelector('.m3-follow');
    if (!pill) { pill = document.createElement('button'); pill.type = 'button'; pill.className = 'm3-follow'; W.host.appendChild(pill); pill.addEventListener('click', stopFollow); }
    pill.style.setProperty('--line', tr.L.r.color);
    pill.innerHTML = '<b>' + tr.L.r.code + '</b> Seguindo o trem da ' + tr.L.r.name + '<i>clique ou arraste para sair</i>';
    pill.hidden = false;
  }
  function stopFollow() { if (!W.follow) return; W.follow = null; var p = W.host && W.host.querySelector('.m3-follow'); if (p) p.hidden = true; }
  function lineTip(m, ev) {
    var tip = W.host.querySelector('.m3-tip');
    if (!m) { if (tip) tip.hidden = true; return; }
    if (!tip) { tip = document.createElement('div'); tip.className = 'm3-tip'; W.host.appendChild(tip); }
    var L = m.line, st = S(), names = (L.r.ids || []).map(function (id) { return (st && st.districts && st.districts[id] && !isLocked(id)) ? st.districts[id].name : '???'; });
    var what = m.kind === 'train' ? 'Clique para seguir este trem' : (m.kind === 'station' ? 'Clique para abrir ' + (names[(L.r.ids || []).indexOf(m.district)] || 'o distrito') : 'Clique para seguir um trem');
    tip.style.setProperty('--line', L.r.color);
    tip.innerHTML = '<div class="m3-tip-h"><b>' + L.r.code + '</b><span>' + L.r.name + '</span></div><div class="m3-tip-s">' + names.join(' <i>⇄</i> ') + '</div><small>' + what + '</small>';
    var r = W.host.getBoundingClientRect();
    tip.style.left = Math.min(r.width - 250, ev.clientX - r.left + 16) + 'px'; tip.style.top = Math.max(8, ev.clientY - r.top - 20) + 'px';
    tip.hidden = false;
  }

  function setHover(id) {
    if (W.hover === id) return;
    if (W.hover && W.d[W.hover]) W.d[W.hover].spr.userData.hover = false;
    W.hover = id;
    if (id && W.d[id]) W.d[id].spr.userData.hover = true;
    W.renderer.domElement.style.cursor = id ? 'pointer' : '';
  }

  function applyState(rec, force) {
    var locked = isLocked(rec.id);
    if (!force && rec.locked === locked) return;
    rec.locked = locked;
    rec.parts.forEach(function (p) { p.m.material = locked ? W.lockMat : p.mat; });
    rec.glows.forEach(function (p) { p.m.material = locked ? W.lockGlow : p.mat; });
    rec.plat.material = locked ? rec.lockPlat : rec.platMat;
    if (rec.wheel) rec.wheel.parent.visible = !locked;
    var m = rec.spr.material, b = layout()[rec.id];
    if (locked) { m.map = rec.plate; rec.spr.userData.bs = { x: .062, y: .062 * 112 / 256 }; }
    else if (rec.art && rec.artName) { m.map = rec.art; var iw = rec.art.image.width, ih = rec.art.image.height, nw = .13; rec.spr.userData.bs = { x: nw, y: nw * ih / iw }; }
    else if (rec.art) { m.map = rec.art; var aw = .05 + b.w / 205 * .035; rec.spr.userData.bs = { x: aw, y: aw * b.h / b.w }; }
    m.needsUpdate = true;
    rec.spr.visible = !!m.map;
  }

  /* ---------- hora do dia, camada e tema ---------- */
  var LOOK = {
    morning:   { sky: ['#9fd3f0', '#fde6ee', '#fff6ef'], fog: '#f8e6ee', hemi: ['#fff6f0', '#d0a8ba', 1.7], sun: ['#fff1d8', 1.8, [-60, 85, 35]], orb: [-250, 70, -120, '#fff6dc', 60], night: 0, cloud: '#ffffff', fuji: ['#93a8cf', '#ffffff'] },
    afternoon: { sky: ['#f3a3c3', '#fbdbe7', '#fff1ec'], fog: '#f8dde8', hemi: ['#fff1f6', '#c9a0b4', 1.7], sun: ['#ffe2bf', 1.9, [50, 90, 50]], orb: [230, 80, -150, '#ffe7b8', 70], night: 0, cloud: '#fff8f2', fuji: ['#9d9fc6', '#fff4f6'] },
    night:     { sky: ['#0b0e25', '#1d2346', '#2c2a4e'], fog: '#1b2040', hemi: ['#5a6aa8', '#1d1830', .6], sun: ['#9db4ff', .55, [-30, 90, -20]], orb: [-180, 120, -200, '#e9eeff', 34], night: 1, cloud: '#3b4066', fuji: ['#232a4d', '#8c95c4'], stars: 1, bloom: [1.05, .55, .5] },
    cognition: { sky: ['#030806', '#0c1f12', '#16301c'], fog: '#0b170f', hemi: ['#7dff9a', '#14251a', .62], sun: ['#b6ffb0', .7, [20, 90, 30]], orb: [0, 160, -260, '#96ff45', 80], night: 1, cloud: '#1f3a28', win: '#96ff45', fuji: ['#0f2416', '#3e7a4c'], stars: .4, bloom: [.7, .5, .62] }
  };
  var lastSig = '';
  function sync(force) {
    var s = S(); if (!s || !built) return;
    var key = s.layer === 'cognition' ? 'cognition' : (s.time || 'afternoon');
    var acc = accent();
    var sig = key + '|' + acc + '|' + s.mode + '|' + s.selected + '|' + Object.keys(W.d).map(function (id) { return isLocked(id) ? 1 : 0; }).join('');
    if (!force && sig === lastSig) return;
    lastSig = sig;
    var L = LOOK[key] || LOOK.afternoon;
    W.sky.u.top.value.set(L.sky[0]); W.sky.u.mid.value.set(L.sky[1]); W.sky.u.bot.value.set(L.sky[2]);
    W.scene.fog.color.set(L.fog);
    W.hemi.color.set(L.hemi[0]); W.hemi.groundColor.set(L.hemi[1]); W.hemi.intensity = L.hemi[2];
    W.sun.color.set(L.sun[0]); W.sun.intensity = L.sun[1]; W.sun.position.set(L.sun[2][0], L.sun[2][1], L.sun[2][2]);
    W.orb.position.set(L.orb[0], L.orb[1], L.orb[2]); W.orb.material.color.set(L.orb[3]); W.orb.scale.set(L.orb[4], L.orb[4], 1);
    W.stars.material.opacity = L.stars || 0; W.stars.visible = !!L.stars;
    W.fuji.body.color.set(L.fuji[0]); W.fuji.cap.color.set(L.fuji[1]);
    W.bMat.userData.u.uNight.value = L.night;
    if (W.fMat) { W.fMat.userData.u.uNight.value = L.night * .38; W.fMat.userData.u.uWin.value.set(L.win || '#ffd27a'); }
    /* bloom: só à noite e na Cognição (de dia as paredes claras estourariam) */
    W.bloomOn = !!L.bloom && !!W.bloom;
    if (W.bloom && L.bloom) { W.bloom.strength = L.bloom[0]; W.bloom.radius = L.bloom[1]; W.bloom.threshold = L.bloom[2]; }
    W.bMat.userData.u.uWin.value.set(L.win || '#ffd27a');
    W.gNightMat.opacity = L.night ? 1 : 0; W.gNightMat.visible = !!L.night;
    W.gMat.color.setScalar(L.night ? 1 : .88);
    W.lamps.material.opacity = L.night ? .95 : 0; W.lamps.material.color.set(key === 'cognition' ? '#96ff45' : '#ffd58a');
    W.cloudMat.color.set(L.cloud); W.cloudMat.opacity = L.night ? .5 : .92;
    W.ground.material.color.set(key === 'cognition' ? '#2c4a35' : (L.night ? '#6f6283' : '#ffffff'));
    var mark = key === 'cognition' ? '#96ff45' : acc;
    W.ringMat.color.set(mark); W.gemMat.color.set(mark); W.gemMat.emissive.set(mark);
    Object.keys(W.d).forEach(function (id) { applyState(W.d[id]); });
    placeMarker();
  }
  function placeMarker() {
    var s = S(), rec = s && W.d[s.selected];
    W.ring.visible = W.gem.visible = !!rec;
    if (!rec) return;
    W.ring.position.set(rec.info.cx, .42, rec.info.cz);
    W.ring.userData.sx = rec.info.rx / .8 * 1.1; W.ring.userData.sz = rec.info.rz / .8 * 1.1;
    W.gem.userData.base = rec.info.top + 2.6;
    W.gem.position.set(rec.info.cx, W.gem.userData.base, rec.info.cz);
  }

  /* ---------- câmera ---------- */
  var fly = null, intro = null;
  var HOME = { r: 128, phi: 1.13, theta: 0 };
  /* em telas em pé (celular) a câmera olha mais de cima, senão sobra céu */
  function fitHome() { var a = W.cam ? (W.cam.userData.visAspect || W.cam.aspect) : 1.6; HOME.phi = a < 1.6 ? .34 : 1.02; HOME.r = a < 1.6 ? 150 : 132; HOME.mobile = a < 1.6; }
  function sph(r, phi, theta, target) {
    return new THREE.Vector3(target.x + r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi), target.z + r * Math.sin(phi) * Math.cos(theta));
  }
  function flyTo(id, dist) {
    var rec = W.d[id]; if (!rec) return; stopFollow();
    intro = null;
    var to = new THREE.Vector3(rec.info.cx, 0, rec.info.cz);
    var off = W.cam.position.clone().sub(W.ctl.target);
    off.setLength(dist || Math.min(off.length(), 62));
    fly = { t: reduceMotion ? 1 : 0, ft: W.ctl.target.clone(), tt: to, fp: W.cam.position.clone(), tp: to.clone().add(off) };
  }
  function home() {
    intro = null; fitHome(); stopFollow();
    var t0 = new THREE.Vector3(0, 0, 0);
    fly = { t: reduceMotion ? 1 : 0, ft: W.ctl.target.clone(), tt: t0, fp: W.cam.position.clone(), tp: sph(HOME.r, HOME.phi, HOME.theta, t0) };
  }
  function startIntro() {
    fitHome();
    W.ctl.target.set(0, 0, HOME.mobile && W.lastV && W.lastV < W.lastH - 2 ? (W.lastH - W.lastV) / W.lastH * 70 : 0);
    if (reduceMotion) { W.cam.position.copy(sph(HOME.r, HOME.phi, HOME.theta, W.ctl.target)); return; }
    intro = { t: 0 };
    W.cam.position.copy(sph(230, .02, -1.1, W.ctl.target));
  }
  function zoomBy(f) {
    intro = null;
    var off = W.cam.position.clone().sub(W.ctl.target);
    off.setLength(Math.max(W.ctl.minDistance, Math.min(W.ctl.maxDistance, off.length() / f)));
    fly = { t: reduceMotion ? 1 : 0, ft: W.ctl.target.clone(), tt: W.ctl.target.clone(), fp: W.cam.position.clone(), tp: W.ctl.target.clone().add(off) };
  }
  function zoomLabel() {
    var out = document.getElementById('atlasTokyoZoom'); if (!out || !on || !W.cam) return;
    out.textContent = Math.round(HOME.r / W.cam.position.distanceTo(W.ctl.target) * 100) + '%';
  }
  /* parte do palco que está à vista (no celular, a ficha do distrito cobre a metade de baixo) */
  function visibleH(r) {
    var dos = document.getElementById('districtDossierPanel'), h = r.height;
    if (dos && dos.offsetParent) {
      var d = dos.getBoundingClientRect();
      if (d.left < r.left + 20 && d.right > r.right - 20 && d.top > r.top + 80 && d.top < r.bottom) h = d.top - r.top;
    }
    return h;
  }
  function resize() {
    if (!W.renderer) return;
    var r = W.host.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height), vh = Math.max(1, visibleH(r));
    if (W.lastW === w && W.lastH === h && W.lastV === vh) return;
    W.lastW = w; W.lastH = h; W.lastV = vh;
    W.renderer.setSize(w, h, false);
    if (W.composer) W.composer.setSize(w, h);
    W.cam.aspect = w / h;
    W.cam.userData.visAspect = w / vh;
    W.cam.updateProjectionMatrix();
  }

  /* ---------- laço ---------- */
  var last = 0, nframe = 0;
  function tick(now) {
    raf = 0;
    if (!visible()) return;
    var dt = Math.min(.05, (now - (last || now)) / 1000); last = now; nframe++;
    var t = now / 1000;
    if (nframe % 20 === 0) sync();
    if (intro) {
      intro.t0 = intro.t0 || now; intro.t = Math.min(1, (now - intro.t0) / 2100);
      var e = 1 - Math.pow(1 - intro.t, 3);
      W.cam.position.copy(sph(230 + (HOME.r - 230) * e, .02 + (HOME.phi - .02) * e, -1.1 * (1 - e), W.ctl.target));
      W.cam.lookAt(W.ctl.target);
      if (intro.t >= 1) intro = null;
      zoomLabel();
    } else {
      if (fly) {
        fly.t0 = fly.t0 || now; fly.t = fly.t >= 1 ? 1 : Math.min(1, (now - fly.t0) / 900);
        var e2 = fly.t < .5 ? 4 * fly.t * fly.t * fly.t : 1 - Math.pow(-2 * fly.t + 2, 3) / 2;
        W.ctl.target.lerpVectors(fly.ft, fly.tt, e2); W.cam.position.lerpVectors(fly.fp, fly.tp, e2);
        if (fly.t >= 1) fly = null;
        zoomLabel();
      }
      if (W.follow) {
        var ft = W.follow, hp = ft.pos;
        if (hp) {
          var back = new THREE.Vector3(-Math.cos(ft.heading) * 9, 6.5, Math.sin(ft.heading) * 9);
          W.ctl.target.lerp(new THREE.Vector3(hp.x, hp.y, hp.z), .12);
          W.cam.position.lerp(new THREE.Vector3(hp.x, hp.y, hp.z).add(back), .06);
        }
      }
      W.ctl.update();
    }
    /* névoa acompanha a distância da câmera: perto fica nítido, o horizonte some no céu */
    var cd = W.cam.position.distanceTo(W.ctl.target); W.scene.fog.near = cd * 1.35; W.scene.fog.far = cd * 1.35 + 240;
    W.hoverTick();
    if (!reduceMotion) animateLife(t, dt);
    var pulse = .5 + .5 * Math.sin(t * 3);
    if (W.ring.visible) { var k = 1 + pulse * .06; W.ring.scale.set(W.ring.userData.sx * k, W.ring.userData.sz * k, 1); W.ringMat.opacity = .55 + pulse * .4; W.gem.position.y = W.gem.userData.base + Math.sin(t * 2) * .5; W.gem.rotation.y = t * 1.2; }
    Object.keys(W.d).forEach(function (id) {
      var sp = W.d[id].spr, bs = sp.userData.bs; if (!bs) return;
      var want = sp.userData.hover ? 1.12 : 1, kk = sp.userData.k = (sp.userData.k || 1) + (want - (sp.userData.k || 1)) * .25;
      sp.scale.set(bs.x * kk, bs.y * kk, 1);
    });
    if (W.bloomOn && W.composer) W.composer.render(); else W.renderer.render(W.scene, W.cam);
    /* placas dos distritos por cima, fora do bloom (senão viram borrões brancos à noite) */
    W.renderer.autoClear = false; W.renderer.clearDepth(); W.renderer.render(W.labels, W.cam); W.renderer.autoClear = true;
    if (W.onFirstFrame) { var f = W.onFirstFrame; W.onFirstFrame = null; f(); }
    schedule();
  }
  function animateLife(t, dt) {
    W.waterTex.offset.set(t * .01, t * .006);
    W.riverTex.offset.x = -t * .12;
    W.clouds.forEach(function (c) { c.position.x += c.userData.v * dt; if (c.position.x > 170) c.position.x = -170; });
    var m = W.tmp;
    W.metro.update(t, dt, W.bMat.userData.u.uNight.value);
    W.life.update(t, dt, W.bMat.userData.u.uNight.value);
    W.traffic.update(t, dt, W.bMat.userData.u.uNight.value);
    W.gBlinkMat.color.setScalar((Math.floor(t * 1.4) % 2) === 0 ? 1 : .25);
    W.gScreenMat.color.setHSL((t * .05) % 1, .5, .75 + .15 * Math.sin(t * 3));
    var night = W.bMat.userData.u.uNight.value;
    Object.keys(W.d).forEach(function (id) {
      var r = W.d[id];
      if (r.wheel) { r.wheel.rotation.z = t * .12; r.wheel.userData.lights.forEach(function (lm, i) { lm.color.setHSL(((i / 16) + t * .2) % 1, .9, night ? .65 : .9); }); }
    });
  }
  function schedule() { if (!raf && on && built) raf = requestAnimationFrame(tick); }
  function visible() {
    var s = S(), page = document.getElementById('mapPage');
    return on && built && !document.hidden && page && page.classList.contains('active') && (!s || s.mapMode !== 'local');
  }

  /* ==========================================================
     INTERFACE: seletor 2D/3D e transição
     ========================================================== */
  var host = null, sw = null;
  function ensureHost() {
    if (host) return host;
    var vp = document.getElementById('atlasTokyoViewport'); if (!vp) return null;
    host = document.createElement('div'); host.id = 'map3d'; host.className = 'map3d'; host.setAttribute('aria-label', 'Mapa de Tokyo em 3D');
    host.innerHTML =
      '<div class="m3-wipe" aria-hidden="true"><i class="m3-s m3-s1"></i><i class="m3-s m3-s2"></i><i class="m3-s m3-s3"></i>' +
        '<div class="m3-card"><div class="m3-kick">PHOBIA // NAVEGAÇÃO</div><div class="m3-title"><b>TOKYO</b><span class="m3-cube"><i></i><i></i><i></i></span><em>3D</em></div>' +
        '<div class="m3-bar"><i></i></div><div class="m3-status">PREPARANDO…</div></div></div>' +
      '<div class="map3d-help">ARRASTE PARA MOVER · BOTÃO DIREITO (OU 2 DEDOS) PARA GIRAR · RODA PARA APROXIMAR</div>';
    vp.parentNode.insertBefore(host, vp.nextSibling);
    return host;
  }
  function progress(p, label) {
    if (!host) return;
    var bar = host.querySelector('.m3-bar i'), st = host.querySelector('.m3-status');
    if (bar) bar.style.transform = 'scaleX(' + Math.max(.04, Math.min(1, p)) + ')';
    if (st && label) st.textContent = label;
  }
  function wipeIn() { host.classList.remove('wipe-out'); host.classList.add('is-active'); void host.offsetWidth; host.classList.add('wipe-in'); return wait(reduceMotion ? 0 : 560); }
  function wipeOut() { host.classList.remove('wipe-in'); host.classList.add('wipe-out'); return wait(reduceMotion ? 0 : 760).then(function () { host.classList.remove('wipe-out'); }); }

  function updateSwitch() {
    if (!sw) return;
    sw.classList.toggle('is-3d', on);
    sw.querySelectorAll('button').forEach(function (b) { var is = (b.dataset.m3 === '3d') === on; b.setAttribute('aria-checked', String(is)); b.classList.toggle('on', is); });
  }
  function applyBody() {
    var s = S();
    document.body.classList.toggle('map3d-on', on && built && !(s && s.mapMode === 'local'));
  }

  async function setOn(v) {
    v = !!v && !failed;
    if (v === on || busy) { updateSwitch(); return; }
    var h = ensureHost(); if (!h) return;
    busy = true;
    on = v; pref(on); updateSwitch();
    var shell = h.parentNode; if (shell) { shell.scrollTop = 0; shell.scrollLeft = 0; }
    try {
      if (on) {
        progress(.03, built ? 'VOLTANDO PARA O 3D' : 'BAIXANDO O MOTOR 3D');
        await wipeIn();
        h.classList.add('is-loading');
        if (!built) {
          await load();
          progress(.1, 'MONTANDO A CIDADE');
          await build(h, progress);
        }
        progress(1, 'PRONTO');
        sync(true); W.lastW = 0; resize();
        startIntro();
        await new Promise(function (res) { W.onFirstFrame = res; applyBody(); schedule(); setTimeout(res, 1500); });
        await wait(reduceMotion ? 0 : 180);
        h.classList.remove('is-loading');
        zoomLabel();
        await wipeOut();
      } else {
        await wipeIn();
        applyBody();
        await wipeOut();
        h.classList.remove('is-active');
      }
    } catch (err) {
      failed = true; on = false; pref(false); updateSwitch(); applyBody();
      h.classList.remove('is-loading', 'wipe-in', 'wipe-out', 'is-active');
      console.warn('[map-3d]', err);
      if (typeof window.toast === 'function') window.toast('O mapa 3D não abriu neste navegador. Continuando no 2D.');
    }
    busy = false;
  }

  function buildSwitch() {
    sw = document.createElement('div');
    sw.className = 'm3-switch'; sw.setAttribute('role', 'radiogroup'); sw.setAttribute('aria-label', 'Visão do mapa');
    sw.innerHTML = '<span class="m3-knob" aria-hidden="true"></span>' +
      '<button type="button" role="radio" data-m3="2d" aria-checked="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="2"/></svg>2D</button>' +
      '<button type="button" role="radio" data-m3="3d" aria-checked="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M3 7l9 5 9-5M12 12v10" fill="none" stroke="currentColor" stroke-width="2"/></svg>3D</button>';
    sw.addEventListener('click', function (e) { var b = e.target.closest('button[data-m3]'); if (b) setOn(b.dataset.m3 === '3d'); });
    sw.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setOn(e.key === 'ArrowRight'); } });
    return sw;
  }
  function mountSwitch() {
    if (!sw) buildSwitch();
    /* logo abaixo da busca "Onde vamos?" do HUD; sem HUD, flutua no canto do mapa */
    var search = document.querySelector('.hud-search');
    if (search && search.parentNode) {
      if (sw.previousElementSibling !== search) search.parentNode.insertBefore(sw, search.nextSibling);
      sw.classList.add('hud-map-only', 'm3-docked'); sw.classList.remove('m3-floating');
    } else {
      var shell = document.querySelector('#mapPage .map-shell');
      if (shell && sw.parentNode !== shell) shell.appendChild(sw);
      sw.classList.add('m3-floating');
    }
    updateSwitch();
  }

  function init() {
    if (!window.WebGLRenderingContext || !desktop()) return;
    mountSwitch();
    var tries = 0, iv = setInterval(function () { mountSwitch(); if (++tries > 10 || (sw && sw.classList.contains('m3-docked'))) clearInterval(iv); }, 500);
    var ctl = document.querySelector('#mapPage .map-controls');
    if (ctl) ctl.addEventListener('click', function (e) {
      if (!on || !built) return;
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'zoomIn') zoomBy(1.3); else if (b.id === 'zoomOut') zoomBy(1 / 1.3); else if (b.id === 'resetView') home(); else return;
      e.stopPropagation(); e.preventDefault(); schedule();
    }, true);
    var origSel = window.selectDistrict;
    if (typeof origSel === 'function') window.selectDistrict = function (id) {
      var r = origSel.apply(this, arguments);
      if (on && built) { sync(true); if (!isLocked(id)) flyTo(id); }
      return r;
    };
    var origRender = window.renderDistricts;
    if (typeof origRender === 'function') window.renderDistricts = function () { var r = origRender.apply(this, arguments); if (on && built) sync(true); return r; };
    ['setTime', 'setLayer', 'setMode'].forEach(function (fn) {
      var o = window[fn]; if (typeof o !== 'function') return;
      window[fn] = function () { var r = o.apply(this, arguments); if (on && built) { sync(true); schedule(); } return r; };
    });
    document.addEventListener('visibilitychange', schedule);
    setInterval(function () { if (on && !busy) applyBody(); if (on && built && !raf && visible()) { resize(); schedule(); } }, 400);
    if (pref()) setOn(true);
  }

  window.PhobiaMap3D = { _w: function () { return W; }, set: setOn, get on() { return on; }, flyTo: function (id, d) { if (built) flyTo(id, d); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
