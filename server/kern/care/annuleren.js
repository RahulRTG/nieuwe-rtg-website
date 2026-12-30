/* Care (deelmodule): ANNULEREN, EN HET GELD DAAR ECHT BIJ.

   Tot 29 december 2026 kwam er niets terug en zei niemand dat. Besluit eigenaar
   (die dag): RTG boekt zelf terug, veilig en misbruikbestendig. Zo werkt het:

   - DE TERMIJN is van de aanbieder, in uren voor de afspraak. Bij het boeken
     wordt zij op de afspraak bevroren: een aanbieder verschuift haar daarna niet
     meer voor wie al boekte. Zonder keuze geldt TERMIJN_STANDAARD.
   - OP TIJD: alles terug wat er werkelijk betaald is, uit het RTG Pay-saldo van
     de aanbieder, alleen naar wie betaalde. Te laat: niets, en dat staat er VOOR
     de knop. Annuleert de aanbieder zelf, dan krijgt het lid altijd alles terug.
   - EEN KEER: de sleutel is de afspraak, ook na een crash of in de ronde.
   - HEEFT DE AANBIEDER TE WEINIG SALDO, dan staat de terugbetaling open en
     probeert de ronde het opnieuw. RTG schiet niets voor; lid en aanbieder zien
     dat het openstaat.
   - EEN PAKKET heeft twee ontvangers (./pakketbetaal.js): het zorgdeel volgt deze
     regels, het verblijf blijft geboekt bij het hotel. */
'use strict';
const tijdzone = require('../tijdzone');
const TERMIJN_STANDAARD = 24, TERMIJN_MAX = 168, PER_RONDE = 50;
const termijn = x => { const n = Number(x); return x != null && x !== '' && Number.isInteger(n) && n >= 0 && n <= TERMIJN_MAX ? n : null; };

