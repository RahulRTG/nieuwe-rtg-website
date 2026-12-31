/* RTG Mall, deelbestand "winkelorders": DE HELE LUS VAN EEN MALL-BESTELLING.

   Een boerderijproduct of een artikel van het eigen merk bleef na bestellen voor
   altijd op "nieuw" staan: de verkoper hoorde niets en de koper kon er niets mee.
   Hier staat de lus, op dezelfde lijst (winkelBestellingen):

     wacht-op-betaling -> nieuw -> aanvaard -> klaar -> afgerond
     en eruit: geannuleerd (de koper, zolang het niet klaarstaat), geweigerd (de
     verkoper, met reden) en vervallen (niemand reageerde).

   GEEN NAAM EN GEEN E-MAIL. De bestelling draagt de lidsleutel en de codenaam.
   De koper hoort elke stap als opgeslagen melding, dus niemand hoeft te bellen.

   VOORAF BETAALD VIA RTG PAY (./winkelbetaling.js). De verkoper ziet een bestelling
   pas als zij betaald is. Een stap die geld teruggeeft doet eerst het geld en dan
   de stand. Bestellingen van voor 30 december 2026 dragen geen betaling: die werden
   bij de verkoper afgerekend, en dan is `betaald` onbekend en nooit "nee". */
'use strict';
const huisklok = require('../../lib/klok').nu;
const { OPEN, DOOD } = require('./winkelbetaling');
const { blijvend } = require('../../db/blijvend');

const EIND = ['afgerond', 'geweigerd', 'geannuleerd', 'vervallen'];
const LABEL = { 'wacht-op-betaling': 'Nog niet betaald', nieuw: 'Wacht op de verkoper', aanvaard: 'Aangenomen', klaar: 'Staat klaar',
  afgerond: 'Afgerond', geweigerd: 'Niet geleverd', geannuleerd: 'Geannuleerd', vervallen: 'Vervallen' };
const STAPPEN = { __proto__: null,
  aanvaard: { van: ['nieuw'], naar: 'aanvaard' },
  klaar: { van: ['aanvaard'], naar: 'klaar' },
  afrond: { van: ['klaar'], naar: 'afgerond' },
  // ook na het aannemen: mislukte oogst, of een bestelling die niemand ophaalt
  weiger: { van: ['nieuw', 'aanvaard', 'klaar'], naar: 'geweigerd', reden: true }
};

