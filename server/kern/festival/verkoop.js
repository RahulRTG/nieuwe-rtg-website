/* RTG Festival (deelmodule): DE VERKOOP. Voorraad, bundels, en de twee stappen.

   TWEE STAPPEN, EN DAT IS GEEN OMSLACHTIGHEID MAAR EEN GRENDEL.

   Betalen duurt. Tussen "is er nog plek" en "hier is uw pas" zit een aanroep
   naar de betaallaag, en in dat gat kan een tweede koper dezelfde laatste plek
   krijgen -- allebei komen ze door de controle, allebei krijgen ze een pas, en
   het terrein is oververkocht. Dat is precies de vorm die
   routes/supplier/tickets.js vandaag heeft (capaciteit tellen, dan `await
   pay.kasInt`, dan het ticket maken).

   Dus: RESERVEREN verbruikt de plek meteen en synchroon, betalen gebeurt
   daarna, en RONDMAKEN geeft pas dan de pas uit. Mislukt de betaling, dan wordt
   de reservering losgelaten en is de plek weer vrij. Een reservering die niet
   op tijd wordt rondgemaakt, vervalt vanzelf.

   WIE BETAALT, HOUDT DE VERKOOP VAST. Een tweede tik op dezelfde verkoop -- een
   ongeduldige vinger, of de kassa ernaast -- liet de plek los terwijl de eerste
   betaling nog liep: het geld weg en geen pas. Daarom CLAIMT de betaling de
   verkoop eerst (verkoopClaim). Zolang die claim staat, laat niemand anders de
   plek los en rekent niemand haar anders af. Bleef de uitkomst onbekend, dan
   maakt alleen dezelfde betaalcode het af; de betaallaag boekt haar een keer.

   ELKE STAP IS EEN EIGEN TRANSACTIE op `festivals` (./pas-toegang.js), net als
   de scan aan de poort: twee kassa's op twee servers verkopen de laatste plek
   dus niet allebei.

   HET REKENWERK STAAT IN ./bundel.js: de keten van een product, wat ervan weg
   is, en hoeveel er nog kan. Hier staat alleen wat de wereld verandert.

   ER WORDT HIER GEEN GELD AANGERAAKT. De kern legt vast WAT er verkocht is en
   tegen welke prijs; de betaling loopt over de betaallaag en die woont op de
   route (kern/pay/). Twee plekken die geld bewegen is er een te veel. */
'use strict';
const { eigenVeld } = require('../util');
const { naarCenten } = require('../geld/eenheid');

const CLAIM_MS = 60000;        // zo lang wacht een andere tik op een lopende betaling
const BETAAL_MS = 15 * 60000;  // en zo lang houdt wie betaalt zijn plek minstens

const GEEN_EDITIE = { status: 404, error: 'Deze editie bestaat niet.' };
const VERLOPEN = { status: 409, error: 'Deze reservering is verlopen; de plek is weer vrij.' };
const LOOPT = { status: 409, code: 'betaling-loopt',
  error: 'Voor deze verkoop loopt nog een betaling met RTG Pay. Wacht even en rond haar af met dezelfde betaalcode.' };