module.exports = (ctx) => {
  const C = ctx.opslag || require('./opslag')(ctx);
  const { save, notify, nu, lijsten, aanbiederVan, vandaag, eur } = ctx;
  const casusToegang = require('./casus')(ctx);
  const termijnVan = a => termijn(a && a.annuleerUren) ?? TERMIJN_STANDAARD;
  const boekingVan = ref => C.kijk('careBoekingen').find(x => x.ref === String(ref || ''));
  const pakketBij = bk => C.kijk('carePakketBoekingen').find(p => p.careRef === bk.ref && p.key === bk.key);

  // tot wanneer geld terug kan, en of dat nu nog zo is
  function voorwaarde(bk) {
    const uren = termijn(bk.annuleerUren) ?? TERMIJN_STANDAARD;
    const begin = tijdzone.instantIn(tijdzone.HUIS_ZONE, bk.datum, bk.tijd);
    const tot = begin == null ? null : begin - uren * 3600000;
    return { uren, tot: tot == null ? null : new Date(tot).toISOString(), opTijd: tot != null && Date.parse(nu()) <= tot };
  }

  // wat er voor de behandeling werkelijk betaald is, en aan wie; of null
  function betaald(bk) {
    const p = pakketBij(bk);
    if (p && p.betalingen && p.betalingen.zorg) return { centen: p.betalingen.zorg.centen, zaak: p.verdeling.zorgCode };
    const b = bk.betaling;
    if (!b || !(b.centen > 0)) return null;
    return { centen: b.centen, zaak: b.zaak || (aanbiederVan(bk.aanbiederId) || {}).supplierCode };
  }

  // zet de terugbetaling klaar; het betalen zelf is een aparte stap, die herhaald mag worden
  function zetKlaar(bk, reden) {
    const b = betaald(bk);
    if (!b || (bk.teruggave && bk.teruggave.status !== 'geen')) return bk.teruggave || null;
    bk.teruggave = { status: 'open', centen: b.centen, zaak: b.zaak || null, reden, at: nu(), laatst: null, fout: null };
    return bk.teruggave;
  }

  async function betaalTerug(ref) {
    const bk = boekingVan(ref), t = bk && bk.teruggave;
    if (!t || t.status !== 'open') return t || null;
    let r;
    try {
      r = typeof ctx.terugZaak !== 'function' ? { error: 'RTG Pay is niet aangesloten.' }
        : await ctx.terugZaak({ codenaam: bk.codenaam, supplierCode: t.zaak, centen: t.centen, bijlageCenten: 0,
          ref: bk.ref, idem: 'careterug:' + bk.ref, oms: 'Terugbetaling ' + bk.ref });
    } catch (e) { r = { error: e.message }; }
    const nuBk = boekingVan(ref), u = nuBk && nuBk.teruggave; // na het wachten opnieuw gelezen
    if (!u || u.status !== 'open') return u || null;
    u.laatst = nu();
    if (r && r.ok) { u.status = 'betaald'; u.betaaldOp = nu(); u.fout = null; }
    else u.fout = String((r && r.error) || 'geen antwoord').slice(0, 200);
    save();
    if (u.status === 'betaald') notify(nuBk.key, { icon: 'betalen', title: 'Terugbetaald: ' + eur(u.centen),
      body: 'Het geld van uw afspraak bij ' + nuBk.aanbiederNaam + ' staat weer in RTG Pay.', scope: 'care' });
    return u;
  }

  const publiek = t => t && { status: t.status, centen: t.centen, reden: t.reden };

  function sluit(bk) {
    bk.status = 'geannuleerd';
    bk.geannuleerdOp = nu();
  }
  // Een wachtlijst die niet kan seinen mag geen annulering tegenhouden.
  const wek = bk => (typeof ctx.slotVrij === 'function' ? ctx.slotVrij(bk.aanbiederId, bk.datum, bk.tijd, bk.behandelingNaam) || 0 : 0);

  async function careAnnuleer(key, refIn) {
    lijsten();
    const bk = C.bak('careBoekingen').find(x => x.ref === String(refIn || '') && x.key === key);
    if (!bk) return { status: 404, error: 'Boeking niet gevonden.' };
    if (bk.status === 'geannuleerd') return { status: 409, error: 'Al geannuleerd.' };
    if (['afgerond', 'nietVerschenen'].includes(bk.status)) return { status: 409, error: 'Deze afspraak is al geweest.' };
    const v = voorwaarde(bk), b = betaald(bk);
    sluit(bk);
    if (b && v.opTijd) zetKlaar(bk, 'op tijd geannuleerd');
    else if (b) bk.teruggave = { status: 'geen', centen: b.centen, zaak: b.zaak, reden: 'na de annuleringstermijn van ' + v.uren + ' uur', at: nu() };
    save();
    const wachtlijstGewekt = wek(bk);
    return { ok: true, ref: bk.ref, wachtlijstGewekt, teruggave: publiek(await betaalTerug(bk.ref)) };
  }

  /* De aanbieder annuleert, of betaalt uit coulance terug: altijd alles, altijd naar
     wie betaalde. De route laat alleen de manager toe (routes/supplier/care.js). */
  async function careZaakTerug(supplierCode, refIn, actor) {
    lijsten();
    const ids = ctx.aanbiedersVanSupplier(supplierCode).map(a => a.id);
    const bk = C.bak('careBoekingen').find(x => x.ref === String(refIn || '') && ids.includes(x.aanbiederId));
    if (!bk) return { status: 404, error: 'Afspraak niet gevonden.' };
    if (!casusToegang(aanbiederVan(bk.aanbiederId), bk, actor)) return { status: 403, error: 'Uw persoonlijke bevoegdheid voor deze afspraak is niet vastgesteld.' };
    if (bk.teruggave && bk.teruggave.status === 'betaald') return { status: 409, error: 'Deze afspraak is al terugbetaald.' };
    const liep = !['geannuleerd', 'afgerond', 'nietVerschenen'].includes(bk.status);
    if (!liep && !betaald(bk)) return { status: 409, error: 'Voor deze afspraak is niets via RTG Pay betaald.' };
    if (liep) sluit(bk);
    zetKlaar(bk, liep ? 'geannuleerd door de aanbieder' : 'terugbetaald door de aanbieder');
    save();
    if (liep) {
      wek(bk);
      notify(bk.key, { icon: 'agenda', title: 'Afspraak geannuleerd door ' + bk.aanbiederNaam, scope: 'care',
        body: bk.datum + ' om ' + bk.tijd + ' gaat niet door.' + (bk.teruggave ? ' U krijgt alles terug.' : '') });
    }
    return { ok: true, ref: bk.ref, geannuleerd: liep, teruggave: publiek(await betaalTerug(bk.ref)) };
  }

  // Er kwam geld binnen op een afspraak die intussen geannuleerd was: dat gaat altijd terug.
  async function naLateBetaling(ref) {
    const bk = boekingVan(ref);
    if (!bk || bk.status !== 'geannuleerd' || !zetKlaar(bk, 'de betaling kwam na de annulering binnen')) return null;
    save();
    return publiek(await betaalTerug(ref));
  }

  // De ronde: open terugbetalingen opnieuw, de langst niet geprobeerde eerst.
  async function careTerugRonde() {
    const open = C.kijk('careBoekingen').filter(b => b.teruggave && b.teruggave.status === 'open')
      .sort((p, q) => String(p.teruggave.laatst || '').localeCompare(String(q.teruggave.laatst || '')));
    let betaaldTerug = 0;
    for (const b of open.slice(0, PER_RONDE)) if (((await betaalTerug(b.ref)) || {}).status === 'betaald') betaaldTerug++;
    return { open: open.length, betaald: betaaldTerug };
  }

  function careTermijnZet(supplierCode, uren) {
    lijsten();
    const eigen = C.bak('careAanbieders').filter(a => String(a.supplierCode || '').toUpperCase() === String(supplierCode || '').toUpperCase());
    if (!eigen.length) return { status: 409, error: 'Dit account is geen zorgaanbieder.' };
    const n = termijn(uren);
    if (n == null) return { status: 400, error: 'Kies een heel aantal uren van 0 tot en met ' + TERMIJN_MAX + '.' };
    eigen.forEach(a => { a.annuleerUren = n; });
    save();
    return { ok: true, annuleerUren: n };
  }

  // wat de aanbieder over geld ziet: zijn termijn, en de geannuleerde afspraken waar geld op zat
  const zaakBeeld = (eigen, actor) => ({ magGeld: !!(actor && actor.manager), annuleerUren: termijnVan(eigen[0]),
    terug: C.kijk('careBoekingen').filter(b => b.teruggave && eigen.some(a => a.id === b.aanbiederId) &&
      (b.teruggave.status === 'open' || String(b.teruggave.at).slice(0, 10) >= tijdzone.plusDagen(vandaag(), -30)) &&
      casusToegang(aanbiederVan(b.aanbiederId), b, actor)).slice(0, 30)
      .map(b => ({ ref: b.ref, datum: b.datum, tijd: b.tijd, codenaam: b.codenaam, ...publiek(b.teruggave), fout: b.teruggave.fout || null })) });
  // en wat het lid ziet van wat het annuleerde
  const lidBeeld = key => C.kijk('careBoekingen').filter(b => b.key === key && b.teruggave).slice(0, 10)
    .map(b => ({ ref: b.ref, aanbiederNaam: b.aanbiederNaam, datum: b.datum, ...publiek(b.teruggave) }));

  return { careAnnuleer, careZaakTerug, careTerugRonde, careTermijnZet, termijnVan, voorwaarde, naLateBetaling, zaakBeeld, lidBeeld };
};
