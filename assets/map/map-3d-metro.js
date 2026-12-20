/* ==========================================================
   PERSONA // PHOBIA — map-3d-metro.js  (módulo ES)
   Metrô elevado do Tokyo 3D (linhas M1–M4 do PhobiaMapRoads).

   • Viaduto modelado: tabuleiro de concreto, muretas com a faixa
     da cor da linha (brilha à noite), trilhos com dormentes e
     pilares em "T".
   • Estações nas pontas de cada trecho: plataforma, cobertura,
     escada e placa redonda com o código da linha (M1…).
   • Trens de 4 vagões com frente arredondada, janelas que acendem
     à noite e farol; param nas estações antes de voltar.
   • Interação (o map-3d.js chama): passar o mouse destaca a linha
     e mostra a ficha dela; clicar num trem segue o trem com a
     câmera; clicar numa placa de estação abre o distrito.
   ========================================================== */

let T, C;
const H = 2.2;            /* altura do tabuleiro */

/* "viga" de seção retangular ao longo de um caminho (tabuleiro, muretas) */
function beam(pts, width, y0, y1, off) {
  const pos = [], idx = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = -tz, nz = tx, o = off || 0, h = width / 2;
    const lx = pts[i].x + nx * (o + h), lz = pts[i].z + nz * (o + h), rx = pts[i].x + nx * (o - h), rz = pts[i].z + nz * (o - h);
    pos.push(lx, y1, lz, rx, y1, rz, rx, y0, rz, lx, y0, lz);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = i * 4, b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; idx.push(a + k, b + k, a + k2, a + k2, b + k, b + k2); }
  }
  /* tampas nas pontas */
  idx.push(0, 1, 2, 0, 2, 3); const e = (n - 1) * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function railTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#6f6a66'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * 128, Math.random() * 64, 2, 2);
  g.fillStyle = '#4a3a30'; for (let x = 4; x < 128; x += 16) g.fillRect(x, 6, 7, 52);
  g.fillStyle = '#c9ccd2'; g.fillRect(0, 17, 128, 4); g.fillRect(0, 43, 128, 4);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function roundel(code, color, name) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 112; const g = c.getContext('2d');
  g.fillStyle = '#151216'; g.beginPath(); g.roundRect(48, 30, 264, 52, 10); g.fill();
  g.fillStyle = '#fff8e7'; g.font = '800 26px Barlow, "Arial Narrow", Arial'; g.textBaseline = 'middle'; g.fillText(name.toUpperCase(), 108, 57);
  g.beginPath(); g.arc(56, 56, 48, 0, 7); g.fillStyle = '#fff8e7'; g.fill();
  g.beginPath(); g.arc(56, 56, 40, 0, 7); g.lineWidth = 16; g.strokeStyle = color; g.stroke();
  g.fillStyle = '#151216'; g.font = '900 30px "Arial Black", Arial'; g.textAlign = 'center'; g.fillText(code, 56, 58);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}

