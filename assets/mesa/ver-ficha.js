/* ==========================================================
   PERSONA // PHOBIA — ver-ficha.js
   O mestre abre a ficha de um jogador da mesa: ?verficha=<id>
   Roda no <head>, ANTES de tudo, para trocar o armazenamento por
   um de mentira: a ficha aberta aqui nunca encosta nas fichas
   salvas neste navegador, e nada do que se mexe volta ao jogador.
   ========================================================== */
(function () {
  'use strict';
  var id = new URLSearchParams(location.search).get('verficha');
  if (!/^[0-9a-f-]{36}$/.test(id || '')) return;
  var mesa = null, theme = null;
  try { mesa = JSON.parse(localStorage.getItem('phobia-mesa-v1') || 'null'); } catch (e) {}
  var mem = {}, fake = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; }, clear: function () { mem = {}; }, key: function (i) { return Object.keys(mem)[i] || null; }, get length() { return Object.keys(mem).length; }
  };
  Object.defineProperty(window, 'localStorage', { value: fake, configurable: false });
  var P = IDBFactory.prototype, open = P.open, del = P.deleteDatabase, pre = 'verficha-';
  P.open = function (n, v) { return v === undefined ? open.call(this, pre + n) : open.call(this, pre + n, v); };
  P.deleteDatabase = function (n) { return del.call(this, pre + n); };
  if (window.localStorage !== fake) { document.documentElement.innerHTML = ''; throw new Error('Não deu para isolar a ficha.'); }
  try { indexedDB.deleteDatabase('PersonaPhobiaLargeSave'); } catch (e) {}
  window.PHOBIA_VER_FICHA = { id: id, mesa: mesa };
})();
