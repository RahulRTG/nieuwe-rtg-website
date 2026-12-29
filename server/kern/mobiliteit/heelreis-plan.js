/* DE HELE REIS (deelmodule): van de deur naar de luchthaven, de vlucht en weer
   verder, als een voorstel met een totaal. Rekent alleen en legt niets vast.

   GEEN TWEEDE PLANNER. De ritten over de grond komen uit ./reisplan; hier komen
   alleen de tijden rond de vlucht, het aantal reizigers en het totaal bij. De
   vlucht zelf komt uit het luchthavendomein, met zijn prijs en zijn tijden.

   WAT NIET VOORAF TE KOOP IS, zit niet in het totaal. Een lijn zonder
   kaartverkoop wordt "u checkt zelf in" met een geschatte prijs ernaast; hem
   meetellen zou beloven dat alles geregeld is.

   ELK BEDRAG ZEGT WAAR HET VANDAAN KOMT: een etappe het tarief of de lijn waar
   ./reisplan mee rekende, een optie de som van zijn etappes. */
'use strict';

const TIJD = { voorVlucht: 120, speling: 15, naLanding: 45, wissel: 60 };   // minuten
const PER_WAGEN = 4;
const MIN = 60000;
const merk = w => [w.plaats, w.van.label, w.naar.label].join('|');   // welke overstap, los van zijn plaats in de rij
const iso = ms => new Date(ms).toISOString();