/* vagão: perfil lateral arredondado extrudado na largura */
function carGeo(len, nose) {
  const s = new T.Shape(), h = .62, r = .14, L = len / 2;
  s.moveTo(-L + r, 0); s.lineTo(L - (nose ? .35 : r), 0);
  if (nose) { s.quadraticCurveTo(L, 0, L, .3); s.quadraticCurveTo(L - .05, h, L - .4, h); }
  else { s.quadraticCurveTo(L, 0, L, r); s.lineTo(L, h - r); s.quadraticCurveTo(L, h, L - r, h); }
  s.lineTo(-L + r, h); s.quadraticCurveTo(-L, h, -L, h - r); s.lineTo(-L, r); s.quadraticCurveTo(-L, 0, -L + r, 0);
  const g = new T.ExtrudeGeometry(s, { depth: .7, bevelEnabled: true, bevelThickness: .04, bevelSize: .04, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -.35); g.computeVertexNormals();
  return g;
}

export function createMetro(ctx) {
  T = ctx.THREE; C = ctx;
  const M = { lines: [], pick: [], hover: null, rail: railTex(), night: 0 };
  const concrete = C.Mat({ color: 0xd8d1c6 }), pier = C.Mat({ color: 0xbdb5aa }), dark = C.Mat({ color: 0x3a3440 });
  const railMat = C.Mat({ map: M.rail });
  const whiteCar = C.Mat({ color: 0xf4f3ee });
  const outline = C.outlineMaterial(.03);

  M.addLine = function (r, runsList) {
    const col = new T.Color(r.color);
    const L = { r, col, runs: [], trains: [], stations: [], hl: 0 };
    L.paint = C.Mat({ color: col });                                   /* muretas */
    L.glow = new T.MeshBasicMaterial({ color: col.clone(), toneMapped: false }); /* faixa luminosa */
    L.glow.userData.base = col.clone();
    const g = new T.Group(); g.userData.line = L; L.g = g;
    runsList.forEach(run => {
      if (run.length < 3) return;
      const trk = C.track(run);
      /* tabuleiro + muretas coloridas + faixa luminosa + trilhos */
      const deck = new T.Mesh(beam(run, 1.6, H - .32, H, 0), concrete); deck.castShadow = deck.receiveShadow = true;
      const pL = new T.Mesh(beam(run, .12, H, H + .3, .74), L.paint), pR = new T.Mesh(beam(run, .12, H, H + .3, -.74), L.paint);
      const sL = new T.Mesh(beam(run, .03, H - .22, H - .1, .815), L.glow), sR = new T.Mesh(beam(run, .03, H - .22, H - .1, -.815), L.glow);
      const rails = new T.Mesh(C.ribbon(run, 1.1, H + .012, 1.6), railMat);
      [deck, pL, pR].forEach(m => { m.castShadow = true; g.add(m); });
      g.add(new T.Mesh(deck.geometry, outline), sL, sR, rails);
      deck.userData.line = L; M.pick.push(deck);
      /* pilares em T */
      const parts = [];
      for (let d = 2; d < trk.len - 1; d += 4.6) {
        const q = C.along(trk, d), ang = Math.atan2(-q.dz, q.dx);
        parts.push({ g: C.K.box(.34, H - .55, .34, q.x, 0, q.z, ang), c: '#bdb5aa' });
        parts.push({ g: C.K.box(.5, .25, 1.8, q.x, H - .57, q.z, ang), c: '#b3aba0' });
        parts.push({ g: C.K.box(.6, .12, .6, q.x, 0, q.z, ang), c: '#9a948c' });
      }
      if (parts.length) { const pm = new T.Mesh(C.K.merge(parts), C.Mat({ vertexColors: true })); pm.castShadow = true; g.add(pm, new T.Mesh(pm.geometry, outline)); }
      /* estações nas duas pontas */
      [0, 1].forEach(end => {
        const d = end ? trk.len - 1.8 : 1.8, q = C.along(trk, d), ang = Math.atan2(-q.dz, q.dx);
        const st = new T.Group(); st.position.set(q.x, 0, q.z); st.rotation.y = ang;
        const P = [];
        P.push({ g: C.K.box(3.4, .3, .55, 0, H - .3, 1.08), c: '#e9e3d8' }, { g: C.K.box(3.4, .3, .55, 0, H - .3, -1.08), c: '#e9e3d8' });
        [-1.4, 0, 1.4].forEach(x => [1.3, -1.3].forEach(z => P.push({ g: C.K.box(.08, 1, .08, x, H, z), c: '#8d939c' })));
        P.push({ g: C.K.box(3.6, .08, 3, 0, H + 1, 0), c: '#f4f1ea' });
        P.push({ g: C.K.box(3.3, .14, 2.7, 0, H + 1.08, 0), c: '#5d6f86' });
        P.push({ g: C.K.box(.9, H - .3, .9, 1.1, 0, 1.75), c: '#e3ddd2' });
        P.push({ g: C.K.box(.92, .2, .92, 1.1, H - .5, 1.75), c: r.color });
        const sm = new T.Mesh(C.K.merge(P), C.Mat({ vertexColors: true })); sm.castShadow = true; sm.receiveShadow = true;
        st.add(sm, new T.Mesh(sm.geometry, outline));
        const band = new T.Mesh(new T.BoxGeometry(3.62, .14, 3.02), L.glow); band.position.y = H + .97; st.add(band);
        g.add(st);
        /* placa: distrito mais perto da ponta */
        let best = null, bd = 1e9;
        (r.ids || []).forEach(id => { const b = C.LAY[id]; if (!b) return; const dd = Math.hypot(C.wx(b.cx) - q.x, C.wz(b.cy) - q.z); if (dd < bd) { bd = dd; best = id; } });
        const name = best ? C.nameOf(best) : r.name;
        const spr = new T.Sprite(new T.SpriteMaterial({ map: roundel(r.code, r.color, name), depthTest: false, transparent: true, sizeAttenuation: false }));
        spr.scale.set(.095, .033, 1); spr.center.set(.175, .5); spr.position.set(q.x, H + 2.2, q.z); spr.renderOrder = 9;
        spr.userData.station = { line: L, district: best }; C.labels.add(spr); M.pick.push(spr);
        L.stations.push({ x: q.x, z: q.z, district: best, spr });
      });
      /* trens: 1 por trecho, 2 se for longo, em sentidos opostos */
      const n = trk.len > 45 ? 2 : 1;
      for (let k = 0; k < n; k++) L.trains.push(makeTrain(L, trk, k / n));
      L.runs.push(trk);
    });
    ctx.scene.add(g);
    M.lines.push(L);
    return L;
  };

  function makeTrain(L, trk, phase) {
    const g = new T.Group(), cars = 4, len = 1.18, gap = .1;
    const winMat = new T.MeshBasicMaterial({ color: 0x2b3440, toneMapped: false });
    const head = new T.MeshBasicMaterial({ color: 0xfff2c0, toneMapped: false });
    for (let i = 0; i < cars; i++) {
      const first = i === 0, last = i === cars - 1;
      const geo = carGeo(len, first || last);
      if (last) geo.rotateY(Math.PI);
      const x = ((cars - 1) / 2 - i) * (len + gap);
      const body = new T.Mesh(geo, whiteCar); body.position.x = x; body.castShadow = true;
      const ol = new T.Mesh(geo, outline); ol.position.x = x;
      const stripe = new T.Mesh(new T.BoxGeometry(len * .98, .1, .8), L.glow); stripe.position.set(x, .14, 0);
      const win = new T.Mesh(new T.BoxGeometry(len * .78, .17, .79), winMat); win.position.set(x, .42, 0);
      g.add(body, ol, stripe, win);
    }
    const front = ((cars - 1) / 2) * (len + gap) + len / 2;
    [-.2, .2].forEach(z => { const h = new T.Mesh(new T.SphereGeometry(.06, 6, 4), head); h.position.set(front + .02, .2, z); g.add(h); });
    g.userData.train = true;
    ctx.scene.add(g);
    const tr = { g, trk, L, phase, winMat, dir: 1, s: phase * trk.len, wait: 0 };
    g.traverse(o => { if (o.isMesh) { o.userData.trainRef = tr; M.pick.push(o); } });
    return tr;
  }

  /* movimento: anda até a estação, espera, volta (acelera e freia) */
  M.update = function (t, dt, night) {
    M.night = night;
    M.lines.forEach(L => {
      const target = L === M.hover ? 1 : 0; L.hl += (target - L.hl) * Math.min(1, dt * 8);
      const b = L.glow.userData.base;
      L.glow.color.copy(b).multiplyScalar((night ? 1.35 : .95) + L.hl * (night ? 1.4 : .6));
      L.trains.forEach(tr => {
        const len = tr.trk.len, margin = 1.8, span = len - 2 * margin;
        if (tr.wait > 0) { tr.wait -= dt; }
        else {
          tr.u = (tr.u == null ? tr.phase : tr.u) + dt * 5.5 / Math.max(8, span);
          if (tr.u >= 1) { tr.u = 0; tr.dir *= -1; tr.wait = 2.2; }
        }
        const u = tr.u || 0, e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const s = margin + (tr.dir > 0 ? e : 1 - e) * span;
        const q = C.along(tr.trk, s);
        tr.g.position.set(q.x, H + .02, q.z);
        tr.g.rotation.y = Math.atan2(-q.dz, q.dx) + (tr.dir > 0 ? 0 : Math.PI);
        tr.winMat.color.set(night ? 0xffd98a : 0x2b3440);
        tr.pos = tr.g.position; tr.heading = tr.g.rotation.y;
      });
    });
  };

  /* o que está sob o raio: {line}, {train}, {station} ou null */
  M.hit = function (ray) {
    const hits = ray.intersectObjects(M.pick, false);
    if (!hits.length) return null;
    const o = hits[0].object;
    if (o.userData.trainRef) return { kind: 'train', train: o.userData.trainRef, line: o.userData.trainRef.L };
    if (o.userData.station) return { kind: 'station', line: o.userData.station.line, district: o.userData.station.district };
    if (o.userData.line) return { kind: 'line', line: o.userData.line };
    return null;
  };
  M.setHover = function (L) { M.hover = L || null; };
  return M;
}
