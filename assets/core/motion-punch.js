/* ==========================================================
   PERSONA // PHOBIA — motion-punch.js
   Animações com "soco" estilo Persona usando GSAP
   (assets/vendor/gsap, licença padrão gratuita da GSAP).

   • Dossiê do distrito entra inclinado, com o conteúdo em cascata.
   • Botões da navegação, do mapa e do seletor 2D/3D: hover com
     pulo e inclinação; clique com "esmagada" rápida.
   • Respeita prefers-reduced-motion (sem nada disso).
   O hud.js chama PhobiaPunch.dossier(el) quando existe.
   ========================================================== */
(function () {
  'use strict';
  var G = window.gsap;
  var reduced = function () { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };
  if (!G) return;

  /* dossiê: painel entra torto da direita, depois as partes em cascata */
  function dossier(el) {
    if (!el || reduced()) return false;
    G.killTweensOf(el);
    var kids = el.querySelectorAll('.atlas-photo, figure, h2, .jp, .atlas-tagline span, .atlas-copy, .atlas-open, .atlas-status, .atlas-place-link');
    G.killTweensOf(kids);
    var tl = G.timeline({ defaults: { overwrite: 'auto' } });
    tl.fromTo(el, { xPercent: 22, skewX: -10, rotation: 2.5, opacity: 0, transformOrigin: '100% 50%' },
      { xPercent: 0, skewX: 0, rotation: 0, opacity: 1, duration: .5, ease: 'back.out(1.6)', clearProps: 'transform,opacity',
        onStart: function () { el.style.transition = 'none'; }, onComplete: function () { el.style.transition = ''; } });
    if (kids.length) tl.fromTo(kids, { x: 34, skewX: -12, opacity: 0 },
      { x: 0, skewX: 0, opacity: 1, duration: .32, ease: 'power3.out', stagger: .035, clearProps: 'transform,opacity' }, '-=.32');
    return true;
  }

  /* hover / clique com punch */
  var SEL = 'body.hud .topbar .global-tab, #mapPage .map-controls button, #districtDossierPanel .atlas-open, #districtDossierPanel .atlas-place-link';
  function over(e) {
    var b = e.target.closest && e.target.closest(SEL); if (!b || reduced() || b.contains(e.relatedTarget)) return;
    G.to(b, { y: -3, scale: 1.06, skewX: -6, duration: .22, ease: 'back.out(3)', overwrite: 'auto' });
  }
  function out(e) {
    var b = e.target.closest && e.target.closest(SEL); if (!b || b.contains(e.relatedTarget)) return;
    G.to(b, { y: 0, scale: 1, skewX: 0, duration: .25, ease: 'power2.out', overwrite: 'auto', clearProps: 'transform' });
  }
  function down(e) {
    var b = e.target.closest && e.target.closest(SEL); if (!b || reduced()) return;
    G.fromTo(b, { scale: .9, skewX: -10 }, { scale: b.matches(':hover') ? 1.06 : 1, skewX: b.matches(':hover') ? -6 : 0, duration: .35, ease: 'elastic.out(1.1,.45)', overwrite: 'auto' });
  }
  /* o hover CSS antigo dos tabs briga com o GSAP: desliga quando o GSAP está ativo */
  var st = document.createElement('style');
  st.textContent = 'body.hud.punch .topbar .global-tab:hover{transform:none}body.hud.punch .topbar .global-tab{transition:background .15s,color .15s}';
  document.head.appendChild(st);
  function init() {
    if (reduced()) return;
    document.body.classList.add('punch');
    document.addEventListener('mouseover', over, true);
    document.addEventListener('mouseout', out, true);
    document.addEventListener('pointerdown', down, true);
  }
  window.PhobiaPunch = { dossier: dossier };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