module.exports = (ctx) => {
  const { reisPlan, magVerkopen, hierAlsNaam, lucht, klok } = ctx;
  const naam = p => hierAlsNaam(p).label || p.naam || 'onbekend';

  /* Een grondoptie rond de vlucht: elke etappe krijgt zijn eigen vertrektijd. */
  function optie(o, kant, vlucht, n) {
    const wissel = kant.startsWith('over') ? vlucht.wissels[Number(kant.split('-')[1])] : null;
    const start = kant === 'voor'
      ? Date.parse(vlucht.vertrekAt) - (TIJD.voorVlucht + TIJD.speling + o.totaal.minuten) * MIN
      : Date.parse(wissel ? wissel.landt : vlucht.aankomstAt) + TIJD.naLanding * MIN;
    let t = start, som = 0, onderweg = 0;
    const etappes = o.etappes.map((e, i) => {
      const at = t; t += e.minuten * MIN;
      const uit = { id: kant + '-' + i, kant, anker: wissel ? wissel.landt : undefined, wissel: wissel ? merk(wissel) : undefined, landing: kant === 'na' ? vlucht.aankomst.label : undefined, wijze: e.wijze, vertrekAt: iso(at), minuten: e.minuten,
        van: naam(e.van), naar: naam(e.naar), bron: e.bron || null, punten: { van: e.van, naar: e.naar } };
      if (e.wijze === 'taxi') { uit.aantal = Math.ceil(n / PER_WAGEN); uit.perStuk = e.prijs; som += e.prijs * uit.aantal; }
      if (e.wijze === 'ov') {
        const mag = e.kaartTeKoop ? magVerkopen(e.vervoerder, e.lijnId, 'enkel', iso(at).slice(0, 10)) : { mag: false, reden: e.kaartReden };
        Object.assign(uit, { lijn: e.lijnNaam, soort: e.soort, vervoerder: e.vervoerder, vervoerderNaam: e.vervoerderNaam,
          lijnId: e.lijnId, aantal: n, perStuk: e.prijs, vooraf: mag.mag, reden: mag.mag ? null : mag.reden });
        if (mag.mag) som += e.prijs * n; else onderweg += e.prijs * n;
      }
      return uit;
    });
    if (wissel && t + TIJD.wissel * MIN > Date.parse(wissel.vertrekt)) return null;   // dan haalt u de volgende niet
    return { id: o.id, naam: o.naam, minuten: o.totaal.minuten, vertrekAt: iso(start), aankomstAt: iso(t), prijs: som, bron: 'som:etappes', onderweg, etappes };
  }

  function kantVan(session, kant, van, naar, vlucht, n) {
    const p = reisPlan(session, { van, naar });
    if (p.error) return p;
    const opties = p.opties.map(o => optie(o, kant, vlucht, n)).filter(Boolean);
    const haalbaar = opties.filter(o => Date.parse(o.vertrekAt) > klok());
    if (!haalbaar.length) return { status: 409, error: !opties.length && p.opties.length
      ? 'Het vervoer dat we kennen haalt uw volgende vertrek niet met onze marge.' : opties.length
      ? 'Met dit vervoer haalt u de vlucht niet meer op tijd.' : (p.reden || 'Er is hier geen vervoer beschikbaar.') };
    return { van: naam(p.van), naar: naam(p.naar), opties: haalbaar, afgevallen: p.afgevallen };
  }

  /* Het hele plan. `punten` is alleen voor het boeken; ./heelreis haalt ze uit
     wat naar buiten of in de opslag gaat. */
  function heelPlan(session, body = {}) {
    const n = Number(body.aantal), vlucht = lucht().reisVlucht(body.vluchtId, n);
    if (vlucht.error) return vlucht;
    const over = vlucht.wissels || [];
    if (!body.van && !body.naar && !over.length) return { status: 400, error: 'Kies waar u vertrekt of waar u naartoe gaat.' };
    const veld = lucht().plek(), uit = { ok: true, vlucht, aantal: n, voor: null, na: null };
    if (body.van) {
      uit.voor = kantVan(session, 'voor', body.van, veld, vlucht, n);
      if (uit.voor.error) return Object.assign({}, uit.voor, { error: 'Naar de luchthaven: ' + uit.voor.error });
    }
    if (body.naar) {
      if (!vlucht.aankomst) return { status: 409, error: 'Van deze vlucht kennen we de aankomsttijd en -plek niet. Vervoer na de landing kunnen we dan niet plannen.' };
      uit.na = kantVan(session, 'na', vlucht.aankomst, body.naar, vlucht, n);
      if (uit.na.error) return Object.assign({}, uit.na, { error: 'Na de landing: ' + uit.na.error });
    }
    /* Een overstap op een andere luchthaven of station: ook dat vervoer hoort
       erbij. Weten we er niets voor, dan staat dat er en regelt het lid het. */
    uit.over = over.map((w, i) => { const k = kantVan(session, 'over-' + i, w.van, w.naar, vlucht, n);
      return k.error ? { id: 'over-' + i, plaats: w.plaats, van: w.van.label, naar: w.naar.label, opties: [], reden: k.error } : Object.assign({ id: 'over-' + i, plaats: w.plaats }, k); });
    return uit;
  }

  /* De keuze van het lid: per kant een optie, en het totaal dat erbij hoort. */
  function heelKeuze(plan, body = {}) {
    const delen = [];
    const kanten = [['voor', plan.voor], ...(plan.over || []).filter(x => x.opties.length).map(x => [x.id, x]), ['na', plan.na]];
    for (const [kant, k] of kanten) {
      if (!k || (kant.startsWith('over') && body[kant] === 'zelf')) continue;
      const o = k.opties.find(x => x.id === body[kant]);
      if (!o) return { status: 409, error: 'Dat vervoer is er niet meer. Bekijk de reis opnieuw.' };
      delen.push(o);
    }
    if (!delen.length) return { status: 400, error: 'Kies vervoer erbij, of boek alleen de vlucht.' };
    return { ok: true, delen, totaal: plan.vlucht.prijs * plan.aantal + delen.reduce((s, o) => s + o.prijs, 0) };
  }
  return { heelPlan, heelKeuze, HEEL_TIJD: TIJD };
};
Object.assign(module.exports, { TIJD, merk, PER_WAGEN });
