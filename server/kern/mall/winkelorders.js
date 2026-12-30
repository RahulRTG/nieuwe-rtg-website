/* RTG Mall, deelbestand "winkelorders": DE HELE LUS VAN EEN MALL-BESTELLING.

   Een boerderijproduct of een artikel van het eigen merk bleef na bestellen voor
   altijd op "nieuw" staan: de verkoper hoorde niets en de koper kon er niets mee.
   Hier staat de lus, op dezelfde lijst (winkelBestellingen):

     nieuw -> aanvaard -> klaar -> afgerond
     en eruit: geannuleerd (de koper, zolang het niet klaarstaat), geweigerd (de
     verkoper, met reden) en vervallen (niemand reageerde).

   GEEN NAAM EN GEEN E-MAIL. De bestelling draagt de lidsleutel en de codenaam.
   De koper hoort elke stap als opgeslagen melding, dus niemand hoeft te bellen.

   GEEN BETALING. Een boer en het eigen merk hebben op deze weg geen RTG Pay-deur;
   er wordt afgerekend bij de verkoper en dat staat er zo bij. `betaald` is
   daarom onbekend en nooit "nee". */
'use strict';
const huisklok = require('../../lib/klok').nu;

const EIND = ['afgerond', 'geweigerd', 'geannuleerd', 'vervallen'];
const LABEL = { nieuw: 'Wacht op de verkoper', aanvaard: 'Aangenomen', klaar: 'Staat klaar',
  afgerond: 'Afgerond', geweigerd: 'Niet geleverd', geannuleerd: 'Geannuleerd', vervallen: 'Vervallen' };
const STAPPEN = { __proto__: null,
  aanvaard: { van: ['nieuw'], naar: 'aanvaard' },
  klaar: { van: ['aanvaard'], naar: 'klaar' },
  afrond: { van: ['klaar'], naar: 'afgerond' },
  // ook na het aannemen: mislukte oogst, of een bestelling die niemand ophaalt
  weiger: { van: ['nieuw', 'aanvaard', 'klaar'], naar: 'geweigerd', reden: true }
};
const MAX_OPEN = 20;
const REACTIE_DAGEN = 14;
const DAG = 86400000;

