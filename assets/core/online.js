/* ==========================================================
   PERSONA // PHOBIA — online.js
   Liga/desliga tudo que é online na campanha
   (Phobia Messenger, Rewind, Portal do Narrador).

   Desde 30/12/2026 isso roda no phobia-api (Vercel + Neon),
   não mais no Supabase: ver server/phobia-api/LEIA.md.
   O Neon não pausa por falta de uso.
   Para desligar tudo de novo: troque true por false aqui
   e aumente o ?v= de online.js no index.html, gm.html e
   rewind/index.html.
   ========================================================== */
window.PHOBIA_ONLINE = true;
window.PHOBIA_OFFLINE_MSG = 'Os serviços online da campanha estão em pausa até a mesa começar.';
