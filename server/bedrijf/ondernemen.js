'use strict';
// Ondernemerssturing binnen de gekozen werkruimte. Bestaande domeinen houden
// hun schrijvers; dit leesmodel orkestreert en rekent uitsluitend.
const V = require('./praktijk-vorm');
const { datumIn, zoneVan } = require('../kern/tijdzone');
const werk = require('./ondernemen-werk');
const scenario = require('./ondernemen-scenario');
const VELDEN = [
  ['financien', 'Financiën en liquiditeit', 'geld'],
  ['projecten', 'Uitvoering en uren', 'project'], ['klanten', 'Klanten en verkoop', 'klant'],
  ['uitgaven', 'Uitgaven en goedkeuring', 'geld'], ['service', 'Service en herstel', 'service'],
  ['recht', 'Contracten en verplichtingen', 'recht'], ['besluit', 'Besluiten en evaluatie', 'besluit'],
  ['kennis', 'Kennis en overdracht', 'kennis'], ['it', 'Apparaten en licenties', 'it'],
  ['bouw', 'Ontwikkeling en releases', 'bouw']
];
module.exports = sctx => {
  const { app, db, crypto, werkPoort, nu, gezondheidVan, productieIdentiteit } = sctx;
  const betalen = sctx.praktijkBetalen;
  const geld = require('./ondernemen-geld')({ regelStand: (...a) => sctx.regelStand(...a),
    bankUitkomst: id => sctx.kern?.werkBankUitkomst?.(id), betalen });
  const stuur = (res, r) => { res.set('Cache-Control', 'no-store'); res.status(r.status || 200).json(r); };
  function poort(req, res, financieel = false) {
    const g = werkPoort(req, res); if (!g) return null;
    const nodig = ['project', 'klant', ...(financieel ? ['geld'] : [])];
    if (g.l.extern || !nodig.every(r => g.rechten.includes(r))) {
      stuur(res, { ...V.fout('Ondernemerssturing vraagt rechten voor ' + nodig.join(', ') + '.', 403), recht: nodig.join('+') }); return null;
    }
    return g;
  }
  function lees(g) {
    const w = g.w, financieel = g.rechten.includes('geld');
    const taken = new Map(), uitgaven = new Map();
    for (const t of Object.values(w.taken || {})) {
      if (!taken.has(t.projectId)) taken.set(t.projectId, []);
      taken.get(t.projectId).push(t);
    }
    if (financieel) for (const u of Object.values(w.uitgaven || {})) {
      if (!uitgaven.has(u.projectId)) uitgaven.set(u.projectId, []);
      uitgaven.get(u.projectId).push(u);
    }
    const at = nu();
    const vandaag = datumIn(at, zoneVan(w.praktijkProfiel, w.praktijkProfiel?.land).zone);
    const opdrachten = Object.values(w.projecten || {}).filter(p => V.details(w, p)).reverse().map((p, index) => {
      const ts = taken.get(p.id) || [], x = V.details(w, p), r = werk.lees(w, p, ts, vandaag, index);
      if (financieel) {
        r.geld = geld(w, p, x, ts, uitgaven.get(p.id) || []);
        r.budget = require('./ondernemen-budget')(p, r.geld);
        r.afspraak = { voorstel: x.voorstel, wijzigingen: x.wijzigingen || [],
          wijzigbaar: ['bevestigd', 'ingepland'].includes(x.stand) && !x.factuurRef && !x.betalingRef && !x.betaalVerzoek,
          magWijzigen: !g.directie && !g.alleenLezen && g.rechten.includes('geld.goedkeuren') };
        if (r.budget.ruimteMinor < 0) r.signalen.push({ code: 'budget', tekst: 'De ingevoerde kostenverwachting overschrijdt het budget.', rang: 0 });
        if (r.budget.verwachting && !r.budget.verwachtingActueel) r.signalen.push({ code: 'begroting', tekst: 'Kostenbronnen zijn gewijzigd; herbeoordeel de aanvullende kostenverwachting.', rang: 1 });
        if (x.wijzigingen?.some(a => a.stand === 'voorstel')) r.signalen.push({ code: 'meerwerk', tekst: 'Een wijzigingsvoorstel wacht op klantakkoord; de bestaande afspraak geldt.', rang: 0 });
        if (r.geld.afgesprokenMinor > 0 && r.geld.ontvangstMinor === null)
          r.signalen.push({ code: 'ontvangst', tekst: 'Ontvangst van het afgesproken bedrag is hier niet aangetoond.', rang: 2 });
        const wacht = r.geld.uitgaven.filter(u => u.stand === 'wacht op goedkeuring').length;
        if (wacht) r.signalen.push({ code: 'goedkeuring', tekst: wacht + ' uitgave(n) wachten op goedkeuring.', rang: 0 });
      }
      r.bronVersie = crypto.createHash('sha256').update(JSON.stringify(r)).digest('hex');
      return r;
    });
    return { opdrachten, at, vandaag, financieel };
  }
  function beeld(g, b = {}) {
    if (b.stand && !werk.STANDEN.includes(b.stand)) return V.fout('Kies een geldige werkstand.');
    if (b.offset !== undefined && (!Number.isSafeInteger(b.offset) || b.offset < 0)) return V.fout('Kies een geldige pagina.');
    if (b.volgorde && !['belemmering', 'datum'].includes(b.volgorde)) return V.fout('Kies een geldige actievolgorde.');
    const d = lees(g), zoek = V.tekst(b.zoek, 120).toLowerCase();
    const gekozen = d.opdrachten.filter(p => (!b.stand || p.stand === b.stand) &&
      (!zoek || [p.naam, p.klant].some(t => t.toLowerCase().includes(zoek))));
    const offset = b.offset || 0, perStand = Object.fromEntries(werk.STANDEN.map(s => [s, gekozen.filter(p => p.stand === s).length]));
    const opDatum = (a, b2) => String(a.datum || '9999').localeCompare(String(b2.datum || '9999'));
    const aandacht = gekozen.flatMap(p => p.signalen.map(s => ({ ...s, projectId: p.id, naam: p.naam,
      datum: p.datum, praktijkOffset: p.praktijkOffset, bron: p.bron })))
      .sort((a, b2) => (b.volgorde === 'datum' ? opDatum(a, b2) || a.rang - b2.rang : a.rang - b2.rang || opDatum(a, b2)) || a.projectId.localeCompare(b2.projectId));
    const currencies = [...new Set(gekozen.filter(p => p.geld).map(p => p.geld.valuta))];
    const totalen = currencies.map(valuta => {
      const rows = gekozen.filter(p => p.geld?.valuta === valuta), som = veld => {
        const known = rows.map(p => p.geld[veld]).filter(n => n !== null);
        return { bedragMinor: known.length ? known.reduce((a, n) => a + n, 0) : null, bronnen: known.length, van: rows.length };
      };
      return { valuta, decimalen: rows[0].geld.decimalen, afgesproken: som('afgesprokenMinor'),
        ontvangen: som('ontvangstMinor'), bekendeKosten: som('bekendeKostenMinor') };
    });
    return { ok: true, organisatie: { code: g.w.code, naam: g.w.naam }, gemetenOp: d.at, datum: d.vandaag,
      scope: 'Dagelijks werk in deze werkruimte; totalen volgen de filters, over alle pagina\'s.',
      pagina: { offset, grootte: 25, totaal: gekozen.length }, standen: werk.STANDEN, perStand,
      opdrachten: gekozen.slice(offset, offset + 25), aandacht: aandacht.slice(0, 100), aandachtTotaal: aandacht.length,
      volgorde: b.volgorde === 'datum' ? 'Eerst de vroegste uitvoerdatum; zonder datum als laatste. Bij gelijke datum komen belemmeringen eerst.' :
        'Eerst afhankelijkheden en goedkeuringen, daarna verstreken deadlines, daarna vervolgstappen; binnen elke groep op uitvoerdatum.',
      financieel: d.financieel, magIndienen: d.financieel && !g.alleenLezen && !g.directie && !!g.l.id,
      totalen, gezondheid: g.rechten.includes('cijfer') ? gezondheidVan(g.w) : null,
      werkvelden: VELDEN.map(([id, naam, recht]) => ({ id, naam, beschikbaar: g.rechten.includes(recht), recht })),
      grenzen: ['Dit opdrachtoverzicht toont geen kasstand. Financiën en liquiditeit leest de facturen van de gehele gekoppelde zaak; een bankkoppeling ontbreekt.',
        'Geen bezettingspercentage: beschikbaarheid, verlof en contracturen ontbreken in deze werkbron.',
        'Administratief afgerond is geen factuur- of betaalbewijs.',
        'Voorraad, productie, payroll en publicatie blijven bij hun specialistische eigenaar.'] };
  }
  async function actueel(req, res, lees) {
    if (productieIdentiteit?.productie) {
      if (typeof db?.verversVerzoekCollectie !== 'function')
        return stuur(res, V.fout('De actuele ondernemersbronnen zijn niet beschikbaar.', 503));
      for (const k of ['werkruimtes', 'concern', 'betaalWaarheid', 'bankRekeningen'])
        await db.verversVerzoekCollectie(k, { bewaarLezing: true });
      return productieIdentiteit.laadContext(req, res, lees);
    }
    if (process.env.NODE_ENV === 'production')
      return stuur(res, V.fout('De actuele WerkOS-identiteit is niet beschikbaar.', 503));
    return lees();
  }
  app.post('/api/bedrijf/ondernemen', (req, res) => actueel(req, res, () => {
    const g = poort(req, res); if (g) stuur(res, beeld(g, req.body || {}));
  }));
  app.post('/api/bedrijf/ondernemen/scenario', (req, res) => actueel(req, res, () => {
    const g = poort(req, res, true); if (!g) return;
    const b = req.body || {}, p = lees(g).opdrachten.find(x => x.id === b.projectId);
    stuur(res, p ? scenario(p, b) : V.fout('Deze opdracht is niet gevonden.', 404));
  }));
  return { ondernemersbeeld: beeld };
};
