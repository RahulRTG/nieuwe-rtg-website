/* EEN KOOP IN DE WINKEL VAN DE FOUNDATION WAARVAN HET ANTWOORD OP DE BETALING WEGVIEL
   (nalezen van 31 december 2026). De echte opbouw, met een nagemaakte RTG Pay die net als de
   echte per sleutel een keer boekt.

   Draai los: node --test test/lusgeld-stichtingswinkel.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const klok = require('../server/lib/klok');

function wereld() {
  const h = { mis: null, saldo: 0, bon: {}, post: [], terugMis: false }, db = { data: {} };
  const pay = {
    ontvangstPartner: a => (!h.stil && h.bon[a.idem] === a.centen ? { ok: true } : null),
    partnerIn: async a => { if (h.mis === 'nee') return { status: 402, error: 'Te weinig saldo.' };
      if (h.bon[a.idem] === undefined) { h.bon[a.idem] = a.centen; h.saldo -= a.centen; } else if (h.bon[a.idem] !== a.centen) return { status: 409, error: 'Al gebruikt.' };
      if (h.mis === 'weg') throw new Error('weg'); return { ok: true, kosten: 0 }; },
    terugZaak: async a => { if (h.terugMis) return { status: 402, error: 'De stichting heeft te weinig saldo.' };
      if (!h.bon[a.idem]) { h.bon[a.idem] = 1; h.saldo += a.centen; } return { ok: true, terugCenten: a.centen }; } };
  const rtfos = require('../server/kern/rtfos')({ db, save() {}, crypto: require('crypto'), boardroomWie: () => null, magBoardroom: () => false, pay, meldLid: (k, n) => h.post.push(n.body) }).rtfos;
  rtfos.gift.standZet({ ontvanger: { soort: 'wallet', code: 'W' } }, 'toets');
  const zet = extra => rtfos.winkel.artikelZet({ naam: 'Tas', euro: 10, voorraad: 1, ...extra }, 'toets').artikel;
  const art = zet({}), W = rtfos.winkel;
  return Object.assign(h, { rtfos, W, zet: extra => zet({ id: art.id, ...extra }), voorraad: () => W.etalage(true).artikelen[0].voorraad, mijn: () => W.mijn('VOS').bestellingen,
    koop: (idem = 'a') => W.koop({ codenaam: 'VOS', key: 'k', artikelId: art.id, aantal: 1, idem }),
    kwijt: async () => { h.mis = 'weg'; h.stil = true; const r = await h.koop().catch(() => ({ status: 500, error: '' })); h.mis = null; h.stil = false; return r; } });
}
const later = async (min, werk) => { const was = klok.nu; klok.nu = () => was() + min * 60000; try { return await werk(); } finally { klok.nu = was; } };

test('betaald en het antwoord weg: de koper ziet dat het niet zeker is en krijgt vanzelf zijn bestelling, een keer', async () => {
  const h = wereld(), r = await h.kwijt(); assert.equal(r.status, 503); assert.doesNotMatch(r.error, /niets/);
  assert.deepEqual(h.mijn().map(x => x.stand), ['onzeker']); assert.equal(h.W.bestellingen().bestellingen.length, 0, 'het kantoor legt nog niets klaar');
  assert.equal(h.W.uitvoer('VOS').length, 1);
  h.stil = true; await later(5, h.W.naloop.ronde); assert.equal(h.mijn()[0].stand, 'onzeker'); h.stil = false;
  await h.W.naloop.ronde(); assert.equal(h.mijn()[0].stand, 'onzeker', 'binnen twee minuten is hij er misschien zelf nog mee bezig');
  await later(5, h.W.naloop.ronde); await later(6, h.W.naloop.ronde);
  assert.deepEqual([h.mijn().map(x => x.stand), h.voorraad(), h.saldo], [['klaar'], 0, -1000]); assert.match(h.post.join(), /bevestigd/);
  assert.equal(h.W.naloop.nodig(), false);
});

test('nog een tik met dezelfde sleutel: dezelfde bestelling, ook na een andere prijs', async () => {
  const h = wereld(); await h.kwijt(); h.zet({ euro: 15 });
  const r = await h.koop(); assert.deepEqual([r.ok, r.bestelling.euro], [true, 10]); assert.equal((await h.koop()).herhaald, true);
  assert.deepEqual([h.mijn().length, h.saldo], [1, -1000]);
});

test('het artikel is intussen op: het geld gaat een keer terug, ook als de stichting eerst te weinig had', async () => {
  const h = wereld(); await h.kwijt(); h.zet({ voorraad: 0 }); h.terugMis = true; await later(5, h.W.naloop.ronde); assert.equal(h.saldo, -1000);
  h.terugMis = false; await later(6, h.W.naloop.ronde); await later(7, h.W.naloop.ronde);
  assert.deepEqual([h.saldo, h.voorraad(), h.mijn()[0].stand], [0, 0, 'geannuleerd']); assert.match(h.post.join(), /terug op je RTG-saldo/);
});

test('de koper wist zijn account: het geld is eerst terug, en er blijft geen poging van hem staan', async () => {
  const h = wereld(); await h.kwijt(); await h.W.naloop.vertrek('VOS'); assert.deepEqual([h.saldo, h.voorraad()], [0, 1]);
  const open = wereld(); await open.kwijt(); assert.deepEqual(open.W.naloop.onzeker('VOS'), []); open.stil = true; assert.equal(open.W.naloop.onzeker('VOS').length, 1); await open.W.naloop.vertrek('VOS'); open.W.vergeet('VOS'); assert.equal(open.W.naloop.nodig(), false);
});

test('RTG Pay zegt nee: er blijft niets openstaan', async () => {
  const h = wereld(); h.mis = 'nee'; assert.equal((await h.koop()).status, 402); assert.deepEqual(h.mijn(), []);
});