module.exports = (ctx) => {
  const { crypto, schoon, editieVind, pasIn, pasRechtenVan, ruimteIn, actief, productRechten,
    pasTransactie, pasEditieIn } = ctx;

  const later = (moment, ms) => new Date(Date.parse(moment) + ms).toISOString();
  const centenVan = v => naarCenten(v.prijs);
  const afdruk = code => crypto.createHash('sha256')
    .update('festival-verkoop|' + String(code || '').trim().toUpperCase()).digest('hex');

  /* De verkoop waar deze stap over gaat, of de reden dat er niets meer mee kan. */
  function open(bron, fid, eid, id) {
    const e = pasEditieIn(bron, fid, eid);
    if (!e) return { nee: GEEN_EDITIE };
    const v = eigenVeld(e.verkopen, id);
    if (!v) return { nee: { status: 404, error: 'Deze reservering bestaat niet.' } };
    if (v.stand !== 'gereserveerd') return { nee: { status: 409, error: 'Deze verkoop staat op ' + v.stand + '.' } };
    return { e, v };
  }
  const vanEenAnder = (v, claim) => !!v.betaling && v.betaling.claim !== claim;
  const rechtenVan = (e, v) => {
    const rechten = productRechten(e, v.product);
    return rechten && rechten.length ? pasRechtenVan(e, { rechten }) : { status: 409, error: 'Dit product geeft nergens toegang toe.' };
  };

  /* ---------- stap 1: reserveren ---------- */
  function reserveer(fid, eid, data) {
    const d = data || {};
    const moment = String(d.moment || '');
    return pasTransactie(bron => {
      const e = pasEditieIn(bron, fid, eid);
      if (!e) return GEEN_EDITIE;
      if (!moment) return { status: 400, error: 'Op welk moment wordt er gereserveerd?' };
      if (!Number.isFinite(Date.parse(moment))) return { status: 400, error: 'Dat moment is geen geldig tijdstip.' };
      const p = eigenVeld(e.producten, d.product);
      if (!p) return { status: 404, error: 'Dit product bestaat niet.' };
      const koper = schoon(d.koper, 60);
      if (!koper) return { status: 400, error: 'Op wiens codenaam komt deze plek?' };

      const r = ruimteIn(e, p.id, moment);
      if (r.error) return r;
      if (r.ruimte !== null && r.ruimte < 1) {
        return { status: 409, error: 'Uitverkocht' + (r.krapste ? ' (' + r.krapste + ')' : '') + '.', ruimte: 0 };
      }
      const minuten = Math.max(1, Math.min(120, parseInt(d.minuten, 10) || 15));
      const v = { id: 'vk' + crypto.randomBytes(5).toString('hex'), product: p.id, koper,
        stand: 'gereserveerd', prijs: p.prijs, tot: later(moment, minuten * 60000), pas: null, betaald: null, at: moment };
      if (!e.verkopen || typeof e.verkopen !== 'object') e.verkopen = {};
      e.verkopen[v.id] = v;
      return { ok: true, verkoop: v, ruimte: r.ruimte === null ? null : r.ruimte - 1 };
    });
  }

  /* ---------- stap 2a: de betaling claimt de verkoop ----------
     Alles wat de pas kan tegenhouden wordt HIER gevraagd, dus voor er geld beweegt. */
  function verkoopClaim(fid, eid, data) {
    const d = data || {}, moment = String(d.moment || ''), code = afdruk(d.code);
    return pasTransactie(bron => {
      const { nee, e, v } = open(bron, fid, eid, d.id);
      if (nee) return nee;
      const b = v.betaling;
      if (b && (b.tot > moment || b.code !== code)) return LOOPT;
      if (!b && !actief(v, moment)) return VERLOPEN;
      const r = rechtenVan(e, v);
      if (r.error) return r;
      const grens = later(moment, BETAAL_MS);
      if (v.tot < grens) v.tot = grens;
      v.betaling = { claim: 'vc' + crypto.randomBytes(8).toString('hex'), code, tot: later(moment, CLAIM_MS) };
      return { ok: true, claim: v.betaling.claim, centen: centenVan(v) };
    });
  }

  /* De uitkomst bleef onbekend: de plek blijft bezet, en dezelfde betaalcode mag meteen weer. */
  function verkoopOnbeslist(fid, eid, data) {
    const d = data || {};
    return pasTransactie(bron => {
      const { nee, v } = open(bron, fid, eid, d.id);
      if (nee) return nee;
      if (!v.betaling || vanEenAnder(v, d.claim)) return LOOPT;
      v.betaling.tot = String(d.moment || '');
      return { ok: true };
    });
  }

  /* ---------- de plek weer vrijgeven ---------- */
  function verkoopLos(fid, eid, data) {
    const d = data || {};
    return pasTransactie(bron => {
      const { nee, v } = open(bron, fid, eid, d.id);
      if (nee) return nee;
      if (vanEenAnder(v, d.claim)) return LOOPT;
      v.stand = 'losgelaten';
      delete v.betaling;
      return { ok: true, verkoop: v };
    });
  }

  /* ---------- stap 2b: rondmaken ----------
     `betaald` is een AFDRUK van wat de betaallaag deed en geen opdracht: deze
     kern int niets. Zonder die afdruk wordt er niets uitgegeven -- een pas op
     een belofte is precies wat CLAUDE.md verbiedt. */
  function verkoopRond(fid, eid, data) {
    const d = data || {}, moment = String(d.moment || '');
    return pasTransactie(bron => {
      const { nee, e, v } = open(bron, fid, eid, d.id);
      if (nee) return nee;
      if (vanEenAnder(v, d.claim)) return LOOPT;
      if (!v.betaling && !actief(v, moment)) return VERLOPEN;
      const b = d.betaald || {};
      if (!b.methode) return { status: 400, error: 'Zonder betaling wordt er geen pas uitgegeven.' };

      const r = rechtenVan(e, v);
      if (r.error) return r;
      const uit = pasIn(e, { drager: v.koper, soort: d.soort, rechten: r.rechten, product: v.product, issuer: 'verkoop' });
      if (uit.error) return uit;
      /* De pas draagt het product waar hij uit komt (pasIn zet het, ook bij
         een bundel) -- op een pas zonder herkomst is een verkoop later niet meer
         na te lopen. De code staat alleen in dit antwoord. */
      v.stand = 'betaald';
      v.pas = uit.pas.id;
      v.betaald = { methode: schoon(b.methode, 30), betaler: schoon(b.betaler, 60) || null,
        centen: Number.isFinite(b.centen) ? Math.round(b.centen) : centenVan(v), at: moment };
      delete v.betaling;
      return { ok: true, verkoop: v, pas: uit.pas };
    });
  }

  function verkopenVan(fid, eid, moment) {
    const e = editieVind(fid, eid);
    if (!e) return GEEN_EDITIE;
    const m = String(moment || '');
    return { ok: true, verkopen: Object.values(e.verkopen || {}).map(v => ({ ...v, telt: actief(v, m) })) };
  }

  return { reserveer, verkoopClaim, verkoopOnbeslist, verkoopLos, verkoopRond, verkopenVan };
};
