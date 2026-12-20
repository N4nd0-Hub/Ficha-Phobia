/* ==========================================================
   PERSONA // PHOBIA — map-3d-life.js  (módulo ES)
   Vida no Tokyo 3D:
   • multidões nos pontos famosos (o cruzamento de Shibuya atravessa
     em X quando o sinal abre, Nakamise, Takeshita, Akihabara…);
   • pássaros em bando, um avião de passagem e um dirigível com
     telão (anos 2000) dando voltas;
   • à noite: holofotes varrendo o céu em Roppongi e Shinjuku.
   ========================================================== */

let T;

export function createLife(ctx) {
  T = ctx.THREE;
  const L = { update: () => {} }, scene = ctx.scene, rnd = ctx.K.rng(4242);
  const at = id => { const b = ctx.LAY[id]; return b ? { x: ctx.wx(b.cx), z: ctx.wz(b.cy), rx: b.w / 20 * .8, rz: b.h / 20 * .8 } : null; };

  /* ---------- multidões ---------- */
  /* trilhas: [distrito, ax, az, bx, bz, pessoas] em coordenadas locais ao centro */
  const LANES = [
    ['shibuya', -2, -1.3, 1.2, -1.3, 10], ['shibuya', -2, 1.3, 1.2, 1.3, 10], ['shibuya', -1.75, -1.4, -1.75, 1.4, 8], ['shibuya', .95, -1.4, .95, 1.4, 8],
    ['shibuya', -1.9, -1.5, 1.1, 1.5, 12, 'x'], ['shibuya', 1.1, -1.5, -1.9, 1.5, 12, 'x'],
    ['asakusa', -1, 3.6, -1, -2.2, 26], ['harajuku', 1.2, -.6, 5, -.6, 18], ['akihabara', -5, .3, 5, .3, 22],
    ['ginza', -4, 0, 4, 0, 16], ['ginza', 0, -3, 0, 3, 12], ['shinjuku', 1, .4, 6, .4, 18], ['ikebukuro', -3, .8, 3, .8, 14],
    ['roppongi', -5, .2, 5, .2, 14], ['odaiba', -5, 4.6, 3, 4.6, 14], ['nakano', .6, 1.9, .6, -2.4, 14], ['kichijoji', -3, -1.5, 1, -1.5, 10], ['meguro', -4, -1.2, 4, -1.2, 10]
  ];
  const people = [];
  LANES.forEach(l => {
    const c = at(l[0]); if (!c) return;
    for (let i = 0; i < l[5]; i++) people.push({
      ax: c.x + l[1], az: c.z + l[2], bx: c.x + l[3], bz: c.z + l[4], u: rnd(), v: (.05 + rnd() * .06) * (rnd() < .5 ? 1 : -1),
      side: (rnd() - .5) * .5, scramble: l[6] === 'x' || l[0] === 'shibuya'
    });
  });
  const pg = new T.CapsuleGeometry(.07, .16, 2, 6); pg.translate(0, .19 + .35, 0);
  const pm = new T.InstancedMesh(pg, ctx.Mat({ color: 0xffffff }), people.length);
  const pal = ['#2d2833', '#ef2b97', '#ffffff', '#58d9ff', '#ffd21f', '#e8402f', '#3a5a9a', '#f4ead8', '#7ed957'];
  people.forEach((p, i) => pm.setColorAt(i, new T.Color(pal[Math.floor(rnd() * pal.length)])));
  pm.castShadow = true; scene.add(pm);
  const o = new T.Object3D();

  /* ---------- pássaros ---------- */
  const birds = [];
  const bg = new T.BufferGeometry();
  bg.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, -.35, 0, .25, -.12, 0, 0, 0, 0, 0, -.12, 0, 0, -.35, 0, -.25], 3));
  bg.computeVertexNormals();
  const bm = new T.InstancedMesh(bg, new T.MeshBasicMaterial({ color: 0x2a2730, side: T.DoubleSide }), 36);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 12; i++) birds.push({ f, cx: -40 + f * 45, cz: -20 + f * 18, r: 14 + f * 4, a: rnd() * 6.28, off: [(rnd() - .5) * 3, (rnd() - .5) * 1.2, (rnd() - .5) * 3], v: .18 + f * .03 });
  scene.add(bm);

  /* ---------- dirigível com telão ---------- */
  const blimp = new T.Group();
  const hull = new T.Mesh(new T.SphereGeometry(1, 24, 12), ctx.Mat({ color: 0xf4f1ea })); hull.scale.set(4.2, 1.3, 1.3);
  const fin = ctx.Mat({ color: 0xef2b97 });
  [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([y, z]) => { const f = new T.Mesh(new T.BoxGeometry(1, .08, .9), fin); f.position.set(-3.6, y * .7, z * .7); f.rotation.x = Math.atan2(y, z); blimp.add(f); });
  const gond = new T.Mesh(new T.BoxGeometry(1.2, .35, .45), ctx.Mat({ color: 0x3a3542 })); gond.position.y = -1.35;
  const screenMat = new T.MeshBasicMaterial({ color: 0xff2e88, toneMapped: false });
  const scr1 = new T.Mesh(new T.PlaneGeometry(3.2, 1), screenMat); scr1.position.set(0, 0, 1.33);
  const scr2 = scr1.clone(); scr2.position.z = -1.33; scr2.rotation.y = Math.PI;
  blimp.add(hull, gond, scr1, scr2, new T.Mesh(hull.geometry, ctx.outlineMaterial(.03)));
  blimp.children[blimp.children.length - 1].scale.copy(hull.scale);
  blimp.traverse(m => { if (m.isMesh) m.castShadow = true; });
  scene.add(blimp);

  /* ---------- avião de passagem (luzes piscando) ---------- */
  const plane = new T.Group();
  const pb = ctx.Mat({ color: 0xf4f4f4 });
  const body = new T.Mesh(new T.CylinderGeometry(.18, .12, 3, 8), pb); body.rotation.z = Math.PI / 2;
  const wing = new T.Mesh(new T.BoxGeometry(.6, .05, 3.2), pb), tail = new T.Mesh(new T.BoxGeometry(.4, .6, .05), pb); tail.position.set(-1.3, .3, 0);
  const red = new T.Mesh(new T.SphereGeometry(.07, 6, 4), new T.MeshBasicMaterial({ color: 0xff2020, toneMapped: false })); red.position.set(0, 0, 1.6);
  const green = red.clone(); green.material = new T.MeshBasicMaterial({ color: 0x20ff60, toneMapped: false }); green.position.z = -1.6;
  plane.add(body, wing, tail, red, green); scene.add(plane);
  const planeState = { t: 0, from: new T.Vector3(), to: new T.Vector3(), dur: 40 };
  function newFlight() {
    const a = rnd() * 6.28; planeState.from.set(Math.cos(a) * 170, 42, Math.sin(a) * 120); planeState.to.set(-Math.cos(a) * 170, 46, -Math.sin(a + .4) * 120); planeState.t = 0;
  }
  newFlight();

  /* ---------- holofotes (à noite) ---------- */
  const beams = [];
  ['roppongi', 'shinjuku'].forEach((id, k) => {
    const c = at(id); if (!c) return;
    for (let j = 0; j < 2; j++) {
      const cone = new T.Mesh(new T.ConeGeometry(1.6, 34, 16, 1, true), new T.MeshBasicMaterial({ color: 0xbfd6ff, transparent: true, opacity: .12, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false }));
      cone.geometry.translate(0, -17, 0); cone.geometry.rotateX(Math.PI);
      const piv = new T.Group(); piv.position.set(c.x + (j ? 2 : -2), 1, c.z + (k ? -2 : 2)); piv.add(cone); scene.add(piv);
      beams.push({ piv, cone, ph: k * 2 + j * 1.7 });
    }
  });

  L.update = function (t, dt, night) {
    /* sinal do cruzamento: 9s fecha (pessoas nas calçadas), 9s abre (atravessam) */
    const walk = (t % 18) < 9;
    people.forEach((p, i) => {
      if (!p.scramble || walk) p.u += p.v * dt;
      if (p.u > 1) { p.u = 1; p.v *= -1; } if (p.u < 0) { p.u = 0; p.v *= -1; }
      const x = p.ax + (p.bx - p.ax) * p.u, z = p.az + (p.bz - p.az) * p.u, dx = p.bx - p.ax, dz = p.bz - p.az, l = Math.hypot(dx, dz) || 1;
      o.position.set(x - dz / l * p.side, Math.abs(Math.sin(t * 9 + i)) * .03, z + dx / l * p.side);
      o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); pm.setMatrixAt(i, o.matrix);
    });
    pm.instanceMatrix.needsUpdate = true;
    birds.forEach((b, i) => {
      b.a += b.v * dt;
      const flap = Math.sin(t * 10 + i) * .5;
      o.position.set(b.cx + Math.cos(b.a) * b.r + b.off[0], 14 + b.f * 3 + b.off[1] + Math.sin(t + i) * .3, b.cz + Math.sin(b.a) * b.r * .7 + b.off[2]);
      o.rotation.set(flap, -b.a - Math.PI / 2, 0); o.scale.setScalar(1); o.updateMatrix(); bm.setMatrixAt(i, o.matrix);
    });
    bm.instanceMatrix.needsUpdate = true;
    const ba = t * .025;
    blimp.position.set(Math.cos(ba) * 55, 20 + Math.sin(t * .3) * .6, Math.sin(ba) * 30 - 5); blimp.rotation.y = -ba - Math.PI / 2;
    screenMat.color.setHSL((t * .03) % 1, .85, night ? .6 : .5);
    planeState.t += dt / planeState.dur; if (planeState.t >= 1) newFlight();
    plane.position.lerpVectors(planeState.from, planeState.to, planeState.t);
    plane.rotation.y = Math.atan2(-(planeState.to.z - planeState.from.z), planeState.to.x - planeState.from.x);
    const blink = (t % 1.2) < .12; red.visible = green.visible = blink || !night;
    beams.forEach(b => {
      b.piv.visible = !!night;
      b.piv.rotation.set(.35 + Math.sin(t * .4 + b.ph) * .25, t * .3 + b.ph, Math.cos(t * .35 + b.ph) * .2);
    });
  };
  return L;
}
