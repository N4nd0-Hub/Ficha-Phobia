/* ==========================================================
   PERSONA // PHOBIA — map-3d-metro.js  (módulo ES)
   Rede de trilhos do Tokyo 3D, inspirada na Tokyo real:
   • METRÔ (M1–M4, M6) é subterrâneo, como as 13 linhas da Tokyo
     Metro/Toei: na superfície só aparecem as entradas das estações e
     uma faixa translúcida ("raio-x") com o trem correndo por baixo.
   • LINHA CIRCULAR (M5), no papel da JR Yamanote: anel em viaduto
     baixo e de altura constante, com estações elevadas na borda
     dos bairros.
   • Odaiba é servida pela M2 subterrânea (como a Rinkai real);
     por cima da baía fica só a Rainbow Bridge das pistas.
   • Escala: a Tokyo Tower (333 m) tem 15 de altura no mapa, então um
     viaduto de ~15 m fica a ~0,7 e um trem a ~0,3 de altura.
   • Interação (chamada pelo map-3d.js): hover destaca a linha e
     mostra a ficha; clique num trem segue o trem; clique numa placa
     ou entrada de estação abre o distrito.
   ========================================================== */

let T, C;
const DEEP = -1.9, TRAIN_SCALE = .5;

export const NETWORK = [
  { code: 'M1', name: 'Linha Oeste',    color: '#2fbf71', sub: true, stops: ['kichijoji', 'nakano', 'ikebukuro', 'shinjuku', 'harajuku'], lane: 0 },
  { code: 'M2', name: 'Linha Leste',    color: '#f5a623', sub: true, stops: ['asakusa', 'akihabara', 'ginza', 'odaiba'], lane: 0 },
  { code: 'M3', name: 'Linha Norte',    color: '#8b6cff', sub: true, stops: ['ikebukuro', 'akihabara', 'asakusa'], lane: 1.3 },
  { code: 'M4', name: 'Linha Sul',      color: '#e8344a', sub: true, stops: ['harajuku', 'meguro', 'roppongi', 'odaiba'], lane: -1.2 },
  { code: 'M5', name: 'Linha Circular', color: '#8fc31f', elev: true, h: 1.0, loop: true, rim: 1.3, stops: ['shinjuku', 'shibuya', 'ginza', 'akihabara', 'ikebukuro'] },
  { code: 'M6', name: 'Linha Centro',   color: '#ffd21f', sub: true, stops: ['kichijoji', 'harajuku', 'shibuya', 'roppongi'], lane: 1.2 }
];

/* viga de seção retangular ao longo de um caminho com altura por ponto */
function beam(pts, width, dy0, dy1, off) {
  const pos = [], idx = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = -tz, nz = tx, o = off || 0, h = width / 2, y = pts[i].y;
    pos.push(pts[i].x + nx * (o + h), y + dy1, pts[i].z + nz * (o + h), pts[i].x + nx * (o - h), y + dy1, pts[i].z + nz * (o - h),
      pts[i].x + nx * (o - h), y + dy0, pts[i].z + nz * (o - h), pts[i].x + nx * (o + h), y + dy0, pts[i].z + nz * (o + h));
  }
  for (let i = 0; i < n - 1; i++) { const a = i * 4, b = (i + 1) * 4; for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; idx.push(a + k, b + k, a + k2, a + k2, b + k, b + k2); } }
  idx.push(0, 1, 2, 0, 2, 3); const e = (n - 1) * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