module.exports = (ctx) => {
  const { db, save, crypto } = ctx;
  const eigenC = require('../eigencollectie')({ db, domein: 'kern/mall/winkelorders', bezit: { winkelBestellingen: 'lijst' } });
  const rijen = () => eigenC.kijk('winkelBestellingen').filter(Boolean);
  const schoon = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
  const op = () => new Date(huisklok()).toISOString();
  const vind = id => rijen().find(x => x.id === String(id || ''));
  const loopt = o => !EIND.includes(o.status);
  const wat = o => o.aantal + '× ' + o.productNaam;

  const aanKoper = (o, body) => { if (o.customerKey && ctx.notify) ctx.notify(o.customerKey,
    { icon: 'store', title: o.leverancierNaam || 'RTG Maison', body, scope: 'orders' }); };
  const aanVerkoper = (o, title, body) => { if (o.leverancier && ctx.notifySupplier) ctx.notifySupplier(o.leverancier, { icon: 'store', title, body });
    if (!o.leverancier && ctx.seinKantoor) ctx.seinKantoor(); };

  const { koperBeeld, verkoperBeeld, antwoord } = require('./winkelbeeld')({ LABEL, STAPPEN, OPEN });

  const betaling = require('./winkelbetaling')({ payVan: ctx.payVan, facturatieVan: ctx.facturatieVan, op, save, vind,
    // zij lag al vast (./winkelplaatsen.js), dus dit blijft ook staan als het antwoord een weigering is
    laatVallen: ({ id }) => blijvend(() => { const l = eigenC.bak('winkelBestellingen'), i = l.findIndex(x => x && x.id === id);
      if (i >= 0) { voorraadTerug(l[i]); l.splice(i, 1); save(); } }),
    betaald: o => { zet(o, 'nieuw'); save();
      aanVerkoper(o, 'Nieuwe bestelling uit de Mall', o.codenaam + ' bestelde ' + wat(o) + (o.betaling ? ' en heeft betaald' : '') + '. Neem haar aan of weiger haar.'); } });
  const { euro } = betaling;
  /* Loopt er voor deze bestelling al een stap die geld beweegt, dan wacht een andere
     stap daarop; dezelfde stap nog eens is een dubbele tik en komt op hetzelfde uit. */
  const bezig = new Map();
  async function metGeldTerug(o, actie) {
    if (bezig.has(o.id) && bezig.get(o.id) !== actie) return { status: 409, bezig: true, error: 'Deze bestelling wordt net verwerkt. Probeer het zo nog eens.' };
    bezig.set(o.id, actie);
    try { return await betaling.geldTerug(o); } finally { bezig.delete(o.id); }
  }
  const terugZin = r => (r.centen ? ' ' + euro(r.centen) + ' staat weer op uw RTG Pay.' : '');

  function voorraadTerug(o) {
    const p = o.leverancier ? ((ctx.boerVan(o.leverancier) || {}).boerderij || {}).producten : null, x = (p || []).find(y => y.id === o.product);
    if (x) x.voorraad = (x.voorraad || 0) + o.aantal;
  }
  function zet(o, status, reden) {
    o.status = status; if (reden) o.reden = reden;
    o.verloop = (o.verloop || []).concat({ status, at: op() });
    /* Wat niet geleverd wordt, ligt weer in de schappen. Een keer: na een
       eindstatus komt niemand hier nog langs. */
    if (DOOD.includes(status)) voorraadTerug(o);
  }

  async function koperAnnuleert(key, id) {
    let o = vind(id);
    if (!o || o.customerKey !== key) return { status: 404, error: 'Deze bestelling is er niet.' };
    const nee = () => (['nieuw', 'aanvaard', OPEN].includes(o.status) ? null
      : { status: 409, error: o.status === 'klaar' ? 'Uw bestelling staat al klaar; annuleren kan niet meer.' : 'Deze bestelling loopt niet meer.' });
    if (o.status === 'geannuleerd') return { ok: true, herhaald: true, bestelling: koperBeeld(o) };
    if (nee()) return nee();
    const gezien = o.status !== OPEN, terug = await metGeldTerug(o, 'annuleer');
    // de verkoper zag een onbetaalde bestelling nooit: zij stopt altijd, en de uurronde maakt het geld af
    if (terug.error && (gezien || terug.bezig)) return terug;
    o = vind(id);
    if (o.status === 'geannuleerd') return { ok: true, herhaald: true, bestelling: koperBeeld(o) };
    zet(o, 'geannuleerd'); save();
    if (gezien) aanVerkoper(o, 'Bestelling geannuleerd', o.codenaam + ' annuleerde ' + wat(o) + '.' + (terug.centen ? ' Het geld is terugbetaald.' : '') + (o.leverancier ? ' De voorraad is weer vrij.' : ''));
    return { ok: true, terugCenten: terug.centen || 0, bestelling: koperBeeld(o), ...(o.poging || terug.error ? { let: koperBeeld(o).afrekenen } : {}) };
  }

  /* `code` is de zaak van de leverancierssessie, of null voor het kantoor (eigen merk). */
  async function verkoperStap(code, id, actie, reden) {
    let o = vind(id);
    // een onbetaalde bestelling bestaat voor de verkoper nog niet
    if (!o || (o.leverancier || null) !== (code || null) || o.status === OPEN) return { status: 404, error: 'Deze bestelling is er niet.' };
    const s = STAPPEN[String(actie || '')];
    if (!s) return { status: 400, error: 'Deze stap bestaat niet.' };
    if (o.status === s.naar) return { ok: true, herhaald: true, bestelling: verkoperBeeld(o) };
    if (!s.van.includes(o.status)) return { status: 409, error: 'Deze bestelling staat op "' + (LABEL[o.status] || o.status) + '".' };
    const waarom = schoon(reden, 200);
    if (s.reden && waarom.length < 3) return { status: 400, error: 'Schrijf kort waarom; de koper leest dit.' };
    let terug = { centen: 0 };
    if (s.reden) {
      terug = await metGeldTerug(o, 'weiger');
      if (terug.error) return terug;
      o = vind(id);
      if (o.status === s.naar) return { ok: true, herhaald: true, bestelling: verkoperBeeld(o) };
    } else if (bezig.has(o.id)) return { status: 409, error: 'De koper annuleert deze bestelling net.' };
    zet(o, s.naar, waarom || null); save();
    const factuur = s.naar === 'afgerond' ? await betaling.boekFactuur(o) : null;
    aanKoper(o, { aanvaard: 'Uw bestelling ' + wat(o) + ' is aangenomen. U hoort het als zij klaarstaat.',
      klaar: 'Uw bestelling ' + wat(o) + ' staat klaar.' + (o.betaling ? '' : ' Afrekenen doet u bij de verkoper.'),
      afgerond: 'Uw bestelling ' + wat(o) + ' is afgerond.',
      geweigerd: 'Uw bestelling ' + wat(o) + ' gaat niet door: ' + waarom + (/[.!?]$/.test(waarom) ? '' : '.') + terugZin(terug) }[s.naar]);
    return { ok: true, bestelling: verkoperBeeld(o), ...(terug.zelfRegelen && o.betaling ? { let: 'Dit account bestaat niet meer. Er is niets teruggeboekt; regel de terugbetaling zelf.' } : {}),
      ...(factuur ? { factuurOpen: factuur.factuurOpen } : {}) };
  }

  function voorVerkoper(code) {
    const alle = rijen().filter(o => (o.leverancier || null) === (code || null) && o.status !== OPEN);
    return { ok: true, open: alle.filter(loopt).map(verkoperBeeld), klaar: alle.filter(o => !loopt(o)).slice(0, 20).map(verkoperBeeld) };
  }

  // het geld van een retour is terug (../commerce/retourlus.js); een keer per bestelling
  function retourBetaald(ref, centen) {
    const o = vind(ref); if (!o || !o.betaling || o.retour) return false;
    o.retour = { centen, op: op() }; save(); return true;
  }
  const viaRtgPay = ref => !!(vind(ref) || {}).betaling;

  const deel = { ...ctx, eigenC, rijen, vind, schoon, op, loopt, wat, zet, save, betaling, metGeldTerug, terugZin, aanKoper, aanVerkoper, antwoord, koperBeeld, OPEN };
  const { plaats, koperBetaalt } = require('./winkelplaatsen')(deel);
  const { verloopBestellingen, vertrek, REACTIE_DAGEN } = require('./winkelverloop')({ ...deel, koperAnnuleert });
  const vanKoper = key => rijen().filter(o => o.customerKey === key).map(koperBeeld);
  ctx.winkelorders = { plaats, vanKoper };
  // betaalde bestellingen bij een verkoper als verkoop, voor de commissierekening
  const verkopenVan = code => require('./verkoopvorm').mallverkopen(rijen(), code);
  return { winkelOrders: { verkopenVan, koperAnnuleert, koperBetaalt, verkoperStap, retourBetaald, viaRtgPay, voorVerkoper, verloop: verloopBestellingen, vertrek,
    vanKoper, REACTIE_DAGEN } };
};
