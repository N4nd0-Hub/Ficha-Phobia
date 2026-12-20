/* ==========================================================
   PERSONA // PHOBIA — map-3d-traffic.js  (módulo ES)
   Veículos e barcos do Tokyo 3D (anos 2000):
   • carros de passeio, táxis (com o "andon" no teto), kei vans,
     ônibus verdes (estilo Toei) e caminhõezinhos;
   • 2 faixas por sentido, cada faixa com a sua velocidade (ninguém
     atravessa o carro da frente); faróis e lanternas acendem à noite;
   • rios: yakatabune (barco de madeira com lanternas vermelhas) e o
     barco-ônibus futurista do Sumida;
   • baía: balsas, um cargueiro com contêineres e barquinhos, com rastro.
   ========================================================== */

let T, K;

/* geometria com cor por vértice: o que é BRANCO recebe a cor da instância */
function carKit() {
  const b = K.box, cyl = K.cyl, W = '#ffffff', G = '#24303c', R = '#1b1a1e', L = '#fff4cf', TL = '#d8242c';
  const wheels = (len, w) => [-1, 1].flatMap(sx => [-1, 1].map(sz => {
    const g = cyl(.07, .07, .05, 8, 0, 0, 0); g.rotateX(Math.PI / 2); g.translate(sx * len * .32, .07, sz * (w / 2 - .01)); return { g, c: R };
  }));
  const lights = (len, w, y) => [
    { g: b(.02, .05, .08, len / 2, y, w * .3), c: L }, { g: b(.02, .05, .08, len / 2, y, -w * .3), c: L },
    { g: b(.02, .05, .07, -len / 2, y, w * .32), c: TL }, { g: b(.02, .05, .07, -len / 2, y, -w * .32), c: TL }];
  const sedan = [
    { g: b(.84, .15, .38, 0, .06, 0), c: W },
    { g: K.prism([[-.24, 0], [.2, 0], [.1, .14], [-.18, .14]], .34, 0, .21, 0), c: G },
    { g: b(.3, .02, .32, -.03, .35, 0), c: W },
    ...wheels(.84, .38), ...lights(.84, .38, .12)];
  const taxi = sedan.concat([{ g: b(.1, .07, .16, -.03, .37, 0), c: '#fff8e0' }]);
  const kei = [
    { g: b(.66, .36, .36, 0, .06, 0), c: W },
    { g: b(.02, .16, .3, .33, .22, 0), c: G }, { g: b(.4, .14, .37, -.05, .23, 0), c: G },
    ...wheels(.66, .36), ...lights(.66, .36, .12)];
  const bus = [
    { g: b(1.7, .4, .44, 0, .06, 0), c: W },
    { g: b(1.62, .14, .45, -.02, .28, 0), c: G }, { g: b(.02, .22, .38, .85, .2, 0), c: G },
    { g: b(1.71, .04, .45, 0, .18, 0), c: '#f3f1ea' },
    { g: b(.3, .06, .3, -.4, .46, 0), c: '#d9d6cf' },
    ...wheels(1.5, .44), ...lights(1.7, .44, .12)];
  const truck = [
    { g: b(.32, .32, .38, .42, .06, 0), c: W }, { g: b(.02, .14, .32, .58, .22, 0), c: G },
    { g: b(.78, .42, .42, -.18, .08, 0), c: '#eceae4' }, { g: b(.8, .03, .43, -.18, .2, 0), c: '#3a8fd6' },
    ...wheels(1.1, .4), ...lights(1.16, .4, .12)];
  return { sedan, taxi, kei, bus, truck };
}

