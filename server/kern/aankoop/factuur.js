/* De factuur van een zakelijke aankoop, op naam van het bedrijf, en de weg terug.

   DE CENTRALE FACTURATIE BLIJFT DE ENIGE (../facturatie.js): hier wordt een factuur op
   rekening geboekt zoals de handelsketen dat al doet, met haar gewone betaaltermijn. RTG
   int of betaalt niets; de zaken rekenen met elkaar af en de verkoper boekt af.

   TWEE KEER BOEKEN KAN NIET. De factuur draagt welke aankoop erbij hoort (`aankoop`), en wie
   dat al vindt boekt niets meer. Bij een creditnota stuurt het scherm mee wat er nog open
   stond (`rest`): klopt dat niet meer, dan is er intussen al gecrediteerd. */
'use strict';
const { creditruimte } = require('../facturatie/creditnota');
const { saldo } = require('../facturatie/afwikkeling');
const { datumIn, plusDagen } = require('../tijdzone');
const TERUG_DAGEN = 14;

module.exports = ({ deps, fout, nu, eur, vind, aankoopVanOrg, aanZaak }) => {
  const { schoon, save, notifySupplier, facturatie } = deps;
  const hoort = (f, b, rij) => f.documentSoort !== 'creditnota' && !!f.aankoop && f.aankoop.soort === b.soort && f.aankoop.id === String(b.id(rij)) && f.verkoper.code === b.verkoper(rij);
  const rest = f => creditruimte(f).reduce((n, r) => n + r.resterendMinor, 0);
  deps.restCenten = z => { const f = z.factuur && facturatie().vind(z.factuur.id); return f ? rest(f) : 0; };
  const aanVerkoper = (b, rij, title, body) => notifySupplier(b.verkoper(rij), { icon: 'rekening', title, body, alleenVoor: { staffId: null } });

  /* `regels`: [{ omschrijving, aantal, stuk }] in euro's, elk boven nul. */
  async function factureer(soort, id, regels, dienst) {
    const g = vind(soort, id); if (!g) return fout(404, 'Deze aankoop kennen we niet.');
    const [b, rij] = g, z = rij.zakelijk;
    if (z.factuur) return { ok: true, herhaald: true, factuur: z.factuur };
    if (!['vrij', 'akkoord'].includes(z.status)) return fout(409, 'Het bedrijf gaf hier geen akkoord op.');
    const koper = { supplierCode: z.org, naam: z.orgNaam }, verkoperCode = b.verkoper(rij);
    const uit = await facturatie().metCollecties({}, {}, (w, motor, naCommit) => {
      const al = w.facturen.find(f => hoort(f, b, rij));
      if (al) return { ok: true, herhaald: true, factuur: { id: al.id, nummer: al.nummer } };
      const r = motor.boekInBundel({ soort: dienst ? 'dienst' : 'verkoop', verkoperCode, koper, regels, methode: 'factuur', classificatie: 'zakelijk', ref: b.ref(rij) });
      if (r.uit.error) return r.uit;
      w.facturen.find(f => f.id === r.uit.factuur.id).aankoop = { soort: b.soort, id: String(b.id(rij)) };
      naCommit(r.seinen);
      return { ok: true, factuur: { id: r.uit.factuur.id, nummer: r.uit.factuur.nummer }, totaal: r.uit.factuur.totaal };
    });
    if (uit.error) return uit;
    const na = vind(soort, id);
    if (na && !na[1].zakelijk.factuur) {
      na[1].zakelijk.factuur = { ...uit.factuur };
      save();
      if (!uit.herhaald) aanZaak(z, 'Factuur ' + uit.factuur.nummer + ' voor ' + b.titel(rij) + ' staat klaar (' + eur(Math.round(uit.totaal * 100)) + ').');
    }
    return uit;
  }

  /* De verkoper crediteert, geheel of voor een deel. */
  async function crediteer(verkoperCode, actor, body) {
    const g = vind(body.soort, body.id);
    if (!g || g[0].verkoper(g[1]) !== verkoperCode || !g[1].zakelijk.factuur) return fout(404, 'Deze factuur kennen we niet.');
    const [b, rij] = g, factuurId = rij.zakelijk.factuur.id, reden = schoon(body.reden, 200), stond = Math.round(Number(body.rest));
    if (reden.length < 3) return fout(400, 'Schrijf kort waarom; het bedrijf leest dit op de creditnota.');
    const vandaag = datumIn(nu()), uit = await facturatie().metCollecties({}, {}, (w, motor) => {
      const f = w.facturen.find(x => x.id === factuurId); if (!f) return fout(404, 'Deze factuur kennen we niet.');
      const over = rest(f), centen = body.centen == null ? stond : Math.round(Number(body.centen));
      if (over !== stond) { const laatste = (f.afwikkelingen || []).filter(a => a.soort === 'creditnota').pop();
        return laatste && over + laatste.bedragMinor === stond && laatste.bedragMinor === centen
          ? { ok: true, herhaald: true, creditnota: { id: laatste.creditnotaId } } : fout(409, 'Deze factuur is intussen veranderd. Ververs de lijst.'); }
      if (!(centen > 0 && centen <= over)) return fout(400, 'Kies een bedrag tot en met ' + eur(over) + '.');
      let open = centen; const creditregels = [];
      for (const r of creditruimte(f)) { const bedragMinor = Math.min(open, r.resterendMinor); if (bedragMinor > 0) { creditregels.push({ bronRegel: r.bronRegel, bedragMinor }); open -= bedragMinor; } }
      const vraag = { factuurId, verkoperCode, actor: schoon(actor.name, 60) || 'manager', creditregels, reden, terugbetaalDatum: plusDagen(vandaag, TERUG_DAGEN) };
      const p = motor.creditnotaVoorbeeld(vraag); if (p.error) return p;
      const c = motor.crediteerInBundel({ ...vraag, akkoord: true, bronVersie: p.bronVersie }); if (c.error) return c;
      return { ok: true, centen, terugCenten: p.terugTeBetalenMinor, creditnota: { id: c.factuur.id, nummer: c.factuur.nummer } };
    });
    if (uit.error || uit.herhaald) return uit;
    const na = vind(body.soort, body.id);
    if (na) {
      const z = na[1].zakelijk;
      z.creditnotas = [...(z.creditnotas || []), { ...uit.creditnota, centen: uit.centen, reden, at: nu() }];
      if (z.bezwaar && z.bezwaar.status === 'open') Object.assign(z.bezwaar, { status: 'gecrediteerd', antwoord: reden, besluitAt: nu() });
      if (b.gecrediteerd) b.gecrediteerd(na[1], uit.centen, reden);
      save();
      aanZaak(z, 'Creditnota ' + uit.creditnota.nummer + ' van ' + eur(uit.centen) + ' op factuur ' + z.factuur.nummer + ': ' + reden +
        (uit.terugCenten > 0 ? ' U krijgt ' + eur(uit.terugCenten) + ' terug van de verkoper.' : ''));
    }
    return uit;
  }

  /* Het bedrijf zegt dat de factuur niet klopt; de verkoper crediteert of legt uit. */
  function bezwaar(org, body) {
    const g = aankoopVanOrg(org, body), z = g && g[1].zakelijk, reden = schoon(body.reden, 300);
    if (!z || !z.factuur) return fout(404, 'Deze factuur kennen we niet.');
    if (z.bezwaar) return z.bezwaar.status === 'open' ? { ok: true, herhaald: true } : fout(409, 'De verkoper heeft hier al op geantwoord. Neem contact op als u er samen niet uitkomt.');
    if (reden.length < 3) return fout(400, 'Schrijf kort wat er niet klopt; de verkoper leest dit.');
    z.bezwaar = { status: 'open', reden, at: nu() };
    save();
    aanVerkoper(g[0], g[1], 'Een factuur klopt niet volgens de klant', z.orgNaam + ' over factuur ' + z.factuur.nummer + ': ' + reden);
    return { ok: true };
  }
  function antwoord(verkoperCode, body) {
    const g = vind(body.soort, body.id), z = g && g[0].verkoper(g[1]) === verkoperCode && g[1].zakelijk, tekst = schoon(body.antwoord, 300);
    if (!z || !z.bezwaar) return fout(404, 'Hier ligt geen vraag van het bedrijf.');
    if (z.bezwaar.status !== 'open') return z.bezwaar.status === 'uitgelegd' ? { ok: true, herhaald: true } : fout(409, 'Hier is al op geantwoord.');
    if (tekst.length < 3) return fout(400, 'Schrijf kort waarom de factuur wel klopt; het bedrijf leest dit.');
    Object.assign(z.bezwaar, { status: 'uitgelegd', antwoord: tekst, besluitAt: nu() });
    save();
    aanZaak(z, 'Antwoord op uw vraag over factuur ' + z.factuur.nummer + ': ' + tekst);
    return { ok: true };
  }

  /* Het bedrijf meldt dat het betaald heeft; afboeken doet de verkoper. */
  function voldaan(org, body) {
    const g = aankoopVanOrg(org, body), z = g && g[1].zakelijk;
    if (!z || !z.factuur) return fout(404, 'Deze factuur kennen we niet.');
    if (!facturatie().koperMeldtVoldaan(z.factuur.id, org)) return { ok: true, herhaald: true };
    aanVerkoper(g[0], g[1], 'Factuur voldaan', z.orgNaam + ' meldt factuur ' + z.factuur.nummer + ' als voldaan. Staat het geld op uw rekening, zet de factuur dan bij Facturen op betaald.');
    return { ok: true };
  }

  /* De verkoper boekt af: het geld is binnen, of het te veel betaalde is terug naar het
     bedrijf. Na een creditnota kan de gewone knop bij Facturen dat niet meer (die kent geen
     historie), en bleef de factuur zonder deze stap voor altijd open. */
  async function boekAf(verkoperCode, actor, body) {
    const g = vind(body.soort, body.id), z = g && g[0].verkoper(g[1]) === verkoperCode && g[1].zakelijk, wat = body.wat === 'terugbetaling' ? 'terugbetaling' : 'ontvangst';
    if (!z || !z.factuur) return fout(404, 'Deze factuur kennen we niet.');
    const uit = await facturatie().metCollecties({}, {}, (w, motor) => {
      const f = w.facturen.find(x => x.id === z.factuur.id); if (!f) return fout(404, 'Deze factuur kennen we niet.');
      const s = saldo(f), bedragMinor = wat === 'ontvangst' ? s.openMinor : s.terugTeBetalenMinor;
      if (!bedragMinor) return { ok: true, herhaald: true };
      const r = motor.afwikkelInBundel({ factuurId: f.id, verkoperCode, actor: schoon(actor.name, 60) || 'manager', soort: wat, versie: s.versie, bedragMinor,
        datum: datumIn(nu()), reden: wat === 'ontvangst' ? 'Ontvangen van het bedrijf' : 'Terugbetaald aan het bedrijf', referentie: wat + ' ' + f.nummer + '/' + (s.versie + 1) });
      return r.error ? r : { ok: true, centen: bedragMinor };
    });
    if (uit.ok && uit.centen) aanZaak(z, wat === 'ontvangst' ? 'De verkoper heeft uw betaling van factuur ' + z.factuur.nummer + ' ontvangen.'
      : 'De verkoper meldt dat ' + eur(uit.centen) + ' van factuur ' + z.factuur.nummer + ' aan u is terugbetaald.');
    return uit;
  }

  return { factureer, crediteer, boekAf, bezwaar, antwoord, voldaan };
};