module.exports = (ctx) => {
  const { db, save, crypto } = ctx;
  const eigenC = require('../eigencollectie')({ db, domein: 'kern/mall/winkelorders', bezit: { winkelBestellingen: 'lijst' } });
  const rijen = () => eigenC.kijk('winkelBestellingen').filter(Boolean);
  const schoon = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
  const op = () => new Date(huisklok()).toISOString();
  const loopt = o => !EIND.includes(o.status);
  const wat = o => o.aantal + '× ' + o.productNaam;

  const aanKoper = (o, body) => { if (o.customerKey && ctx.notify) ctx.notify(o.customerKey,
    { icon: 'store', title: o.leverancierNaam || 'RTG Maison', body, scope: 'orders' }); };
  const aanVerkoper = (o, title, body) => { if (o.leverancier && ctx.notifySupplier) ctx.notifySupplier(o.leverancier, { icon: 'store', title, body });
    if (!o.leverancier && ctx.seinKantoor) ctx.seinKantoor(); };

  function koperBeeld(o) {
    return { id: o.id, koopbaarId: o.leverancier ? 'oogst:' + o.leverancier + ':' + o.product : 'eigen:' + o.product, bron: o.leverancier ? 'boerderij' : 'eigen-merk', product: o.productNaam, aantal: o.aantal, prijs: o.prijs,
      verkoper: o.leverancierNaam || 'RTG Maison', leverancier: o.leverancier || null, status: o.status, statusLabel: LABEL[o.status] || o.status,
      reden: o.reden || null, note: o.note || '', at: o.at, verloop: (o.verloop || []).map(v => ({ status: v.status, at: v.at })),
      kanAnnuleren: ['nieuw', 'aanvaard'].includes(o.status), afrekenen: 'Afrekenen doet u bij de verkoper.' };
  }
  // wat de verkoper ziet: de codenaam, nooit de lidsleutel
  function verkoperBeeld(o) {
    return { id: o.id, product: o.productNaam, aantal: o.aantal, prijs: o.prijs, leverancier: o.leverancier || null, codenaam: o.codenaam || 'Lid', note: o.note || '',
      status: o.status, statusLabel: LABEL[o.status] || o.status, reden: o.reden || null, at: o.at,
      acties: Object.keys(STAPPEN).filter(a => STAPPEN[a].van.includes(o.status)) };
  }

  /* Plaatsen. `rij` komt uit ./catalogus.js (prijs en product van de server);
     `sleutel` is de verzendsleutel van het scherm: een tweede tik geeft dezelfde
     bestelling terug in plaats van een tweede. */
  function plaats(wie, rij, data, voorraadAf) {
    if (!wie || !wie.key) return { status: 401, error: 'Log in om te bestellen.' };
    const sleutel = schoon(data.sleutel, 100), van = rijen().filter(o => o.customerKey === wie.key);
    const eerder = sleutel && van.find(o => o.sleutel === sleutel);
    if (eerder) return eerder.product === rij.product && eerder.aantal === rij.aantal && (eerder.leverancier || null) === (rij.leverancier || null)
      ? { ok: true, herhaald: true, bestelling: antwoord(eerder) }
      : { status: 409, error: 'Deze verzendsleutel hoort bij een andere bestelling.' };
    if (!rij.leverancier && van.some(o => !o.leverancier && o.status === 'nieuw' && o.product === rij.product))
      return { status: 409, error: 'Deze bestelling staat al open. U ziet haar in Mijn Mall.' };
    if (van.filter(loopt).length >= MAX_OPEN) return { status: 409, error: 'U heeft al ' + MAX_OPEN + ' bestellingen lopen. Rond er eerst een af.' };
    const nee = voorraadAf ? voorraadAf() : null; if (nee) return nee;
    const o = Object.assign({ id: crypto.randomBytes(8).toString('hex') }, rij, { customerKey: wie.key, codenaam: wie.codenaam || 'Lid',
      note: schoon(data.note, 500), kanaal: 'lid', status: 'nieuw', at: op(), verloop: [{ status: 'nieuw', at: op() }], ...(sleutel ? { sleutel } : {}) });
    eigenC.bak('winkelBestellingen').unshift(o);
    save();
    aanVerkoper(o, 'Nieuwe bestelling uit de Mall', o.codenaam + ' bestelde ' + wat(o) + '. Neem haar aan of weiger haar.');
    return { ok: true, bestelling: antwoord(o) };
  }
  const antwoord = o => ({ id: o.id, product: o.productNaam, aantal: o.aantal, prijs: o.prijs, leverancier: o.leverancier || null, status: o.status });

  function zet(o, status, reden) {
    o.status = status; if (reden) o.reden = reden;
    o.verloop = (o.verloop || []).concat({ status, at: op() });
    /* Wat niet geleverd wordt, ligt weer in de schappen. Een keer: na een
       eindstatus komt niemand hier nog langs. */
    if (o.leverancier && ['geweigerd', 'geannuleerd', 'vervallen'].includes(status)) {
      const p = ((ctx.boerVan(o.leverancier) || {}).boerderij || {}).producten, x = (p || []).find(y => y.id === o.product);
      if (x) x.voorraad = (x.voorraad || 0) + o.aantal;
    }
  }

  function koperAnnuleert(key, id) {
    const o = rijen().find(x => x.id === String(id || '') && x.customerKey === key);
    if (!o) return { status: 404, error: 'Deze bestelling is er niet.' };
    if (o.status === 'geannuleerd') return { ok: true, herhaald: true, bestelling: koperBeeld(o) };
    if (!['nieuw', 'aanvaard'].includes(o.status))
      return { status: 409, error: o.status === 'klaar' ? 'Uw bestelling staat al klaar; annuleren kan niet meer.' : 'Deze bestelling loopt niet meer.' };
    zet(o, 'geannuleerd'); save();
    aanVerkoper(o, 'Bestelling geannuleerd', o.codenaam + ' annuleerde ' + wat(o) + '.' + (o.leverancier ? ' De voorraad is weer vrij.' : ''));
    return { ok: true, bestelling: koperBeeld(o) };
  }

  /* `code` is de zaak van de leverancierssessie, of null voor het kantoor (eigen merk). */
  function verkoperStap(code, id, actie, reden) {
    const o = rijen().find(x => x.id === String(id || '') && (x.leverancier || null) === (code || null));
    if (!o) return { status: 404, error: 'Deze bestelling is er niet.' };
    const s = STAPPEN[String(actie || '')];
    if (!s) return { status: 400, error: 'Deze stap bestaat niet.' };
    if (o.status === s.naar) return { ok: true, herhaald: true, bestelling: verkoperBeeld(o) };
    if (!s.van.includes(o.status)) return { status: 409, error: 'Deze bestelling staat op "' + (LABEL[o.status] || o.status) + '".' };
    const waarom = schoon(reden, 200);
    if (s.reden && waarom.length < 3) return { status: 400, error: 'Schrijf kort waarom; de koper leest dit.' };
    zet(o, s.naar, waarom || null); save();
    aanKoper(o, { aanvaard: 'Uw bestelling ' + wat(o) + ' is aangenomen. U hoort het als zij klaarstaat.',
      klaar: 'Uw bestelling ' + wat(o) + ' staat klaar. Afrekenen doet u bij de verkoper.',
      afgerond: 'Uw bestelling ' + wat(o) + ' is afgerond.',
      geweigerd: 'Uw bestelling ' + wat(o) + ' gaat niet door: ' + waarom }[s.naar]);
    return { ok: true, bestelling: verkoperBeeld(o) };
  }

  function voorVerkoper(code) {
    const alle = rijen().filter(o => (o.leverancier || null) === (code || null));
    return { ok: true, open: alle.filter(loopt).map(verkoperBeeld), klaar: alle.filter(o => !loopt(o)).slice(0, 20).map(verkoperBeeld) };
  }

  /* Niemand reageerde binnen twee weken: de bestelling vervalt, de voorraad komt
     vrij en beide kanten horen het. Loopt mee in de uurronde van het huis. */
  function verloopBestellingen(tijd) {
    let n = 0;
    for (const o of rijen()) {
      if (o.status !== 'nieuw' || !o.customerKey || !(Date.parse(o.at) < (tijd || huisklok()) - REACTIE_DAGEN * DAG)) continue;
      zet(o, 'vervallen', 'De verkoper reageerde niet op tijd.'); n++;
      aanKoper(o, 'De verkoper reageerde niet op uw bestelling ' + wat(o) + '. Zij is vervallen; er is niets betaald.');
      aanVerkoper(o, 'Bestelling vervallen', 'U reageerde niet binnen ' + REACTIE_DAGEN + ' dagen op ' + wat(o) + ' van ' + o.codenaam + '.');
    }
    if (n) save();
    return n;
  }

  const vanKoper = key => rijen().filter(o => o.customerKey === key).map(koperBeeld);
  ctx.winkelorders = { plaats, vanKoper };
  return { winkelOrders: { koperAnnuleert, verkoperStap, voorVerkoper, verloop: verloopBestellingen,
    vanKoper, REACTIE_DAGEN } };
};