export function createTraffic(ctx) {
  T = ctx.THREE; K = ctx.K;
  const scene = ctx.scene, Mat = ctx.Mat, rnd = K.rng(808), o = new T.Object3D();
  const R = { cars: [], update() {} };

  /* ---------- trânsito ---------- */
  const kit = carKit(), meta = { sedan: .84, taxi: .84, kei: .66, bus: 1.7, truck: 1.16 };
  const pick = () => { const r = rnd(); return r < .38 ? 'sedan' : r < .6 ? 'taxi' : r < .76 ? 'kei' : r < .88 ? 'truck' : 'bus'; };
  const colorFor = k => {
    if (k === 'taxi') return ['#ffd21f', '#2a2730', '#f4f2ea', '#3d9a5a', '#f08a24'][Math.floor(rnd() * 5)];
    if (k === 'bus') return rnd() < .7 ? '#47a35a' : '#2f6fd6';
    if (k === 'truck') return '#f4f2ea';
    return ['#ffffff', '#c9ccd2', '#2d2833', '#b3262e', '#2f6fd6', '#e8e2d2', '#5b6470'][Math.floor(rnd() * 7)];
  };
  ctx.roads.forEach(tr => {
    /* 4 faixas: [sentido, deslocamento lateral, velocidade da faixa] */
    [[1, .36, 3.4], [1, .86, 4.6], [-1, .36, 3.6], [-1, .86, 4.9]].forEach(([dir, off, v]) => {
      const n = Math.max(2, Math.round(tr.len / 11));
      for (let i = 0; i < n; i++) {
        const kind = pick(); if (kind === 'bus' && off > .5) continue;
        R.cars.push({ tr, kind, dir, off, v, d: (i + rnd() * .5) / n * tr.len, col: colorFor(kind) });
      }
    });
  });
  const meshes = {};
  Object.keys(kit).forEach(k => {
    const list = R.cars.filter(c => c.kind === k); if (!list.length) return;
    const m = new T.InstancedMesh(K.merge(kit[k]), Mat({ vertexColors: true }), list.length);
    const ol = new T.InstancedMesh(m.geometry, ctx.outlineMaterial(.018), list.length);
    list.forEach((c, i) => { c.mi = i; m.setColorAt(i, new T.Color(c.col)); });
    m.castShadow = true; scene.add(m, ol); meshes[k] = { m, ol };
  });
  /* faróis (à frente, amarelados) e lanternas (atrás, vermelhas) */
  const mkPts = (col, size) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(R.cars.length * 6), 3)); const p = new T.Points(g, new T.PointsMaterial({ color: col, size, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); scene.add(p); return p; };
  const head = mkPts(0xfff1c4, .34), tail = mkPts(0xff3030, .24);

  /* ---------- barcos ---------- */
  const boats = [];
  const wakeTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(26, 0); g.lineTo(38, 0); g.lineTo(64, 128); g.lineTo(0, 128); g.fill(); const t = new T.CanvasTexture(c); return t; })();
  const wakeMat = new T.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false });
  const wake = (len, w) => { const m = new T.Mesh(new T.PlaneGeometry(w, len), wakeMat); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 2; m.position.set(-len / 2, .06, 0); return m; };
  const lanternMats = [];
  function yakatabune() {
    const g = new T.Group(), b = K.box;
    const hull = K.merge([
      { g: K.prism([[-.85, .14], [.75, .14], [.95, .3], [.85, .32], [-.9, .3]], .5, 0, -.04, 0), c: '#5a3a28' },
      { g: b(1.5, .3, .44, -.08, .28, 0), c: '#f2ead8' },
      { g: b(1.44, .2, .45, -.08, .34, 0), c: '#3a2a22' },
      { g: K.gable(1.7, .62, .18, -.08, .58, 0), c: '#2a2730' }]);
    const hm = new T.Mesh(hull, Mat({ vertexColors: true })); hm.castShadow = true;
    g.add(hm, new T.Mesh(hull, ctx.outlineMaterial(.025)));
    const lm = new T.MeshBasicMaterial({ color: 0xe8402f, toneMapped: false }); lanternMats.push(lm);
    for (let i = 0; i < 6; i++) [-1, 1].forEach(s => { const l = new T.Mesh(new T.SphereGeometry(.045, 6, 4), lm); l.scale.y = 1.4; l.position.set(-.75 + i * .27, .52, s * .25); g.add(l); });
    g.add(wake(2.2, .7));
    return g;
  }
  function waterBus() {
    const g = new T.Group();
    const body = new T.Mesh(new T.CapsuleGeometry(.26, 1.3, 4, 12), Mat({ color: 0xd8dde3 })); body.rotation.z = Math.PI / 2; body.scale.set(.75, 1, 1.1); body.position.y = .2;
    const dome = new T.Mesh(new T.CapsuleGeometry(.2, .8, 4, 12), Mat({ color: 0x3f8fd8, transparent: true, opacity: .85 })); dome.rotation.z = Math.PI / 2; dome.position.set(.05, .34, 0); dome.scale.set(.7, 1, 1);
    const bo = new T.Mesh(body.geometry, ctx.outlineMaterial(.02)); bo.rotation.copy(body.rotation); bo.scale.copy(body.scale); bo.position.copy(body.position);
    body.castShadow = true; g.add(body, dome, bo);
    g.add(wake(2.4, .8));
    return g;
  }
  function ferry() {
    const b = K.box, geo = K.merge([
      { g: K.prism([[-1.3, 0], [1.1, 0], [1.45, .35], [-1.35, .35]], .8, 0, 0, 0), c: '#f4f2ec' },
      { g: b(2.7, .05, .82, 0, .22, 0), c: '#2f6fd6' },
      { g: b(1.7, .28, .66, -.2, .35, 0), c: '#ffffff' }, { g: b(1.66, .1, .67, -.2, .45, 0), c: '#24303c' },
      { g: b(1.1, .22, .56, -.35, .63, 0), c: '#ffffff' }, { g: b(1.06, .08, .57, -.35, .7, 0), c: '#24303c' },
      { g: K.cyl(.1, .12, .3, 8, -.75, .85, 0), c: '#e8402f' }]);
    const g = new T.Group(), m = new T.Mesh(geo, Mat({ vertexColors: true })); m.castShadow = true;
    g.add(m, new T.Mesh(geo, ctx.outlineMaterial(.03)), wake(4, 1.3)); return g;
  }
  function cargo() {
    const b = K.box, parts = [
      { g: K.prism([[-2.6, 0], [2.3, 0], [2.8, .45], [-2.7, .45]], 1.1, 0, -.15, 0), c: '#b3262e' },
      { g: b(5.3, .06, 1.12, 0, .28, 0), c: '#f4f2ec' },
      { g: b(.7, .9, .9, -2.1, .3, 0), c: '#f4f2ec' }, { g: b(.72, .1, .92, -2.1, 1.05, 0), c: '#24303c' }];
    const cc = ['#2f6fd6', '#e8a33a', '#3d9a5a', '#c9ccd2', '#d0453a', '#6a4fb3'];
    for (let x = 0; x < 6; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) parts.push({ g: b(.58, .24, .4, -1.35 + x * .6, .3 + y * .25, (z - .5) * .44), c: cc[(x * 3 + y * 2 + z) % cc.length] });
    const g = new T.Group(), m = new T.Mesh(K.merge(parts), Mat({ vertexColors: true })); m.castShadow = true;
    g.add(m, new T.Mesh(m.geometry, ctx.outlineMaterial(.03)), wake(6, 1.6)); return g;
  }
  function launch() {
    const geo = K.merge([{ g: K.prism([[-.5, 0], [.4, 0], [.6, .2], [-.52, .2]], .34, 0, 0, 0), c: '#ffffff' }, { g: K.box(.3, .16, .26, -.1, .2, 0), c: '#24303c' }]);
    const g = new T.Group(), m = new T.Mesh(geo, Mat({ vertexColors: true })); g.add(m, wake(1.6, .5)); return g;
  }
  ctx.rivers.forEach((trk, ri) => {
    for (let i = 0; i < 4; i++) {
      const g = i % 2 ? waterBus() : yakatabune(); scene.add(g);
      g.scale.setScalar(.65); /* sentido único por lado do canal, mesma velocidade: um barco nunca atravessa o outro */
      boats.push({ g, tr: trk, d: trk.len * (Math.floor(i / 2) + .5 * (i % 2) + .3 * ri) / 2, v: (i % 2 ? 1 : -1) * 1.2, side: .8 });
    }
  });
  /* baía: rotas em elipse longe da margem */
  [[ferry, 78, 46, 14, 7, .05], [ferry, 96, 62, 10, 6, -.06], [cargo, 112, 44, 22, 10, .025], [launch, 70, 58, 6, 4, .14], [launch, 88, 34, 8, 5, -.12]].forEach(([fn, cx, cz, rx, rz, v], i) => {
    const g = fn(); scene.add(g); boats.push({ g, bay: true, cx, cz, rx, rz, v, a: i * 1.3 });
  });

  R.update = function (t, dt, night) {
    /* cada faixa anda na mesma velocidade, então a distância entre os carros se mantém */
    const hp = head.geometry.attributes.position.array, tp = tail.geometry.attributes.position.array;
    R.cars.forEach((c, i) => {
      c.d += c.v * dt * c.dir; if (c.d > c.tr.len) c.d -= c.tr.len; if (c.d < 0) c.d += c.tr.len;
      const q = ctx.along(c.tr, c.d), x = q.x - q.dz * c.off * c.dir, z = q.z + q.dx * c.off * c.dir;
      const hd = Math.atan2(-q.dz, q.dx) + (c.dir > 0 ? 0 : Math.PI);
      o.position.set(x, q.y, z); o.rotation.set(0, hd, 0); o.updateMatrix();
      const M = meshes[c.kind]; M.m.setMatrixAt(c.mi, o.matrix); M.ol.setMatrixAt(c.mi, o.matrix);
      const hl = meta[c.kind] / 2 + .04, fx = q.dx * c.dir, fz = q.dz * c.dir;
      hp[i * 6] = x + fx * hl; hp[i * 6 + 1] = q.y + .14; hp[i * 6 + 2] = z + fz * hl;
      hp[i * 6 + 3] = x + fx * (hl + .25); hp[i * 6 + 4] = q.y + .06; hp[i * 6 + 5] = z + fz * (hl + .25);
      tp[i * 6] = x - fx * hl - fz * .1; tp[i * 6 + 1] = q.y + .14; tp[i * 6 + 2] = z - fz * hl + fx * .1;
      tp[i * 6 + 3] = x - fx * hl + fz * .1; tp[i * 6 + 4] = q.y + .14; tp[i * 6 + 5] = z - fz * hl - fx * .1;
    });
    Object.keys(meshes).forEach(k => { meshes[k].m.instanceMatrix.needsUpdate = true; meshes[k].ol.instanceMatrix.needsUpdate = true; });
    head.geometry.attributes.position.needsUpdate = tail.geometry.attributes.position.needsUpdate = true;
    head.material.opacity = night * .95; tail.material.opacity = night * .9;
    boats.forEach(b => {
      if (b.bay) {
        b.a += b.v * dt; const x = b.cx + Math.cos(b.a) * b.rx, z = b.cz + Math.sin(b.a) * b.rz;
        b.g.position.set(x, .04 + Math.sin(t * 1.3 + b.cx) * .02, z);
        b.g.rotation.set(Math.sin(t * .9 + b.cz) * .02, Math.atan2(-Math.cos(b.a) * b.rz * Math.sign(b.v), -Math.sin(b.a) * b.rx * Math.sign(b.v)), 0);
        return;
      }
      b.d += b.v * dt; if (b.d > b.tr.len) b.d -= b.tr.len; if (b.d < 0) b.d += b.tr.len;
      const q = ctx.along(b.tr, b.d), sg = b.v > 0 ? 1 : -1;
      b.g.position.set(q.x - q.dz * b.side * sg, .14 + Math.sin(t * 2 + b.d) * .012, q.z + q.dx * b.side * sg);
      b.g.rotation.y = Math.atan2(-q.dz, q.dx) + (sg > 0 ? 0 : Math.PI);
    });
    lanternMats.forEach(m => m.color.setRGB(.9 + night * .6, .25 + night * .2, .18));
  };
  return R;
}