const railTex = () => canvasTex(128, 64, (g) => {
  g.fillStyle = '#6f6a66'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * 128, Math.random() * 64, 2, 2);
  g.fillStyle = '#4a3a30'; for (let x = 4; x < 128; x += 16) g.fillRect(x, 6, 7, 52);
  g.fillStyle = '#c9ccd2'; g.fillRect(0, 17, 128, 4); g.fillRect(0, 43, 128, 4);
});
const dashTex = () => canvasTex(128, 32, (g) => {
  g.clearRect(0, 0, 128, 32); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 12, 70, 8);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, 128, 3); g.fillRect(0, 29, 128, 3);
});
function roundel(code, color, name) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 112; const g = c.getContext('2d');
  g.fillStyle = '#151216'; g.beginPath(); g.roundRect(48, 30, 264, 52, 10); g.fill();
  g.fillStyle = '#fff8e7'; g.font = '800 26px Barlow, "Arial Narrow", Arial'; g.textBaseline = 'middle'; g.fillText(name.toUpperCase(), 108, 57);
  g.beginPath(); g.arc(56, 56, 48, 0, 7); g.fillStyle = '#fff8e7'; g.fill();
  g.beginPath(); g.arc(56, 56, 40, 0, 7); g.lineWidth = 16; g.strokeStyle = color; g.stroke();
  g.fillStyle = '#151216'; g.font = '900 30px "Arial Black", Arial'; g.textAlign = 'center'; g.fillText(code, 56, 58);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function carGeo(len, nose) {
  const s = new T.Shape(), h = .62, r = .14, L = len / 2;
  s.moveTo(-L + r, 0); s.lineTo(L - (nose ? .35 : r), 0);
  if (nose) { s.quadraticCurveTo(L, 0, L, .3); s.quadraticCurveTo(L - .05, h, L - .4, h); }
  else { s.quadraticCurveTo(L, 0, L, r); s.lineTo(L, h - r); s.quadraticCurveTo(L, h, L - r, h); }
  s.lineTo(-L + r, h); s.quadraticCurveTo(-L, h, -L, h - r); s.lineTo(-L, r); s.quadraticCurveTo(-L, 0, -L + r, 0);
  const g = new T.ExtrudeGeometry(s, { depth: .7, bevelEnabled: true, bevelThickness: .04, bevelSize: .04, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -.35); g.computeVertexNormals(); return g;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createMetro(ctx) {
  T = ctx.THREE; C = ctx;
  const M = { lines: [], pick: [], hover: null, night: 0 };
  const rail = railTex(), dash = dashTex();
  const concrete = C.Mat({ color: 0xd8d1c6 }), railMat = C.Mat({ map: rail });
  const whiteCar = C.Mat({ color: 0xf4f3ee }), outline = C.outlineMaterial(.03);

  /* distância até a borda do distrito mais próximo (<0 = dentro) */
  function edgeDist(x, z) {
    let best = 1e9;
    Object.keys(C.LAY).forEach(id => {
      const b = C.LAY[id], rx = b.w / 20 * 1.05, rz = b.h / 20 * 1.05, dx = (x - C.wx(b.cx)) / rx, dz = (z - C.wz(b.cy)) / rz;
      best = Math.min(best, (Math.hypot(dx, dz) - 1) * Math.min(rx, rz));
    });
    return best;
  }

  /* caminho de uma linha: curva suave pelos centros dos distritos */
  function pathFor(def) {
    const ids = def.stops.slice(); if (def.loop) ids.push(ids[0]);
    let gx = 0, gz = 0; def.stops.forEach(id => { gx += C.wx(C.LAY[id].cx) / def.stops.length; gz += C.wz(C.LAY[id].cy) / def.stops.length; });
    const cps = ids.map((id, i) => {
      if (def.rim) { /* estação na borda do bairro virada para o centro da rede, como a Yamanote */
        const c = C.LAY[id], cx = C.wx(c.cx), cz = C.wz(c.cy), dx = gx - cx, dz = gz - cz, l = Math.hypot(dx, dz) || 1;
        const r = Math.min(c.w, c.h) / 20 * def.rim;
        const ln = def.lane || 0;
        return new T.Vector3(cx + dx / l * r - dz / l * ln, 0, cz + dz / l * r + dx / l * ln);
      }
      const a = C.LAY[ids[Math.max(0, i - 1)]], b = C.LAY[ids[Math.min(ids.length - 1, i + 1)]], c = C.LAY[id];
      let dx = C.wx(b.cx) - C.wx(a.cx), dz = C.wz(b.cy) - C.wz(a.cy); const l = Math.hypot(dx, dz) || 1;
      return new T.Vector3(C.wx(c.cx) - dz / l * (def.lane || 0), 0, C.wz(c.cy) + dx / l * (def.lane || 0));
    });
    if (def.loop) cps.pop();
    const curve = new T.CatmullRomCurve3(cps, !!def.loop, 'centripetal');
    const len = curve.getLength(), n = Math.max(20, Math.round(len / 1.2));
    let pts = curve.getSpacedPoints(n).map(p => ({ x: p.x, z: p.z, y: 0 }));
    /* a linha elevada nunca passa por cima de um distrito: empurra os pontos para fora
       da plataforma (com folga) e alisa o traçado de novo */
    if (def.elev) for (let it = 0; it < 6; it++) {
      pts.forEach(p => Object.keys(C.LAY).forEach(id => {
        const b = C.LAY[id], cx = C.wx(b.cx), cz = C.wz(b.cy), rx = b.w / 20 * 1.28, rz = b.h / 20 * 1.28;
        const dx = (p.x - cx) / rx, dz = (p.z - cz) / rz, d = Math.hypot(dx, dz);
        if (d < 1 && d > 1e-4) { p.x = cx + dx / d * rx; p.z = cz + dz / d * rz; }
      }));
      if (it < 5) pts = pts.map((p, i) => (i === 0 || i === pts.length - 1) && !def.loop ? p : (() => {
        const a = pts[(i - 1 + pts.length) % pts.length], c = pts[(i + 1) % pts.length];
        return { x: (a.x + 2 * p.x + c.x) / 4, z: (a.z + 2 * p.z + c.z) / 4, y: 0 };
      })());
    }
    /* perfil: viaduto entre distritos, desce por um portal e vira subterrâneo dentro deles */
    /* sobre a baía a linha elevada sobe para a altura da ponte (a Yurikamome cruza pela Rainbow Bridge) */
    const wet = pts.map(p => !!(def.elev && C.wet && C.wet(p.x, p.z)));
    pts.forEach((p, i) => {
      if (!def.elev) { p.y = DEEP; return; }
      let w = 0; for (let k = -9; k <= 9; k++) if (wet[Math.max(0, Math.min(pts.length - 1, i + k))]) w = Math.max(w, 1 - Math.abs(k) / 10);
      p.y = def.h + (2.1 - def.h) * smooth(0, 1, w);
    });
    const stops = def.stops.map(id => {
      const b = C.LAY[id], cx = C.wx(b.cx), cz = C.wz(b.cy); let bi = 0, bd = 1e9;
      pts.forEach((p, i) => { const dd = Math.hypot(p.x - cx, p.z - cz); if (dd < bd) { bd = dd; bi = i; } });
      return { id, i: bi };
    });
    return { pts, stops };
  }

  function buildLine(def) {
    const col = new T.Color(def.color);
    const L = { r: { code: def.code, name: def.name, color: def.color, ids: def.stops }, def, col, trains: [], stations: [], hl: 0 };
    L.paint = C.Mat({ color: col });
    L.glow = new T.MeshBasicMaterial({ color: col.clone(), toneMapped: false }); L.glow.userData.base = col.clone();
    L.ghost = new T.MeshBasicMaterial({ color: col.clone(), map: dash.clone(), transparent: true, opacity: .5, depthWrite: false, toneMapped: false });
    L.ghost.map.needsUpdate = true;
    const g = new T.Group(); L.g = g;
    const P = pathFor(def); L.P = P; L.trk = C.track(P.pts);
    P.pts.forEach(p => { if (p.y > -.2) C.markCell(p.x, p.z, 1.3); });

    /* 1) trechos elevados: tabuleiro, muretas coloridas, faixa luminosa, trilhos e pilares em T */
    C.runs(P.pts, p => p.y > .15).forEach(run => {
      if (run.length < 2) return;
      const deck = new T.Mesh(beam(run, 1.05, -.16, 0, 0), concrete); deck.castShadow = deck.receiveShadow = true;
      const pL = new T.Mesh(beam(run, .06, 0, .12, .5), concrete), pR = new T.Mesh(beam(run, .06, 0, .12, -.5), concrete);
      const bL = new T.Mesh(beam(run, .02, -.11, -.05, .53), L.paint), bR = new T.Mesh(beam(run, .02, -.11, -.05, -.53), L.paint);
      g.add(bL, bR);
      const rails = new T.Mesh(C.ribbon(run, .9, i => run[i].y + .012, 1.6), railMat);
      pL.castShadow = pR.castShadow = true;
      g.add(deck, pL, pR, rails, new T.Mesh(deck.geometry, outline));
      deck.userData.line = L; M.pick.push(deck);
      const trk = C.track(run), parts = [];
      for (let d = 1; d < trk.len - .3; d += 2.2) {
        const q = C.along(trk, d), ang = Math.atan2(-q.dz, q.dx), hh = q.y - .16;
        if (hh < .15 || (C.onRoad && C.onRoad(q.x, q.z))) continue;
        parts.push({ g: C.K.box(.2, hh - .1, .2, q.x, 0, q.z, ang), c: '#bdb5aa' });
        parts.push({ g: C.K.box(.26, .1, 1.0, q.x, hh - .1, q.z, ang), c: '#b3aba0' });
      }
      if (parts.length) { const pm = new T.Mesh(C.K.merge(parts), C.Mat({ vertexColors: true })); pm.castShadow = true; g.add(pm, new T.Mesh(pm.geometry, outline)); }
    });
    /* 2) portais onde o trilho entra na terra */
    for (let i = 1; i < P.pts.length; i++) {
      const a = P.pts[i - 1], b = P.pts[i];
      if ((a.y > 0) === (b.y > 0)) continue;
      const ang = Math.atan2(-(b.z - a.z), b.x - a.x);
      const pg = [
        { g: C.K.box(3.2, .55, .22, 0, 0, .95), c: '#c9c2b4' }, { g: C.K.box(3.2, .55, .22, 0, 0, -.95), c: '#c9c2b4' },
        { g: C.K.box(.3, 1.35, 2.2, 0, 0, 0), c: '#b3aba0' }, { g: C.K.box(.32, .25, 2.24, 0, 1.35, 0), c: def.color }
      ];
      const pm = new T.Mesh(C.K.merge(pg), C.Mat({ vertexColors: true })); pm.castShadow = true;
      const mouth = new T.Mesh(new T.BoxGeometry(.34, 1.05, 1.5), new T.MeshBasicMaterial({ color: 0x0c0a10 })); mouth.position.y = .52;
      const portal = new T.Group(); portal.add(pm, new T.Mesh(pm.geometry, outline), mouth);
      portal.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2); portal.rotation.y = ang; g.add(portal);
    }
    /* 3) subterrâneo: faixa translúcida no chão com tracejado correndo */
    C.runs(P.pts, p => p.y < -.2).forEach(run => {
      if (run.length < 2) return;
      const strip = new T.Mesh(C.ribbon(run, .9, .075, 2.4), L.ghost); strip.renderOrder = 2;
      strip.userData.line = L; M.pick.push(strip); g.add(strip);
    });
    /* 4) estações subterrâneas: entradas na superfície e placa (aparece no hover) */
    P.stops.forEach(sp => {
      const p = P.pts[sp.i], q = P.pts[Math.min(P.pts.length - 1, sp.i + 1)], ang = Math.atan2(-(q.z - p.z), q.x - p.x);
      const st = new T.Group(); st.position.set(p.x, def.elev ? p.y : .35, p.z); st.rotation.y = ang;
      const parts = [];
      if (def.elev) [-1, 1].forEach(s => { /* estação elevada: plataformas laterais com cobertura */
        parts.push({ g: C.K.box(3.2, .1, .4, 0, -.02, .74 * s), c: '#d9d3c8' });
        parts.push({ g: C.K.box(3.2, .05, .5, 0, .42, .72 * s), c: '#3a3542' });
        parts.push({ g: C.K.box(.05, .34, .05, -1.4, .08, .88 * s), c: '#3a3542' }, { g: C.K.box(.05, .34, .05, 1.4, .08, .88 * s), c: '#3a3542' });
        parts.push({ g: C.K.box(.9, .7 - .1, .3, .6, -p.y + .05, 1.25 * s), c: '#cfc8bc' });
      });
      else [-1, 1].forEach(s => {
        parts.push({ g: C.K.box(.7, .55, .45, s * 1.1, 0, .85 * s), c: '#e9eef2' });
        parts.push({ g: C.K.box(.8, .08, .55, s * 1.1, .55, .85 * s), c: '#3a3542' });
        parts.push({ g: C.K.box(.08, .9, .08, s * 1.1 + .45, 0, .85 * s + .3), c: '#3a3542' });
      });
      const sm = new T.Mesh(C.K.merge(parts), C.Mat({ vertexColors: true })); sm.castShadow = true;
      st.add(sm, new T.Mesh(sm.geometry, outline));
      if (!def.elev) [-1, 1].forEach(s => { const sign = new T.Mesh(new T.BoxGeometry(.24, .24, .06), L.glow); sign.position.set(s * 1.1 + .45, .95, .85 * s + .3); st.add(sign); });
      else [-1, 1].forEach(s => { const band = new T.Mesh(new T.BoxGeometry(3.2, .06, .02), L.glow); band.position.set(0, .4, .98 * s); st.add(band); });
      g.add(st);
      sm.userData.station = { line: L, district: sp.id }; M.pick.push(sm);
      const spr = new T.Sprite(new T.SpriteMaterial({ map: roundel(def.code, def.color, C.nameOf(sp.id)), depthTest: false, transparent: true, sizeAttenuation: false }));
      spr.scale.set(.085, .03, 1); spr.center.set(.175, .5); spr.position.set(p.x, (def.elev ? p.y : 0) + 1.8, p.z); spr.renderOrder = 9; spr.visible = false;
      spr.userData.station = { line: L, district: sp.id }; C.labels.add(spr); M.pick.push(spr);
      L.stations.push({ x: p.x, z: p.z, district: sp.id, spr, s: L.trk.acc[sp.i] });
    });
    ctx.scene.add(g);
    const n = def.loop ? 3 : (L.trk.len > 70 ? 3 : 2);
    for (let k = 0; k < n; k++) L.trains.push(makeTrain(L, (k + .37) / n, k % 2 ? -1 : 1));
    M.lines.push(L);
    return L;
  }

  function makeTrain(L, phase, dir) {
    const g = new T.Group(), cars = 4, len = 1.18, gap = .1;
    const winMat = new T.MeshBasicMaterial({ color: 0x2b3440, toneMapped: false }), head = new T.MeshBasicMaterial({ color: 0xfff2c0, toneMapped: false });
    for (let i = 0; i < cars; i++) {
      const geo = carGeo(len, i === 0 || i === cars - 1); if (i === cars - 1) geo.rotateY(Math.PI);
      const x = ((cars - 1) / 2 - i) * (len + gap);
      const body = new T.Mesh(geo, whiteCar); body.position.x = x; body.castShadow = true;
      const ol = new T.Mesh(geo, outline); ol.position.x = x;
      const stripe = new T.Mesh(new T.BoxGeometry(len * .98, .1, .8), L.glow); stripe.position.set(x, .14, 0);
      const win = new T.Mesh(new T.BoxGeometry(len * .78, .17, .79), winMat); win.position.set(x, .42, 0);
      g.add(body, ol, stripe, win);
    }
    const front = ((cars - 1) / 2) * (len + gap) + len / 2;
    [-.2, .2].forEach(z => { const h = new T.Mesh(new T.SphereGeometry(.06, 6, 4), head); h.position.set(front + .02, .2, z); g.add(h); });
    /* debaixo da terra, o trem aparece como um brilho correndo na faixa */
    const ghost = new T.Mesh(new T.CapsuleGeometry(.22, 3.6, 4, 8), new T.MeshBasicMaterial({ color: L.col.clone().multiplyScalar(1.6), transparent: true, opacity: .85, depthWrite: false, toneMapped: false }));
    ghost.rotation.z = Math.PI / 2; ghost.renderOrder = 3;
    const gw = new T.Group(); gw.add(ghost); ctx.scene.add(gw, g);
    g.scale.setScalar(TRAIN_SCALE); ghost.scale.set(.7, .6, .7);
    const tr = { g, gw, L, winMat, dir, s: phase * L.trk.len, wait: 0, speed: 0 };
    g.traverse(o => { if (o.isMesh) { o.userData.trainRef = tr; M.pick.push(o); } });
    ghost.userData.trainRef = tr; M.pick.push(ghost);
    return tr;
  }

  /* anda, freia perto da estação, espera e segue; nas pontas volta (a Circular dá a volta) */
  M.update = function (t, dt, night) {
    M.night = night;
    M.lines.forEach(L => {
      const target = L === M.hover ? 1 : 0; L.hl += (target - L.hl) * Math.min(1, dt * 8);
      L.glow.color.copy(L.glow.userData.base).multiplyScalar((night ? 1.1 : .9) + L.hl * (night ? 1.2 : .5));
      L.ghost.opacity = .28 + L.hl * .5 + (night ? .08 : 0);
      L.ghost.map.offset.x = -t * .6;
      L.stations.forEach(s => { s.spr.visible = L.hl > .05 || !!M.showSigns; });
      const len = L.trk.len, loop = !!L.def.loop, vmax = 5;
      L.trains.forEach(tr => {
        if (tr.wait > 0) { tr.wait -= dt; tr.speed = 0; }
        else {
          let next = null, best = 1e9;
          L.stations.forEach(st => { let d = (st.s - tr.s) * tr.dir; if (loop && d < 0) d += len; if (d > .05 && d < best && st !== tr.last) { best = d; next = st; } });
          const brake = next ? Math.min(1, Math.max(.12, best / 6)) : 1;
          tr.speed += (vmax * brake - tr.speed) * Math.min(1, dt * 2.5);
          tr.s += tr.speed * dt * tr.dir;
          if (next && best < .15) { tr.s = next.s; tr.wait = 2; tr.last = next; }
          if (loop) tr.s = ((tr.s % len) + len) % len;
          else if (tr.s <= 0 || tr.s >= len) { tr.s = Math.max(0, Math.min(len, tr.s)); tr.dir *= -1; tr.wait = 2.5; tr.last = null; }
          if (tr.last && Math.abs(tr.last.s - tr.s) > 1.5 && !(loop && Math.abs(tr.last.s - tr.s) > len - 1.5)) tr.last = null;
        }
        const q = C.along(L.trk, tr.s), q2 = C.along(L.trk, Math.min(len, Math.max(0, tr.s + .8 * tr.dir)));
        const side = L.def.elev ? .22 * tr.dir : 0; /* via dupla: cada sentido no seu trilho */
        tr.g.position.set(q.x - q.dz * side, q.y + .02, q.z + q.dx * side);
        tr.g.rotation.set(0, Math.atan2(-q.dz, q.dx) + (tr.dir > 0 ? 0 : Math.PI), Math.atan2(q2.y - q.y, .8));
        tr.g.visible = q.y > -1.1;
        tr.gw.visible = q.y < .2;
        tr.gw.position.set(q.x, .1, q.z); tr.gw.rotation.y = tr.g.rotation.y;
        tr.gw.children[0].material.opacity = (.55 + .3 * Math.sin(t * 6 + tr.s)) * (q.y < -.4 ? 1 : .4);
        tr.winMat.color.set(night ? 0xffd98a : 0x2b3440);
        tr.pos = tr.g.position; tr.heading = tr.g.rotation.y;
      });
    });
  };
  M.hit = function (ray) {
    const hits = ray.intersectObjects(M.pick, false).filter(h => { let o = h.object; while (o) { if (o.visible === false) return false; o = o.parent; } return true; });
    if (!hits.length) return null;
    const o = hits[0].object;
    if (o.userData.trainRef) return { kind: 'train', train: o.userData.trainRef, line: o.userData.trainRef.L };
    if (o.userData.station) return { kind: 'station', line: o.userData.station.line, district: o.userData.station.district };
    if (o.userData.line) return { kind: 'line', line: o.userData.line };
    return null;
  };
  M.setHover = function (L) { M.hover = L || null; };
  M.build = function () { NETWORK.forEach(buildLine); return M; };
  return M;
}
