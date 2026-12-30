/* De autoritatieve requestcommit, los van de responspoort in
   ./postgres-verzoeken.js (die op de modulegrens zat).

   Er valt iets te committen als het verzoek een collectie wijzigde (save()) OF
   als een deelnemer werk heeft -- een accountmutatie roept geen save() aan, en
   zonder deze tweede helft zou een registratie een 2xx krijgen terwijl de
   nieuwe gebruiker nooit PostgreSQL haalde. */
'use strict';

const context = require('./verzoekcontext');
const { foutAntwoord } = require('./opslagfout');
const { voorrang } = require('./herkans');
const volgorde = require('./volgorde');
const GEEN_STORING = new Set(['PG_REQUEST_CONFLICT', 'PG_AUDIT_KETEN_GEBROKEN']);

module.exports = function maakVerzoekCommit({ motor, slot, state, gezond, reden, ongezond }) {
  function teCommitten(ctx) {
    return !!ctx.opslaan || context.deelnemersMetWerk(ctx).length > 0;
  }

  async function commit(ctx) {
    await voorrang(ctx);
    if (!gezond()) throw Object.assign(new Error(reden() || 'PostgreSQL is niet schrijfgezond.'), { code: 'PG_ONGEZOND' });
    const p = motor();
    if (!p || typeof p.commitVerzoek !== 'function')
      throw Object.assign(new Error('PostgreSQL-requestcommit ontbreekt.'), { code: 'PG_GEEN_COMMIT' });
    const lees = () => {
      const w = context.wijzigingen(ctx);
      // een wissing mag landen naast wat een ander intussen in dezelfde lijst schreef (../pg/verzoekmerge-wissing.js)
      if (ctx.wissing) for (const x of w) x.wissing = ctx.wissing;
      return w;
    };
    ctx.legtVast = true;   // een stap die nu nog komt, gaat niet meer mee (./metverzoek.js)
    let w = lees();
    const d = context.deelnemersMetWerk(ctx), vroeg = ctx.vroeg;
    if (!w.length && !d.length) return { geschreven: 0 };
    const lezingen = require('./verzoeklezingen').lijst(ctx);
    try {
      return await slot(async () => {
        /* Liep er nog een vroege commit van dit verzoek (niet afgewacht), dan nam die eigen werk mee
           (./verzoekwijziging.js) en is dit er minder. En staat het verzoek vast, dan geldt dat meteen:
           een vroege commit die hierna aan de beurt is, biedt het niet nog een keer aan. */
        if (ctx.vroeg !== vroeg) w = lees();
        /* Een nieuwe ronde die intussen is ingehaald, legt niets meer vast (./volgorde.js). Hier, binnen het
           slot: het latere verzoek meldt zich op dezelfde plek, dus er zit niets tussen. */
        if (volgorde.rondeIngehaald(ctx, w)) throw volgorde.botsing();
        const uit = await p.commitVerzoek(state.getRuweData(), w, d, lezingen);
        ctx.verzoekGecommit = true;
        volgorde.legdeVast(ctx, w, d.length > 0);
        return uit;
      });
    }
    catch (e) {
      /* Een conflict en een gebroken auditspoor gaan over DIT verzoek en zijn
         geen opslagstoring: de schrijfpoort voor iedereen dichtzetten zou van een
         vervalsing in een journaal een volledige storing maken. */
      if (!e || !GEEN_STORING.has(e.code)) ongezond(e, 'requestcommit');
      throw e;
    }
  }

  /* NA EEN BOTSING EERST BIJLEZEN, DAN PAS ANTWOORDEN. Het antwoord zegt "laad
     opnieuw en probeer nogmaals", maar de stand van de winnaar kwam pas met
     LISTEN of de poll binnen. Een herhaling die eerder aankwam, werd op dezelfde
     oude stand beoordeeld en botste opnieuw, ook met haar eigen herhaalsleutel
     (test/directpay-workers.pg.test.js). Zelfde inlees als LISTEN en de poll,
     buiten de requestcontext. Mislukt hij, dan blijft het antwoord de botsing;
     een opslagstoring melden de poll en de volgende commit zelf. */
  async function leesBij(e) {
    const p = e && e.code === 'PG_REQUEST_CONFLICT' && motor();
    if (!p || typeof p.haalNieuwer !== 'function') return;
    try { await slot(() => context.zonder(() => p.haalNieuwer(state.getRuweData(), state.getExternCb()))); }
    catch (x) { console.warn('[opslagpoort] bijlezen na een botsing mislukt:', x && x.message); }
  }
  async function fout(...a) { await leesBij(a[a.length - 1]); return foutAntwoord(...a); }

  return { teCommitten, commit, leesBij, fout };
};
